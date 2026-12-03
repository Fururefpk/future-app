'use strict';
window.FPH = window.FPH || {};

window.FPH.tenanciesUI = (() => {
  async function viewDetails(id) {
    const modal = document.getElementById('tenancyDetailModal');
    const title = document.getElementById('tenancyDetailTitle');
    const body = document.getElementById('tenancyDetailBody');
    if (!modal || !title || !body) {
      FPH.toast.error('Tenancy details are unavailable on this page.');
      return;
    }

    modal.classList.add('active');
    title.textContent = 'Tenancy Details';
    body.innerHTML = '<div class="loading-center"><div class="loading-spinner"></div><span>Loading tenancy details…</span></div>';
    try {
      const response = await FPH.tenancies.getById(id);
      const tenancy = response?.data?.tenancy;
      if (!tenancy) throw new Error('Tenancy details were not returned.');
      const esc = FPH.utils.escapeHtml;
      const property = tenancy.property || {};
      const contact = FPH.dashboard.getRole() === 'landlord' ? tenancy.tenant : tenancy.landlord;
      const contactLabel = FPH.dashboard.getRole() === 'landlord' ? 'Tenant' : 'Landlord';
      title.textContent = property.name ? `Tenancy — ${property.name}` : 'Tenancy Details';
      body.innerHTML = `
        <div class="overview-property-details">
          <dl>
            <dt>Status</dt><dd>${esc(tenancy.status || 'unknown')}</dd>
            <dt>Property</dt><dd>${esc(property.name || '—')}</dd>
            <dt>Location</dt><dd>${esc([property.address, property.city].filter(Boolean).join(', ') || '—')}</dd>
            <dt>Monthly rent</dt><dd>${esc(FPH.utils.formatGHS(tenancy.monthlyRent))}</dd>
            <dt>${contactLabel}</dt><dd>${esc(`${contact?.firstName || ''} ${contact?.lastName || ''}`.trim() || '—')}</dd>
            <dt>${contactLabel} email</dt><dd>${esc(contact?.email || '—')}</dd>
            <dt>${contactLabel} phone</dt><dd>${esc(contact?.phone || '—')}</dd>
            <dt>Requested</dt><dd>${tenancy.createdAt ? esc(FPH.utils.formatDate(tenancy.createdAt)) : '—'}</dd>
            <dt>Start date</dt><dd>${tenancy.startDate ? esc(FPH.utils.formatDate(tenancy.startDate)) : '—'}</dd>
            <dt>End date</dt><dd>${tenancy.endDate ? esc(FPH.utils.formatDate(tenancy.endDate)) : '—'}</dd>
          </dl>
          ${tenancy.message ? `<section><h4>Tenant's request</h4><p>${esc(tenancy.message)}</p></section>` : ''}
          ${tenancy.rejectionReason ? `<section><h4>Decision note</h4><p>${esc(tenancy.rejectionReason)}</p></section>` : ''}
        </div>`;
    } catch (error) {
      body.innerHTML = `<div class="alert alert-danger">${FPH.utils.escapeHtml(error.message || 'Could not load tenancy details.')}</div>`;
    }
  }

  async function decide(id, decision) {
    const reason = decision === 'rejected'
      ? prompt('Please provide a reason for rejection (will be shown to the tenant):')
      : null;
    if (decision === 'rejected' && reason === null) return;
    try {
      await FPH.tenancies.respond(id, decision, reason || '');
      FPH.toast.success(`Tenancy request ${decision}.`, decision === 'approved' ? 'Approved' : 'Rejected');
      FPH.dashboard.invalidate('tenancies');
      FPH.dashboard.invalidate('overview');
      FPH.dashboardUI.goTo('tenancies');
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function endTenancy(id) {
    const reason = prompt('Reason for ending this tenancy (optional):') ?? null;
    if (reason === null) return;
    if (!confirm('End this tenancy? The tenant will be notified.')) return;
    try {
      await FPH.tenancies.end(id, reason);
      FPH.toast.success('Tenancy ended.');
      FPH.dashboard.invalidate('tenancies');
      FPH.dashboard.invalidate('overview');
      FPH.dashboardUI.goTo('tenancies');
    } catch (e) { FPH.toast.error(e.message); }
  }

  return { viewDetails, decide, endTenancy };
})();