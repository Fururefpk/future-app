'use strict';
const Property = require('../models/Property');
const Inquiry  = require('../models/Inquiry');
const { deleteCloudinaryImage } = require('../middleware/upload');
const flags = require('../config/flags');

const ok  = (res, data, status = 200) => res.status(status).json({ success: true, data });
const err = (res, msg, status = 400) => res.status(status).json({ success: false, message: msg });

// amenities may arrive as a JSON string, a comma list, or an array — never throw
function parseAmenities(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  try { const a = JSON.parse(raw); if (Array.isArray(a)) return a.map(String); } catch (_) { /* fall through */ }
  return String(raw).split(',').map(s => s.trim()).filter(Boolean);
}

// ── Get all (with search + filters + pagination) ───────────────
exports.getAllProperties = async (req, res, next) => {
  try {
    const { city, minPrice, maxPrice, baths, search, sort, page = 1, limit = 12, status } = req.query;
    // The website sends propertyType / minRooms; older callers send type / beds
    const type = req.query.type || req.query.propertyType;
    const beds = req.query.beds || req.query.minRooms;
    const query = { isDeleted: false };

    const allowedStatuses = ['pending', 'approved', 'rejected'];
    // Only admins may look at non-approved listings through the public endpoint
    const requestedStatus = (status && allowedStatuses.includes(status) && req.user?.role === 'admin') ? status : 'approved';
    query.status = requestedStatus;

    if (city)     query.city         = new RegExp(String(city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (type)     query.propertyType = type;
    if (minPrice || maxPrice) query.price = {};
    if (minPrice) query.price.$gte = Number(minPrice);
    if (maxPrice) query.price.$lte = Number(maxPrice);
    if (beds)     query.rooms       = { $gte: Number(beds) };
    if (baths)    query.bathrooms   = { $gte: Number(baths) };

    if (search && String(search).trim()) {
      const normalized = String(search).trim();
      const safe = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
        { address: { $regex: safe, $options: 'i' } },
        { city: { $regex: safe, $options: 'i' } },
      ];
    }

    const sortMap = { price_asc:'-featured price', price_desc:'-featured -price', newest:'-featured -createdAt', oldest:'createdAt' };
    const sortStr = sortMap[sort] || '-featured -createdAt';

    const skip  = (Number(page) - 1) * Number(limit);
    const [properties, total] = await Promise.all([
      Property.find(query).sort(sortStr).skip(skip).limit(Number(limit)).populate('landlord','firstName lastName avatar').lean(),
      Property.countDocuments(query),
    ]);

    ok(res, { properties, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (e) { next(e); }
};

// ── Featured ───────────────────────────────────────────────────
exports.getFeaturedProperties = async (req, res, next) => {
  try {
    const properties = await Property.find({ status:'approved', featured:true, isDeleted:false })
      .sort('-updatedAt').limit(8).populate('landlord','firstName lastName').lean();
    ok(res, { properties });
  } catch (e) { next(e); }
};

// ── Available cities ───────────────────────────────────────────
exports.getAvailableCities = async (req, res, next) => {
  try {
    const cities = await Property.distinct('city', { status:'approved', isDeleted:false });
    ok(res, { cities: cities.sort() });
  } catch (e) { next(e); }
};

// ── Single property ────────────────────────────────────────────
exports.getPropertyById = async (req, res, next) => {
  try {
    const property = await Property.findOne({ _id: req.params.id, isDeleted: false })
      .populate('landlord','firstName lastName avatar phone').lean();
    if (!property) return err(res, 'Property not found', 404);

    const landlordId = String(property.landlord?._id || property.landlord);
    const isOwner    = !!req.user && String(req.user._id) === landlordId;
    const isAdmin    = !!req.user && req.user.role === 'admin';
    // A listing an admin took down (or one awaiting review) is not public
    if (property.status !== 'approved' && !isOwner && !isAdmin) return err(res, 'Property not found', 404);

    if (!isOwner) await Property.findByIdAndUpdate(req.params.id, { $inc: { viewCount: 1 } });
    ok(res, { property });
  } catch (e) { next(e); }
};

// ── Landlord's properties ──────────────────────────────────────
exports.getLandlordProperties = async (req, res, next) => {
  try {
    const query = { landlord: req.params.userId, isDeleted: false };
    if (!req.user || (req.user._id.toString() !== req.params.userId && req.user.role !== 'admin'))
      query.status = 'approved';
    const properties = await Property.find(query).sort('-createdAt').lean();
    ok(res, { properties });
  } catch (e) { next(e); }
};

// ── The signed-in landlord's own listings (all statuses) ───────
exports.getMyProperties = async (req, res, next) => {
  try {
    const properties = await Property.find({ landlord: req.user._id, isDeleted: false })
      .sort('-createdAt').lean();
    ok(res, { properties });
  } catch (e) { next(e); }
};

// ── Create ─────────────────────────────────────────────────────
exports.createProperty = async (req, res, next) => {
  try {
    const { name, address, city, region, price, propertyType, rooms, bathrooms, description, amenities } = req.body;
    if (!name || !address || !city || !price) return err(res, 'name, address, city, price are required');
    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) return err(res, 'price must be a positive number');

    const images = (req.files || []).map(f => ({ url: f.path, publicId: f.filename }));
    const live   = await flags.shouldAutoApprove();
    const roomsNum = (rooms === undefined || rooms === '') ? 1 : Number(rooms);
    const property = await Property.create({
      name, address, city, region, price: priceNum,
      propertyType: propertyType || 'apartment',
      rooms: Number.isFinite(roomsNum) ? roomsNum : 1,
      bathrooms: Number(bathrooms) || 1,
      description, amenities: parseAmenities(amenities),
      images, landlord: req.user._id,
      status: live ? 'approved' : 'pending',
      approvedAt: live ? new Date() : null,
    });
    ok(res, {
      property,
      message: live ? 'Your listing is live.' : 'Listing submitted for admin approval.',
      ...(req.uploadWarning && { warning: req.uploadWarning }),
    }, 201);
  } catch (e) { next(e); }
};

// ── Update ─────────────────────────────────────────────────────
exports.updateProperty = async (req, res, next) => {
  try {
    const property = await Property.findById(req.params.id);
    if (!property || property.isDeleted) return err(res, 'Property not found', 404);
    if (property.landlord.toString() !== req.user._id.toString() && req.user.role !== 'admin')
      return err(res, 'Not authorised', 403);

    const allowed = ['name','address','city','region','price','propertyType','rooms','bathrooms','description'];
    allowed.forEach(k => { if (req.body[k] !== undefined) property[k] = req.body[k]; });
    if (req.body.amenities !== undefined) property.amenities = parseAmenities(req.body.amenities);

    const newImages = (req.files || []).map(f => ({ url: f.path, publicId: f.filename }));
    property.images.push(...newImages);

    // Edits stay live by default. Re-review only happens when pre-approval is
    // switched on, or to let an admin re-check a listing they had rejected.
    if (req.user.role !== 'admin') {
      if (!(await flags.shouldAutoApprove())) {
        property.status = 'pending';
      } else if (property.status === 'rejected') {
        property.status = 'pending';
        property.rejectionReason = null;
      }
    }

    await property.save();
    ok(res, { property, ...(req.uploadWarning && { warning: req.uploadWarning }) });
  } catch (e) { next(e); }
};

// ── Delete ─────────────────────────────────────────────────────
exports.deleteProperty = async (req, res, next) => {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return err(res, 'Property not found', 404);
    if (property.landlord.toString() !== req.user._id.toString() && req.user.role !== 'admin')
      return err(res, 'Not authorised', 403);
    property.isDeleted = true;
    await property.save();
    ok(res, { message: 'Property deleted' });
  } catch (e) { next(e); }
};

// ── Remove image ───────────────────────────────────────────────
exports.removeImage = async (req, res, next) => {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return err(res, 'Property not found', 404);
    if (property.landlord.toString() !== req.user._id.toString() && req.user.role !== 'admin')
      return err(res, 'Not authorised', 403);

    const { publicId } = req.body;
    const img = property.images.find(i => i.publicId === publicId);
    if (img) await deleteCloudinaryImage(publicId);
    property.images = property.images.filter(i => i.publicId !== publicId);
    await property.save();
    ok(res, { property });
  } catch (e) { next(e); }
};

// ── Toggle featured ────────────────────────────────────────────
exports.toggleFeatured = async (req, res, next) => {
  try {
    const property = await Property.findByIdAndUpdate(
      req.params.id, [{ $set: { featured: { $not: '$featured' } } }], { new: true });
    if (!property) return err(res, 'Property not found', 404);
    ok(res, { property });
  } catch (e) { next(e); }
};

// ── Stats ──────────────────────────────────────────────────────
exports.getPropertyStats = async (req, res, next) => {
  try {
    const property = await Property.findById(req.params.id).lean();
    if (!property) return err(res, 'Property not found', 404);
    if (property.landlord.toString() !== req.user._id.toString() && req.user.role !== 'admin')
      return err(res, 'Not authorised', 403);
    const inquiries = await Inquiry.countDocuments({ property: req.params.id });
    ok(res, { viewCount: property.viewCount, inquiries });
  } catch (e) { next(e); }
};

// ── Property inquiries ─────────────────────────────────────────
exports.getPropertyInquiries = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const [inquiries, total] = await Promise.all([
      Inquiry.find({ property: req.params.id })
        .populate('sender','firstName lastName avatar')
        .sort('-updatedAt').skip(skip).limit(Number(limit)).lean(),
      Inquiry.countDocuments({ property: req.params.id }),
    ]);
    ok(res, { inquiries, total });
  } catch (e) { next(e); }
};