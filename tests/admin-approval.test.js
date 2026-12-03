/**
 * Admin approval flow + public listing privacy. No database needed (models mocked).
 */
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.NODE_ENV = 'test';

let mockSetting = null;                       // what the "database" holds for listingApproval
jest.mock('../models/Setting', () => ({
  findOne: jest.fn(() => ({ lean: async () => mockSetting })),
  findOneAndUpdate: jest.fn(async (q, u) => { mockSetting = { key: q.key, value: u.$set.value }; return mockSetting; }),
}));
jest.mock('../models/Property', () => ({
  create: jest.fn(async (d) => ({ _id: 'p1', ...d })),
  find: jest.fn(), findOne: jest.fn(), findById: jest.fn(),
  countDocuments: jest.fn(async () => 3),
  updateMany: jest.fn(async () => ({ modifiedCount: 3 })),
  findByIdAndUpdate: jest.fn(),
}));
['User', 'Tenancy', 'invoice', 'Inquiry', 'Maintenance', 'Biometric'].forEach(m =>
  jest.doMock(`../models/${m}`, () => ({})));
jest.mock('../models/AuditLog', () => ({ create: jest.fn(async () => ({})) }));
jest.mock('../utils/email', () => ({ propertyReview: jest.fn(async () => {}) }));
jest.mock('../config/database', () => ({ getDBHealth: () => ({}) }));
jest.mock('../middleware/upload', () => ({ deleteCloudinaryImage: jest.fn() }));

const Property = require('../models/Property');
const AuditLog = require('../models/AuditLog');
const flags = require('../config/flags');
const admin = require('../controllers/adminController');
const props = require('../controllers/propertyController');

const mockRes = () => { const r = {}; r.status = jest.fn(() => r); r.json = jest.fn(() => r); return r; };
const adminUser = { _id: 'A1', role: 'admin' };
const listChain = (rows = []) => ({ sort: () => ({ skip: () => ({ limit: () => ({ populate: () => ({ lean: async () => rows }) }) }) }) });

const adminChain = (rows = []) => ({ populate: () => ({ sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => rows }) }) }) }) });

beforeEach(() => { mockSetting = null; flags.clearCache(); jest.clearAllMocks(); });
afterEach(() => { delete process.env.AUTO_APPROVE_LISTINGS; });

describe('admin chooses how new listings are handled', () => {
  it('defaults to requiring admin review', async () => {
    const res = mockRes();
    await admin.getSettings({}, res, jest.fn());
    expect(res.json.mock.calls[0][0].data.settings.requireListingApproval).toBe(true);
  });

  it('"I approve first" is saved, takes effect at once, and is audited', async () => {
    const res = mockRes();
    await admin.updateSettings({ body: { requireListingApproval: true }, user: adminUser }, res, jest.fn());
    expect(res.json.mock.calls[0][0].data.settings.requireListingApproval).toBe(true);
    expect(AuditLog.create).toHaveBeenCalled();

    // a landlord now adds a listing → it must wait
    const r2 = mockRes();
    await props.createProperty({ body: { name: 'A', address: 'B', city: 'Accra', price: '900' }, user: { _id: 'L1', role: 'landlord' }, files: [] }, r2, jest.fn());
    expect(Property.create.mock.calls[0][0].status).toBe('pending');
    expect(r2.json.mock.calls[0][0].data.message).toMatch(/approval/i);
  });

  it('switching back to instant publishes again', async () => {
    mockSetting = { value: { required: true } };
    await admin.updateSettings({ body: { requireListingApproval: false }, user: adminUser }, mockRes(), jest.fn());
    await props.createProperty({ body: { name: 'A', address: 'B', city: 'Accra', price: '900' }, user: { _id: 'L1', role: 'landlord' }, files: [] }, mockRes(), jest.fn());
    expect(Property.create.mock.calls[0][0].status).toBe('approved');
  });

  it('the admin\'s saved choice beats the environment default', async () => {
    process.env.AUTO_APPROVE_LISTINGS = 'true';
    mockSetting = { value: { required: true } };
    expect(await flags.shouldAutoApprove()).toBe(false);
  });

  it('rejects a non-boolean value', async () => {
    const res = mockRes();
    await admin.updateSettings({ body: { requireListingApproval: 'yes' }, user: adminUser }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('"Approve all" publishes every pending listing', async () => {
    const res = mockRes();
    await admin.approveAllPending({ user: adminUser }, res, jest.fn());
    expect(Property.updateMany.mock.calls[0][0]).toEqual({ status: 'pending', isDeleted: false });
    expect(Property.updateMany.mock.calls[0][1].$set.status).toBe('approved');
    expect(res.json.mock.calls[0][0].data.approved).toBe(3);
  });

  it('the review list reports how many are waiting / live / taken down', async () => {
    Property.find.mockReturnValue(adminChain([]));
    const res = mockRes();
    await admin.listAllProperties({ query: { status: 'pending' } }, res, jest.fn());
    expect(res.json.mock.calls[0][0].data.counts).toEqual({ pending: 3, approved: 3, rejected: 3 });
  });
});

describe('public listing endpoint', () => {
  it('visitors cannot request pending or rejected listings', async () => {
    Property.find.mockReturnValue(listChain());
    await props.getAllProperties({ query: { status: 'pending' }, user: undefined }, mockRes(), jest.fn());
    expect(Property.find.mock.calls[0][0].status).toBe('approved');
  });

  it('landlords cannot either', async () => {
    Property.find.mockReturnValue(listChain());
    await props.getAllProperties({ query: { status: 'rejected' }, user: { _id: 'L1', role: 'landlord' } }, mockRes(), jest.fn());
    expect(Property.find.mock.calls[0][0].status).toBe('approved');
  });

  it('admins can', async () => {
    Property.find.mockReturnValue(listChain());
    await props.getAllProperties({ query: { status: 'pending' }, user: adminUser }, mockRes(), jest.fn());
    expect(Property.find.mock.calls[0][0].status).toBe('pending');
  });

  it('understands the website\'s filter names (propertyType, minRooms)', async () => {
    Property.find.mockReturnValue(listChain());
    await props.getAllProperties({ query: { propertyType: 'studio', minRooms: '2', maxPrice: '1500' } }, mockRes(), jest.fn());
    const q = Property.find.mock.calls[0][0];
    expect(q.propertyType).toBe('studio');
    expect(q.rooms).toEqual({ $gte: 2 });
    expect(q.price).toEqual({ $lte: 1500 });
  });

  it('treats the city filter as text, not a regular expression', async () => {
    Property.find.mockReturnValue(listChain());
    await props.getAllProperties({ query: { city: '(a+)+$' } }, mockRes(), jest.fn());
    expect(Property.find.mock.calls[0][0].city.source).toBe('\\(a\\+\\)\\+\\$');
  });
});
