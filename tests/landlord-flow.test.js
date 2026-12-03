/**
 * Landlord posting flow — no database needed (models are mocked).
 * Covers: listings wait for admin approval by default, landlords see their own listings,
 * non-public listings are hidden from visitors, and verification is optional.
 */
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.NODE_ENV = 'test';

jest.mock('../models/Property', () => ({
  create: jest.fn(async (doc) => ({ _id: 'p1', ...doc })),
  find: jest.fn(),
  findOne: jest.fn(),
  findByIdAndUpdate: jest.fn(async () => ({})),
}));
jest.mock('../models/Inquiry', () => ({}));
jest.mock('../models/Setting', () => ({ findOne: jest.fn(() => ({ lean: async () => null })) }));
jest.mock('../middleware/upload', () => ({ deleteCloudinaryImage: jest.fn() }));

const Property = require('../models/Property');
const Setting = require('../models/Setting');
const flags = require('../config/flags');
const ctrl = require('../controllers/propertyController');
const { requireVerified } = require('../middleware/auth');

const mockRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};
const body = { name: '3-Bed House', address: '12 Palm St', city: 'Kumasi', price: '2500', rooms: '3', bathrooms: '1' };
const landlord = { _id: 'L1', role: 'landlord' };

afterEach(() => {
  flags.clearCache();
  delete process.env.AUTO_APPROVE_LISTINGS;
  delete process.env.REQUIRE_VERIFICATION;
  jest.clearAllMocks();
});

describe('creating a listing', () => {
  it('waits for admin approval by default', async () => {
    const res = mockRes();
    await ctrl.createProperty({ body, user: landlord, files: [] }, res, jest.fn());
    const doc = Property.create.mock.calls[0][0];
    expect(doc.status).toBe('pending');
    expect(doc.approvedAt).toBeNull();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0].data.message).toMatch(/admin approval/i);
  });

  it('can be configured to publish immediately', async () => {
    process.env.AUTO_APPROVE_LISTINGS = 'true';
    await ctrl.createProperty({ body, user: landlord, files: [] }, mockRes(), jest.fn());
    expect(Property.create.mock.calls[0][0].status).toBe('approved');
  });

  it('does not crash on malformed amenities and keeps 0-bedroom studios', async () => {
    const res = mockRes();
    await ctrl.createProperty({ body: { ...body, rooms: '0', amenities: '{oops' }, user: landlord, files: [] }, res, jest.fn());
    const doc = Property.create.mock.calls[0][0];
    expect(doc.rooms).toBe(0);
    expect(Array.isArray(doc.amenities)).toBe(true);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('rejects a non-positive price with a clear message', async () => {
    const res = mockRes();
    await ctrl.createProperty({ body: { ...body, price: '-5' }, user: landlord, files: [] }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(Property.create).not.toHaveBeenCalled();
  });

  it('passes an upload warning through to the landlord', async () => {
    const res = mockRes();
    await ctrl.createProperty({ body, user: landlord, files: [], uploadWarning: 'no photos' }, res, jest.fn());
    expect(res.json.mock.calls[0][0].data.warning).toBe('no photos');
  });

  it('saves uploaded photo URLs with the listing for admin review', async () => {
    const files = [{ path: 'https://res.cloudinary.com/demo/property.jpg', filename: 'fph/properties/p1' }];
    await ctrl.createProperty({ body, user: landlord, files }, mockRes(), jest.fn());
    expect(Property.create.mock.calls[0][0].images).toEqual([
      { url: files[0].path, publicId: files[0].filename },
    ]);
  });
});

describe('landlord sees their own listings', () => {
  it('getMyProperties is not filtered by status', async () => {
    const chain = { sort: () => ({ lean: async () => [{ _id: 'p1', status: 'pending' }] }) };
    Property.find.mockReturnValue(chain);
    const res = mockRes();
    await ctrl.getMyProperties({ user: landlord }, res, jest.fn());
    expect(Property.find).toHaveBeenCalledWith({ landlord: 'L1', isDeleted: false });
    expect(res.json.mock.calls[0][0].data.properties).toHaveLength(1);
  });
});

describe('visibility of non-approved listings', () => {
  const found = (status) => ({
    populate: () => ({ lean: async () => ({ _id: 'p1', status, landlord: { _id: 'L1' } }) }),
  });

  it('hides a taken-down listing from the public', async () => {
    Property.findOne.mockReturnValue(found('rejected'));
    const res = mockRes();
    await ctrl.getPropertyById({ params: { id: 'p1' }, user: undefined }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('still lets the owner and admins open it', async () => {
    Property.findOne.mockReturnValue(found('rejected'));
    const r1 = mockRes();
    await ctrl.getPropertyById({ params: { id: 'p1' }, user: { _id: 'L1', role: 'landlord' } }, r1, jest.fn());
    expect(r1.status).toHaveBeenCalledWith(200);
    Property.findOne.mockReturnValue(found('rejected'));
    const r2 = mockRes();
    await ctrl.getPropertyById({ params: { id: 'p1' }, user: { _id: 'A1', role: 'admin' } }, r2, jest.fn());
    expect(r2.status).toHaveBeenCalledWith(200);
  });

  it('shows approved listings to everyone', async () => {
    Property.findOne.mockReturnValue(found('approved'));
    const res = mockRes();
    await ctrl.getPropertyById({ params: { id: 'p1' }, user: undefined }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('identity verification is optional', () => {
  const unverified = { user: { verification: { status: 'unverified' } } };

  it('lets unverified users through by default', () => {
    const next = jest.fn();
    requireVerified(unverified, mockRes(), next);
    expect(next).toHaveBeenCalled();
  });

  it('blocks them only when REQUIRE_VERIFICATION=true', () => {
    process.env.REQUIRE_VERIFICATION = 'true';
    const res = mockRes(); const next = jest.fn();
    requireVerified(unverified, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
