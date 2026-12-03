'use strict';
window.FPH = window.FPH || {};

window.FPH.adminUI = (() => {
  const _debSearch = FPH.utils.debounce(async (q) => {
    const d = await FPH.admin.getUsers({ search: q }).catch(() => null);
    if (d) {
      const panel = document.getElementById('dashPanel');
      if (panel) panel.innerHTML = FPH.dashboardUIHelpers2.renderUsers(d);
    }
  }, 400);

  // ── Listing approval: mode switch, filter chips, badge ──────────
  let _propFilter = null;          // null = pick a sensible default on first load
  let _pending = 0;
  const getPropFilter = () => _propFilter;

  function _setBadge(n) {
    _pending = n;
    const btn = document.querySelector('.dash-nav-item[data-tab="properties"]');
    if (!btn) return;
    btn.querySelectorAll('.pending-badge').forEach(b => b.remove());
    if (n > 0) btn.insertAdjacentHTML('beforeend',
      `<span class="badge badge-danger nav-badge pending-badge" style="padding:2px 6px;font-size:10px;">${n}</span>`);
  }

  async function refreshPendingBadge() {
    _setBadge(_pending);                             // repaint instantly after a re-render
    try {
      const r = await FPH.admin.getSettings();
      _setBadge(r?.data?.pendingListings || 0);
    } catch (_) { /* badge is a nicety */ }
  }

  async function setApprovalMode(mode) {
    const returnTab = FPH.dashboard.getCurrentTab() === 'approvals' ? 'approvals' : 'properties';
    const required = mode === 'review';
    try {
      const r = await FPH.admin.updateSettings({ requireListingApproval: required });
      FPH.toast.success(r?.data?.message || 'Saved.');
      _propFilter = null;
      FPH.dashboard.invalidate('properties');
      FPH.dashboard.invalidate('approvals');
      FPH.dashboardUI.goTo(returnTab);
    } catch (e) { FPH.toast.error(e.message); }
  }

  function filterProperties(status) {
    _propFilter = status || 'all';
    FPH.dashboard.invalidate('properties');
    FPH.dashboardUI.goTo('properties');
  }

  async function approveAll() {
    if (!confirm('Approve every listing that is waiting for review?')) return;
    const returnTab = FPH.dashboard.getCurrentTab() === 'approvals' ? 'approvals' : 'properties';
    try {
      const r = await FPH.admin.approveAllPending();
      FPH.toast.success(r?.data?.message || 'Approved.');
      _propFilter = 'all';
      FPH.dashboard.invalidate('properties');
      FPH.dashboard.invalidate('overview');
      FPH.dashboard.invalidate('approvals');
      FPH.dashboardUI.goTo(returnTab);
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function reviewProperty(id, decision) {
    const reason = decision === 'rejected' ? prompt('Reason for rejection (will be emailed to the landlord):') : null;
    if (decision === 'rejected' && reason === null) return;
    const returnTab = FPH.dashboard.getCurrentTab() === 'approvals' ? 'approvals' : 'properties';
    try {
      await FPH.admin.reviewProperty(id, decision, reason || '');
      FPH.toast.success(`Property ${decision}.`, decision === 'approved' ? 'Approved' : 'Rejected');
      FPH.dashboard.invalidate('properties');
      FPH.dashboard.invalidate('overview');
      FPH.dashboard.invalidate('approvals');
      await FPH.dashboardUI.goTo(returnTab);
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function toggleUser(id, activateRaw) {
    const activate = activateRaw === true || activateRaw === 'true';   // data-name arrives as a string
    const reason = !activate ? (prompt('Reason for suspension (optional, will be emailed to user):') ?? null) : '';
    if (!activate && reason === null) return;
    try {
      await FPH.admin.setUserActive(id, activate, reason);
      FPH.toast.success(`User ${activate ? 'activated' : 'suspended'}.`);
      FPH.dashboard.invalidate('users');
      FPH.dashboardUI.goTo('users');
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function changeRole(id, role) {
    if (!role) return;
    if (!confirm(`Change this user's role to "${role}"?`)) return;
    try {
      await FPH.admin.changeUserRole(id, role);
      FPH.toast.success('User role updated.');
      FPH.dashboard.invalidate('users');
      FPH.dashboardUI.goTo('users');
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function removeProperty(id, name) {
    if (!confirm(`Permanently remove "${name || 'this listing'}"? It will disappear for everyone.`)) return;
    try {
      await FPH.admin.removeProperty(id);
      FPH.toast.success('Listing removed.');
      FPH.dashboard.invalidate('properties');
      FPH.dashboardUI.goTo('properties');
    } catch (e) { FPH.toast.error(e.message); }
  }

  function searchUsers(query) { _debSearch(query); }

  async function filterUsers(role) {
    const d = await FPH.admin.getUsers({ role: role || undefined }).catch(() => null);
    if (d) {
      const panel = document.getElementById('dashPanel');
      if (panel) panel.innerHTML = FPH.dashboardUIHelpers2.renderUsers(d);
    }
  }

  async function viewUserDetails(id) {
    const modal = document.getElementById('propertyDetailModal');
    const title = document.getElementById('propDetailTitle');
    const body = document.getElementById('propDetailBody');
    if (!modal || !title || !body) {
      FPH.toast.error('User details are unavailable on this page.');
      return;
    }

    modal.classList.add('active');
    title.textContent = 'User Details';
    body.innerHTML = '<div class="loading-center"><div class="loading-spinner"></div><span>Loading user details…</span></div>';
    try {
      const response = await FPH.admin.getUserDetail(id);
      const { user, properties = [], tenancies = [], verifications = [] } = response?.data || {};
      if (!user) throw new Error('User details were not returned.');
      const esc = FPH.utils.escapeHtml;
      const propertyRows = properties.length
        ? `<ul class="overview-detail-list">${properties.map(property =>
            `<li><strong>${esc(property.name || 'Property')}</strong><span>${esc(property.city || '')} · ${esc(property.status || 'unknown')}</span></li>`
          ).join('')}</ul>`
        : '<p class="overview-detail-empty">No landlord listings.</p>';
      const tenancyRows = tenancies.length
        ? `<ul class="overview-detail-list">${tenancies.map(tenancy =>
            `<li><strong>${esc(tenancy.property?.name || 'Property')}</strong><span>${esc(tenancy.status || 'unknown')}</span></li>`
          ).join('')}</ul>`
        : '<p class="overview-detail-empty">No tenancies.</p>';

      body.innerHTML = `
        <div class="overview-user-details">
          <section>
            <h4>Account</h4>
            <dl>
              <dt>Name</dt><dd>${esc(`${user.firstName || ''} ${user.lastName || ''}`.trim() || '—')}</dd>
              <dt>Email</dt><dd>${esc(user.email || '—')}</dd>
              <dt>Role</dt><dd>${esc(user.role || '—')}</dd>
              <dt>Status</dt><dd>${user.isActive === false ? 'Suspended' : 'Active'}</dd>
              <dt>Verification</dt><dd>${esc(user.verification?.status || 'unverified')}</dd>
              <dt>Joined</dt><dd>${user.createdAt ? esc(FPH.utils.formatDate(user.createdAt)) : '—'}</dd>
            </dl>
          </section>
          <section><h4>Landlord listings (${properties.length})</h4>${propertyRows}</section>
          <section><h4>Tenancies (${tenancies.length})</h4>${tenancyRows}</section>
          <p class="overview-detail-empty">Identity submissions: ${verifications.length}</p>
        </div>`;
    } catch (error) {
      body.innerHTML = `<div class="alert alert-danger">${FPH.utils.escapeHtml(error.message || 'Could not load user details.')}</div>`;
    }
  }

  async function viewPropertyDetails(id) {
    const modal = document.getElementById('propertyDetailModal');
    const title = document.getElementById('propDetailTitle');
    const body = document.getElementById('propDetailBody');
    if (!modal || !title || !body) {
      FPH.toast.error('Property details are unavailable on this page.');
      return;
    }

    modal.classList.add('active');
    title.textContent = 'Property Details';
    body.innerHTML = '<div class="loading-center"><div class="loading-spinner"></div><span>Loading property details…</span></div>';
    try {
      const response = await FPH.api.get(`/properties/${encodeURIComponent(id)}`);
      const property = response?.data?.property;
      if (!property) throw new Error('Property details were not returned.');
      const esc = FPH.utils.escapeHtml;
      const photos = (Array.isArray(property.images) ? property.images : [])
        .map(image => image?.url)
        .filter(url => typeof url === 'string' && /^https?:\/\//i.test(url));
      const landlord = property.landlord || {};
      title.textContent = property.name || 'Property Details';
      body.innerHTML = `
        <div class="overview-property-details">
          ${photos.length
            ? `<div class="overview-property-photos">${photos.map((url, index) =>
                `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(url)}" alt="${esc(`${property.name || 'Property'} photo ${index + 1}`)}" loading="eager"></a>`
              ).join('')}</div>`
            : '<p class="overview-detail-empty">No photos uploaded.</p>'}
          <dl>
            <dt>Status</dt><dd>${esc(property.status || 'unknown')}</dd>
            <dt>Type</dt><dd>${esc(property.propertyType || '—')}</dd>
            <dt>Location</dt><dd>${esc([property.address, property.city].filter(Boolean).join(', ') || '—')}</dd>
            <dt>Rent</dt><dd>${esc(FPH.utils.formatGHS(property.price))} / month</dd>
            <dt>Landlord</dt><dd>${esc(`${landlord.firstName || ''} ${landlord.lastName || ''}`.trim() || '—')}</dd>
            <dt>Landlord email</dt><dd>${esc(landlord.email || '—')}</dd>
          </dl>
          ${property.description ? `<section><h4>Description</h4><p>${esc(property.description)}</p></section>` : ''}
        </div>`;
    } catch (error) {
      body.innerHTML = `<div class="alert alert-danger">${FPH.utils.escapeHtml(error.message || 'Could not load property details.')}</div>`;
    }
  }

  async function reviewVerification(userId, decision) {
    const reason = decision === 'rejected' ? prompt('Reason for rejection:') : null;
    if (decision === 'rejected' && reason === null) return;
    const returnTab = FPH.dashboard.getCurrentTab() === 'approvals' ? 'approvals' : 'verifications';
    try {
      await FPH.admin.reviewVerification(userId, decision, reason || '');
      FPH.toast.success(`Verification ${decision}.`);
      FPH.dashboard.invalidate('verifications');
      FPH.dashboard.invalidate('overview');
      FPH.dashboard.invalidate('approvals');
      FPH.dashboardUI.goTo(returnTab);
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function override(userId) {
    const reason = prompt('Reason for manual verification override:');
    if (!reason) { FPH.toast.error('A reason is required for admin override.'); return; }
    const returnTab = FPH.dashboard.getCurrentTab() === 'approvals' ? 'approvals' : 'verifications';
    try {
      await FPH.admin.overrideVerification(userId, reason);
      FPH.toast.success('User manually verified.');
      FPH.dashboard.invalidate('verifications');
      FPH.dashboard.invalidate('approvals');
      FPH.dashboardUI.goTo(returnTab);
    } catch (e) { FPH.toast.error(e.message); }
  }

  return { reviewProperty, removeProperty, getPropFilter, setApprovalMode, filterProperties, approveAll, refreshPendingBadge, toggleUser, changeRole, searchUsers, filterUsers, viewUserDetails, viewPropertyDetails, reviewVerification, override };
})();