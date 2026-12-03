const fs = require('fs');
const path = require('path');
const vm = require('vm');

const readSource = file => fs.readFileSync(path.join(__dirname, '..', 'public', 'js', file), 'utf8');
const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

describe('admin overview actions', () => {
  it('links overview stats and recent items to their useful details', () => {
    const FPH = {
      auth: { getUser: () => ({ role: 'admin' }) },
      dashboard: { getRole: () => 'admin' },
      icons: { get: () => '' },
      utils: {
        escapeHtml,
        formatGHS: String,
        formatDate: String,
        timeAgo: () => 'recently',
        capitalize: value => String(value || '').replace(/^./, c => c.toUpperCase()),
        initials: (first, last) => `${first?.[0] || ''}${last?.[0] || ''}`,
      },
    };
    const window = { FPH };
    vm.runInNewContext(readSource('dashboard-ui-helpers.js'), { window, FPH });

    const html = FPH.dashboardUIHelpers.renderOverview({ data: {
      stats: {
        users: { total: 9, landlords: 4, tenants: 5 },
        properties: { total: 6, pending: 2 },
        tenancies: { active: 3, total: 4 },
        verifications: { pending: 1 },
      },
      recentUsers: [{
        _id: 'user-1', firstName: 'Ada', lastName: 'Mensah', email: 'ada@example.test',
        role: 'landlord', verification: { status: 'pending' }, createdAt: '2026-12-03',
      }],
      recentProperties: [{
        _id: 'property-1', name: 'Accra home', city: 'Accra', status: 'pending', createdAt: '2026-12-03',
      }],
    } });

    expect(html).toContain('Open Approvals Center');
    expect(html).toContain('data-value="approvals"');
    expect(html).toContain('class="stat-card stat-card-clickable"');
    expect(html).toContain('data-action="FPH.dashboardUI.goTo" data-value="users"');
    expect(html).toContain('data-action="FPH.adminUI.filterProperties" data-value="all"');
    expect(html).toContain('data-action="FPH.dashboardUI.goTo" data-value="tenancies"');
    expect(html).toContain('data-action="FPH.dashboardUI.goTo" data-value="verifications"');
    expect(html).toContain('Review pending listings');
    expect(html).toContain('data-action="FPH.adminUI.viewUserDetails" data-value="user-1"');
    expect(html).toContain('data-action="FPH.adminUI.viewPropertyDetails" data-value="property-1"');
  });

  it('loads all tenancies for admins while keeping the tab available', async () => {
    const tenancyResponse = { data: { tenancies: [{ _id: 'tenancy-1' }] } };
    const user = { role: 'Admin' };
    const FPH = {
      auth: { getUser: () => user, getRole: () => String(user.role).toLowerCase() },
      settings: { getDashTab: () => 'overview' },
      storage: {
        Cache: { get: () => null, set: jest.fn(), del: jest.fn() },
        Session: { isDemo: false },
      },
      tenancies: { getAll: jest.fn().mockResolvedValue(tenancyResponse) },
    };
    const window = { FPH };
    vm.runInNewContext(readSource('dashboard.js'), { window, FPH });

    await FPH.dashboard.init();
    expect(FPH.dashboard.getTabs()).toContain('tenancies');
    await expect(FPH.dashboard.loadTabData('tenancies')).resolves.toBe(tenancyResponse);
    expect(FPH.tenancies.getAll).toHaveBeenCalledWith({ limit: 50 });
  });

  it('loads listing and identity queues together in the admin approvals center', async () => {
    const listingResponse = { data: { properties: [{ _id: 'property-1' }], counts: { pending: 1 } } };
    const verificationResponse = { data: { users: [{ _id: 'user-1' }] } };
    const settingsResponse = { data: { settings: { requireListingApproval: true } } };
    const user = { role: 'Admin' };
    const FPH = {
      auth: { getUser: () => user, getRole: () => String(user.role).toLowerCase() },
      settings: { getDashTab: () => 'overview' },
      storage: {
        Cache: { get: () => null, set: jest.fn(), del: jest.fn() },
        Session: { isDemo: false },
      },
      admin: {
        getAllProperties: jest.fn().mockResolvedValue(listingResponse),
        getPendingVerifications: jest.fn().mockResolvedValue(verificationResponse),
        getSettings: jest.fn().mockResolvedValue(settingsResponse),
      },
    };
    const window = { FPH };
    vm.runInNewContext(readSource('dashboard.js'), { window, FPH });

    await FPH.dashboard.init();
    expect(FPH.dashboard.getTabs()).toContain('approvals');
    const data = await FPH.dashboard.loadTabData('approvals');

    expect(FPH.admin.getAllProperties).toHaveBeenCalledWith({ status: 'pending', limit: 50 });
    expect(FPH.admin.getPendingVerifications).toHaveBeenCalled();
    expect(data.listings.data.properties).toEqual(listingResponse.data.properties);
    expect(data.listings.data.settings.requireListingApproval).toBe(true);
    expect(data.verifications).toBe(verificationResponse);
  });

  it('opens a populated user-detail modal from recent registrations', async () => {
    const modal = { classList: { add: jest.fn() } };
    const title = { textContent: '' };
    const body = { innerHTML: '' };
    const elements = {
      propertyDetailModal: modal,
      propDetailTitle: title,
      propDetailBody: body,
    };
    const FPH = {
      utils: {
        debounce: fn => fn,
        escapeHtml,
        formatDate: value => String(value),
      },
      admin: {
        getUserDetail: jest.fn().mockResolvedValue({ data: {
          user: {
            firstName: '<Ada>', lastName: 'Mensah', email: 'ada@example.test',
            role: 'landlord', verification: { status: 'verified' }, createdAt: '2026-12-03',
          },
          properties: [{ name: 'Accra home', city: 'Accra', status: 'pending' }],
          tenancies: [],
          verifications: [{ _id: 'verification-1' }],
        } }),
      },
      toast: { error: jest.fn() },
    };
    const window = { FPH };
    const document = { getElementById: id => elements[id] || null };
    vm.runInNewContext(readSource('admin-ui.js'), { window, FPH, document });

    await FPH.adminUI.viewUserDetails('user-1');

    expect(FPH.admin.getUserDetail).toHaveBeenCalledWith('user-1');
    expect(modal.classList.add).toHaveBeenCalledWith('active');
    expect(title.textContent).toBe('User Details');
    expect(body.innerHTML).toContain('&lt;Ada&gt; Mensah');
    expect(body.innerHTML).toContain('Landlord listings (1)');
    expect(body.innerHTML).toContain('Accra home');
    expect(body.innerHTML).toContain('Identity submissions: 1');
  });

  it('loads pending property details and only renders safe photo URLs', async () => {
    const modal = { classList: { add: jest.fn() } };
    const title = { textContent: '' };
    const body = { innerHTML: '' };
    const elements = {
      propertyDetailModal: modal,
      propDetailTitle: title,
      propDetailBody: body,
    };
    const FPH = {
      utils: {
        debounce: fn => fn,
        escapeHtml,
        formatDate: String,
        formatGHS: value => `GH₵ ${value}`,
      },
      properties: {
        getById: jest.fn().mockResolvedValue({ data: { property: {
          _id: 'property-1',
          name: 'Pending <home>',
          status: 'pending',
          propertyType: 'apartment',
          address: '1 High Street',
          city: 'Accra',
          price: 2500,
          description: '<script>unsafe()</script>',
          images: [
            { url: 'https://images.example.test/home.jpg' },
            { url: 'javascript:alert(1)' },
          ],
          landlord: { firstName: 'Ada', lastName: 'Mensah', email: 'ada@example.test' },
        } } }),
      },
      toast: { error: jest.fn() },
    };
    const window = { FPH };
    const document = { getElementById: id => elements[id] || null };
    vm.runInNewContext(readSource('properties-ui.js'), { window, FPH, document });
    vm.runInNewContext(readSource('admin-ui.js'), { window, FPH, document });

    await FPH.adminUI.viewPropertyDetails('property-1');

    expect(FPH.properties.getById).toHaveBeenCalledWith('property-1', { fresh: true });
    expect(title.textContent).toBe('Pending <home>');
    expect(body.innerHTML).toContain('Status</dt><dd>pending');
    expect(body.innerHTML).toContain('src="https://images.example.test/home.jpg"');
    expect(body.innerHTML).not.toContain('javascript:alert(1)');
    expect(body.innerHTML).toContain('&lt;script&gt;unsafe()&lt;/script&gt;');
  });
});
