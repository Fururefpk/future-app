const fs = require('fs');
const path = require('path');
const vm = require('vm');

const readSource = file => fs.readFileSync(path.join(__dirname, '..', 'public', 'js', file), 'utf8');
const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

describe('landlord dashboard overview', () => {
  function loadHelpers() {
    const user = { _id: 'landlord-1', firstName: 'Ama', role: 'landlord', verification: { status: 'verified' } };
    const FPH = {
      auth: { getUser: () => user },
      dashboard: { getRole: () => 'landlord' },
      icons: { get: () => '' },
      rent: { pdfUrl: () => '#' },
      utils: {
        escapeHtml,
        formatGHS: value => `GH₵ ${value}`,
        formatDate: value => String(value || '—'),
        timeAgo: () => 'recently',
        capitalize: value => String(value || '').replace(/^./, c => c.toUpperCase()),
        initials: () => '',
      },
    };
    const window = { FPH };
    vm.runInNewContext(readSource('dashboard-ui-helpers.js'), { window, FPH });
    return { FPH, user };
  }

  it('shows clickable landlord duties and useful recent details', () => {
    const { FPH, user } = loadHelpers();
    const html = FPH.dashboardUIHelpers.renderOverview({
      activeTenancies: { data: { total: 3 } },
      pendingTenancies: { data: { total: 1, tenancies: [{
        _id: 'tenancy-1', status: 'pending', createdAt: '2026-12-03',
        property: { name: 'Palm House', city: 'Accra' },
        tenant: { firstName: 'Kojo', lastName: 'Mensah' },
      }] } },
      unpaidInvoices: { data: { total: 2 } },
      overdueInvoices: { data: { total: 1 } },
      tenancies: { data: { tenancies: [] } },
      invoices: { data: { invoices: [{
        _id: 'invoice-1', amount: 2500, dueDate: '2026-12-10', status: 'overdue',
        property: { name: 'Palm House' }, tenant: { firstName: 'Kojo', lastName: 'Mensah' },
      }] } },
      listings: { data: { properties: [{
        _id: 'property-1', name: '<Palm House>', city: 'Accra', price: 2500, status: 'pending',
      }] } },
      messages: { data: { inquiries: [{
        _id: 'conversation-1', subject: 'Viewing request', unreadCount: 2,
        property: { name: 'Palm House' }, sender: { _id: 'tenant-1', firstName: 'Kojo', lastName: 'Mensah' },
        updatedAt: '2026-12-03',
      }] } },
    }, user);

    expect(html).toContain('data-value="listings"');
    expect(html).toContain('data-value="tenancies"');
    expect(html).toContain('data-value="rent"');
    expect(html).toContain('data-value="inquiries"');
    expect(html).toContain('Requests to Review');
    expect(html).toContain('data-action="FPH.tenanciesUI.viewDetails" data-value="tenancy-1"');
    expect(html).toContain('data-action="FPH.tenanciesUI.decide(\'tenancy-1\',\'approved\')"');
    expect(html).toContain('data-action="FPH.propertiesUI.viewDetails" data-value="property-1"');
    expect(html).toContain('&lt;Palm House&gt;');
    expect(html).not.toContain('<Palm House>');
    expect(html).toContain('data-action="FPH.chatUI.openThread" data-value="conversation-1"');
    expect(html).toContain('Manage invoices');
    expect(html).toContain('GH₵ 2500');
  });

  it('adds detail actions to the landlord listings and tenancy tables', () => {
    const { FPH } = loadHelpers();
    FPH.dashboard.getRole = () => 'landlord';

    const listings = FPH.dashboardUIHelpers.renderListings({ data: { properties: [{ _id: 'property-2', name: 'Cedar Flat' }] } });
    const tenancies = FPH.dashboardUIHelpers.renderTenancies({ data: { tenancies: [{ _id: 'tenancy-2', status: 'active' }] } });
    const rent = FPH.dashboardUIHelpers.renderRent({ data: { invoices: [{
      _id: 'invoice-2', description: 'December rent', amount: 2500, dueDate: '2026-12-10', status: 'unpaid',
      property: { name: 'Cedar Flat' }, tenant: { firstName: 'Kojo', lastName: 'Mensah' },
    }] } });

    expect(listings).toContain('data-action="FPH.propertiesUI.viewDetails" data-value="property-2"');
    expect(tenancies).toContain('data-action="FPH.tenanciesUI.viewDetails" data-value="tenancy-2"');
    expect(rent).toContain('<th>Property / Tenant</th>');
    expect(rent).toContain('Cedar Flat');
    expect(rent).toContain('Kojo Mensah');
  });

  it('loads landlord-scoped rent and overview counts, and uses landlord invoices on the rent tab', async () => {
    const user = { _id: 'landlord-1', role: 'Landlord' };
    const FPH = {
      auth: { getUser: () => user, getRole: () => String(user.role).toLowerCase() },
      settings: { getDashTab: () => 'overview' },
      storage: {
        Cache: { get: () => null, set: jest.fn(), del: jest.fn() },
        Session: { isDemo: false },
      },
      tenancies: { getMine: jest.fn().mockResolvedValue({ data: { tenancies: [], total: 0 } }) },
      rent: { getAll: jest.fn().mockResolvedValue({ data: { invoices: [], total: 0 } }), myInvoices: jest.fn() },
      properties: { getMyListings: jest.fn().mockResolvedValue({ data: { properties: [] } }) },
      chat: { getAll: jest.fn().mockResolvedValue({ data: { inquiries: [] } }) },
    };
    const window = { FPH };
    vm.runInNewContext(readSource('dashboard.js'), { window, FPH });

    await FPH.dashboard.init();
    const overview = await FPH.dashboard.loadTabData('overview');

    expect(FPH.tenancies.getMine).toHaveBeenCalledWith({ status: 'pending', limit: 5 });
    expect(FPH.rent.getAll).toHaveBeenCalledWith({ status: 'unpaid', limit: 1 });
    expect(FPH.rent.getAll).toHaveBeenCalledWith({ status: 'overdue', limit: 1 });
    expect(FPH.properties.getMyListings).toHaveBeenCalled();
    expect(FPH.chat.getAll).toHaveBeenCalledWith({ limit: 5 });
    expect(overview.pendingTenancies.data.total).toBe(0);

    FPH.storage.Cache.get = () => null;
    await FPH.dashboard.loadTabData('rent');
    expect(FPH.rent.getAll).toHaveBeenLastCalledWith();
    expect(FPH.rent.myInvoices).not.toHaveBeenCalled();
  });

  it('opens tenancy details with escaped tenant and request data', async () => {
    const modal = { classList: { add: jest.fn() } };
    const title = { textContent: '' };
    const body = { innerHTML: '' };
    const elements = { tenancyDetailModal: modal, tenancyDetailTitle: title, tenancyDetailBody: body };
    const FPH = {
      dashboard: { getRole: () => 'landlord' },
      utils: {
        escapeHtml,
        formatDate: value => String(value),
        formatGHS: value => `GH₵ ${value}`,
      },
      tenancies: { getById: jest.fn().mockResolvedValue({ data: { tenancy: {
        status: 'pending', monthlyRent: 2500, createdAt: '2026-12-03',
        property: { name: 'Palm House', city: 'Accra' },
        tenant: { firstName: '<Kojo>', lastName: 'Mensah', email: 'kojo@example.test' },
        message: '<script>unsafe()</script>',
      } } }) },
      toast: { error: jest.fn() },
    };
    const window = { FPH };
    const document = { getElementById: id => elements[id] || null };
    vm.runInNewContext(readSource('tenancies-ui.js'), { window, FPH, document });

    await FPH.tenanciesUI.viewDetails('tenancy-1');

    expect(FPH.tenancies.getById).toHaveBeenCalledWith('tenancy-1');
    expect(modal.classList.add).toHaveBeenCalledWith('active');
    expect(body.innerHTML).toContain('&lt;Kojo&gt; Mensah');
    expect(body.innerHTML).toContain('&lt;script&gt;unsafe()&lt;/script&gt;');
    expect(body.innerHTML).not.toContain('<script>unsafe()');
  });
});
