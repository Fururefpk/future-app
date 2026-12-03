process.env.JWT_SECRET = 'test-role-normalization-secret';

jest.mock('../models/User', () => ({ findById: jest.fn() }));
jest.mock('../models/Inquiry', () => ({ findById: jest.fn() }));
jest.mock('../models/Maintenance', () => ({ findById: jest.fn() }));
jest.mock('../models/Tenancy', () => ({ findById: jest.fn() }));

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { protect, optionalAuth, authorize } = require('../middleware/auth');

function userQuery(user) {
  return {
    select: jest.fn(() => ({
      lean: jest.fn().mockResolvedValue(user),
    })),
  };
}

function request() {
  return {
    headers: {
      authorization: `Bearer ${jwt.sign({ id: 'user-1' }, process.env.JWT_SECRET)}`,
    },
  };
}

function response() {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('server role normalization', () => {
  beforeEach(() => jest.clearAllMocks());

  it('normalizes title-case admin roles before protected admin authorization', async () => {
    const req = request();
    const res = response();
    const next = jest.fn();
    User.findById.mockReturnValue(userQuery({ _id: 'user-1', role: 'Admin', isActive: true }));

    await protect(req, res, next);
    authorize('admin')(req, res, next);

    expect(req.user.role).toBe('admin');
    expect(next).toHaveBeenCalledTimes(2);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('normalizes roles for optional authentication on property detail routes', async () => {
    const req = request();
    const next = jest.fn();
    User.findById.mockReturnValue(userQuery({ _id: 'user-1', role: 'Landlord', isActive: true }));

    await optionalAuth(req, response(), next);

    expect(req.user.role).toBe('landlord');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('authorizes case-insensitive role values when used directly', () => {
    const req = { user: { role: 'Admin' } };
    const res = response();
    const next = jest.fn();

    authorize('admin')(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });
});
