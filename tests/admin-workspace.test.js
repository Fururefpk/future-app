const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'dashboard-ui-helpers-2.js'), 'utf8');
const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function createRenderer(role = 'admin', userId = 'admin-1') {
  const FPH = {
    auth: { getUser: () => ({ _id: userId }) },
    dashboard: { getRole: () => role },
    icons: { get: () => '' },
    utils: {
      escapeHtml,
      formatGHS: value => `GH₵ ${value}`,
      formatDate: String,
      timeAgo: () => 'recently',
      capitalize: value => String(value || '').replace(/^./, c => c.toUpperCase()),
      initials: (first, last) => `${first?.[0] || ''}${last?.[0] || ''}`,
    },
    dashboardUIHelpers: {
      statusBadge: status => `<span>${escapeHtml(status)}</span>`,
      emptyState: () => '<div>No items</div>',
      panelHeader: (title, subtitle = '') => `<h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p>`,
      statCard: (icon, label, value, sub, color, action, actionValue) =>
        `<button data-action="${escapeHtml(action)}" data-value="${escapeHtml(actionValue)}">${escapeHtml(label)} ${escapeHtml(value)}</button>`,
    },
  };
  const window = { FPH, location: { origin: 'https://app.example.test' } };
  vm.runInNewContext(source, { window, FPH, URL });
  return FPH.dashboardUIHelpers2;
}

describe('admin approvals and participant messaging', () => {
  it('combines landlord listing and identity review queues in the approvals center', () => {
    const helpers = createRenderer();
    const html = helpers.renderApprovalCenter({
      listings: { data: {
        properties: [{
          _id: 'property-1',
          name: 'Accra home',
          propertyType: 'apartment',
          images: [{ url: 'https://images.example.test/home.jpg' }],
          landlord: { firstName: 'Ama', lastName: 'Mensah', email: 'ama@example.test' },
          city: 'Accra',
          price: 2500,
          status: 'pending',
          createdAt: '2026-12-03',
        }],
        counts: { pending: 1, approved: 0, rejected: 0 },
        filter: 'pending',
        settings: { requireListingApproval: true },
      } },
      verifications: { data: { users: [{
        _id: 'user-1',
        firstName: 'Kojo',
        lastName: 'Owusu',
        email: 'kojo@example.test',
        verification: {
          ghanaCardNumber: 'GHA-123',
          ghanaCardName: 'Kojo Owusu',
          ghanaCardImageUrl: 'https://images.example.test/id.jpg',
          submittedAt: '2026-12-03',
        },
      }] } },
    });

    expect(html).toContain('Approvals Center');
    expect(html).toContain('Landlord listing approvals');
    expect(html).toContain('Identity verification approvals');
    expect(html).toContain('Accra home');
    expect(html).toContain('View 1 photo');
    expect(html).toContain('data-action="FPH.adminUI.reviewProperty" data-value="property-1"');
    expect(html).toContain('Kojo Owusu');
    expect(html).toContain('data-action="FPH.adminUI.reviewVerification" data-value="user-1"');
    expect(html).toContain('Landlord-tenant conversations');
    expect(html).toContain('private to their participants');
  });

  it('labels tenant-landlord inquiry threads as private Messages', () => {
    const helpers = createRenderer('tenant', 'tenant-1');
    const html = helpers.renderInquiries({ data: { inquiries: [{
      _id: 'inquiry-1',
      subject: 'Viewing request',
      property: { name: 'Accra home' },
      sender: { _id: 'tenant-1', firstName: 'Esi', lastName: 'Boateng' },
      recipient: { _id: 'landlord-1', firstName: 'Ama', lastName: 'Mensah' },
      status: 'open',
      updatedAt: '2026-12-03',
      unreadCount: 1,
    }] } });

    expect(html).toContain('Messages');
    expect(html).toContain('Private property conversations between tenants and landlords');
    expect(html).toContain('data-action="FPH.chatUI.openThread" data-value="inquiry-1"');
    expect(html).toContain('Ama Mensah');
  });
});
