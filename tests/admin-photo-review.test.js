const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'dashboard-ui-helpers-2.js'), 'utf8');

function createRenderer() {
  const escapeHtml = value => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const FPH = {
    icons: { get: () => '' },
    utils: {
      debounce: fn => fn,
      escapeHtml,
      formatGHS: value => `GH₵ ${value}`,
      formatDate: String,
      timeAgo: String,
      capitalize: value => String(value || '').replace(/^./, c => c.toUpperCase()),
    },
    dashboardUIHelpers: {
      statusBadge: status => `<span>${escapeHtml(status)}</span>`,
      emptyState: () => '<div></div>',
      panelHeader: title => `<h2>${escapeHtml(title)}</h2>`,
    },
  };
  const window = { FPH, location: { origin: 'https://app.example.test' } };
  vm.runInNewContext(source, { window, FPH, URL });
  return FPH.dashboardUIHelpers2.renderAdminProperties;
}

describe('admin listing photo review', () => {
  const renderAdminProperties = createRenderer();

  it('shows attached photos and approval actions in the listings queue', () => {
    const html = renderAdminProperties({ data: {
      properties: [{
        _id: 'p1',
        name: 'Accra apartment',
        propertyType: 'apartment',
        images: [
          { url: 'https://images.example.test/photo-1.jpg' },
          { url: 'https://images.example.test/photo-2.jpg' },
          { url: '' },
          { url: 'javascript:alert(1)' },
        ],
        landlord: { firstName: 'Ada', lastName: 'Mensah', email: 'ada@example.test' },
        city: 'Accra',
        price: 2500,
        status: 'pending',
        createdAt: '2026-12-03',
      }],
      counts: { pending: 1, approved: 0, rejected: 0 },
      filter: 'pending',
      settings: { requireListingApproval: true },
    } });

    expect(html).toContain('Listings &amp; approvals');
    expect(html).toContain('View 2 photos');
    expect(html).toContain('src="https://images.example.test/photo-1.jpg"');
    expect(html).toContain('Open photo 2');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).toContain('Approve');
  });

  it('clearly marks listings with no uploaded photos', () => {
    const html = renderAdminProperties({ data: {
      properties: [{ _id: 'p2', name: 'No photo listing', images: [], status: 'pending' }],
      counts: { pending: 1, approved: 0, rejected: 0 },
      filter: 'pending',
      settings: { requireListingApproval: true },
    } });

    expect(html).toContain('No photos uploaded');
  });
});
