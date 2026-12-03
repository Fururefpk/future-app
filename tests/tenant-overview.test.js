const fs = require('fs');
const path = require('path');
const vm = require('vm');

const readSource = file => fs.readFileSync(path.join(__dirname, '..', 'public', 'js', file), 'utf8');
const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function createTenantHelpers() {
  const user = { _id: 'tenant-1', firstName: 'Lucy', role: 'tenant', verification: { status: 'unverified' } };
  const FPH = {
    auth: { getUser: () => user },
    dashboard: { getRole: () => 'tenant' },
    icons: { get: () => '' },
    rent: { pdfUrl: id => `/rent/invoices/${id}/pdf` },
    utils: {
      escapeHtml,
      formatGHS: value => `GH₵ ${value}`,
      formatDate: value => String(value || '—'),
      timeAgo: () => 'recently',
      capitalize: value => String(value || '').replace(/^./, c => c.toUpperCase()),
    },
  };
  const window = { FPH };
  vm.runInNewContext(readSource('dashboard-ui-helpers.js'), { window, FPH });
  vm.runInNewContext(readSource('dashboard-ui-helpers-2.js'), { window, FPH });
  return { FPH, user, window };
}

describe('tenant dashboard overview', () => {
  it('links tenancy, payment, maintenance and message duties to useful details', () => {
    const { FPH, user } = createTenantHelpers();
    const html = FPH.dashboardUIHelpers.renderOverview({
      tenancies: { data: { total: 2, tenancies: [
        { _id: 'tenancy-1', status: 'active', startDate: '2026-11-01', property: { name: '<Palm House>', city: 'Accra' } },
        { _id: 'tenancy-2', status: 'pending', createdAt: '2026-12-01', property: { name: 'Cedar Flat', city: 'Kumasi' } },
      ] } },
      activeTenancies: { data: { total: 1 } },
      pendingTenancies: { data: { total: 1, tenancies: [{ _id: 'tenancy-2', status: 'pending' }] } },
      invoices: { data: { invoices: [] } },
      unpaidInvoices: { data: { total: 0, invoices: [] } },
      overdueInvoices: { data: { total: 1, invoices: [{
        _id: 'invoice-1', description: 'December rent', amount: 2500, dueDate: '2026-12-01',
        status: 'overdue', property: { name: 'Palm House' },
      }] } },
      maintenance: { data: { requests: [{
        _id: 'maintenance-1', title: 'Leaking tap', status: 'in_progress', priority: 'high',
        createdAt: '2026-12-02', property: { name: 'Palm House' },
      }] } },
      maintenanceStats: { data: { stats: [{ _id: 'in_progress', count: 1 }, { _id: 'open', count: 1 }] } },
      messages: { data: { inquiries: [{
        _id: 'conversation-1', subject: 'Repair update', unreadCount: 1,
        property: { name: 'Palm House' }, sender: { _id: 'landlord-1', firstName: 'Kofi', lastName: 'Mensah' },
      }] } },
    }, user);

    expect(html).toContain('data-value="tenancies"');
    expect(html).toContain('data-value="rent"');
    expect(html).toContain('data-value="maintenance"');
    expect(html).toContain('data-value="inquiries"');
    expect(html).toContain('data-action="FPH.tenanciesUI.viewDetails" data-value="tenancy-1"');
    expect(html).toContain('data-action="FPH.rentUI.startPaystack(\'invoice-1\')"');
    expect(html).toContain('data-action="FPH.maintenanceUI.viewDetails" data-value="maintenance-1"');
    expect(html).toContain('data-action="FPH.chatUI.openThread" data-value="conversation-1"');
    expect(html).toContain('Verify your identity before requesting a tenancy');
    expect(html).toContain('href="/index.html#properties"');
    expect(html).toContain('&lt;Palm House&gt;');
    expect(html).not.toContain('<Palm House>');
  });

  it('loads tenant-scoped invoices, tenancy counts, maintenance and conversations', async () => {
    const user = { _id: 'tenant-1', role: 'tenant' };
    const FPH = {
      auth: { getUser: () => user, getRole: () => user.role },
      settings: { getDashTab: () => 'overview' },
      storage: {
        Cache: { get: () => null, set: jest.fn(), del: jest.fn() },
        Session: { isDemo: false },
      },
      tenancies: { getMine: jest.fn().mockResolvedValue({ data: { tenancies: [], total: 0 } }) },
      rent: { myInvoices: jest.fn().mockResolvedValue({ data: { invoices: [], total: 0 } }) },
      maintenance: {
        myRequests: jest.fn().mockResolvedValue({ data: { requests: [], total: 0 } }),
        getStats: jest.fn().mockResolvedValue({ data: { stats: [] } }),
      },
      chat: { getAll: jest.fn().mockResolvedValue({ data: { inquiries: [] } }) },
    };
    const window = { FPH };
    vm.runInNewContext(readSource('dashboard.js'), { window, FPH });

    await FPH.dashboard.init();
    const overview = await FPH.dashboard.loadTabData('overview');

    expect(FPH.tenancies.getMine).toHaveBeenCalledWith({ status: 'active', limit: 1 });
    expect(FPH.tenancies.getMine).toHaveBeenCalledWith({ status: 'pending', limit: 5 });
    expect(FPH.rent.myInvoices).toHaveBeenCalledWith({ status: 'overdue', limit: 5 });
    expect(FPH.maintenance.myRequests).toHaveBeenCalledWith({ limit: 5 });
    expect(FPH.maintenance.getStats).toHaveBeenCalled();
    expect(FPH.chat.getAll).toHaveBeenCalledWith({ limit: 5 });
    expect(overview.maintenanceStats.data.stats).toEqual([]);

    FPH.storage.Cache.get = () => null;
    await FPH.dashboard.loadTabData('rent');
    expect(FPH.rent.myInvoices).toHaveBeenLastCalledWith();
  });

  it('shows property details, payment actions and maintenance detail links in their tabs', () => {
    const { FPH } = createTenantHelpers();
    const rent = FPH.dashboardUIHelpers.renderRent({ data: { invoices: [{
      _id: 'invoice-2', description: 'January rent', amount: 2200, dueDate: '2027-01-01', status: 'unpaid',
      property: { name: 'Cedar Flat', city: 'Kumasi' },
    }] } });
    const maintenance = FPH.dashboardUIHelpers2.renderMaintenance({ data: { requests: [{
      _id: 'maintenance-2', title: 'Broken window', priority: 'high', status: 'open',
      property: { name: 'Cedar Flat' }, createdAt: '2026-12-03',
    }] } });

    expect(rent).toContain('<th>Property</th>');
    expect(rent).toContain('Cedar Flat');
    expect(rent).toContain('data-action="FPH.rentUI.startPaystack(\'invoice-2\')"');
    expect(maintenance).toContain('data-action="FPH.maintenanceUI.viewDetails" data-value="maintenance-2"');
  });

  it('opens maintenance details with safe photos and landlord updates', async () => {
    const modal = { classList: { add: jest.fn() } };
    const title = { textContent: '' };
    const body = { innerHTML: '' };
    const elements = { maintenanceDetailModal: modal, maintenanceDetailTitle: title, maintenanceDetailBody: body };
    const FPH = {
      utils: {
        escapeHtml,
        formatDate: value => String(value),
        capitalize: value => String(value || '').replace(/^./, c => c.toUpperCase()),
      },
      maintenance: { getById: jest.fn().mockResolvedValue({ data: { request: {
        title: '<Leaking tap>', status: 'in_progress', priority: 'high',
        description: '<script>unsafe()</script>', notes: 'Technician will visit Friday',
        scheduledAt: '2026-12-05', property: { name: 'Palm House', city: 'Accra' },
        images: [
          { url: 'https://images.example.test/leak.jpg' },
          { url: 'javascript:alert(1)' },
        ],
      } } }) },
      toast: { error: jest.fn() },
    };
    const window = { FPH };
    const document = { getElementById: id => elements[id] || null };
    vm.runInNewContext(readSource('maintenance-ui.js'), { window, FPH, document });

    await FPH.maintenanceUI.viewDetails('maintenance-1');

    expect(FPH.maintenance.getById).toHaveBeenCalledWith('maintenance-1');
    expect(modal.classList.add).toHaveBeenCalledWith('active');
    expect(title.textContent).toBe('<Leaking tap>');
    expect(body.innerHTML).toContain('src="https://images.example.test/leak.jpg"');
    expect(body.innerHTML).not.toContain('javascript:alert(1)');
    expect(body.innerHTML).toContain('&lt;script&gt;unsafe()&lt;/script&gt;');
    expect(body.innerHTML).toContain('Technician will visit Friday');
  });

  it('routes unverified tenants to identity verification before a repair request', () => {
    const FPH = {
      storage: { Session: { isDemo: false } },
      auth: { isVerified: () => false },
      toast: { warning: jest.fn() },
      dashboardUI: { openVerification: jest.fn() },
    };
    const window = { FPH };
    vm.runInNewContext(readSource('maintenance-ui.js'), { window, FPH });

    FPH.maintenanceUI.openCreateModal();

    expect(FPH.toast.warning).toHaveBeenCalledWith(
      'Identity verification is required to submit maintenance requests.',
      'Verification Required',
    );
    expect(FPH.dashboardUI.openVerification).toHaveBeenCalled();
  });
});
