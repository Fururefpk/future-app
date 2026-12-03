'use strict';
window.FPH = window.FPH || {};

window.FPH.maintenanceUI = (() => {
  async function viewDetails(id) {
    const modal = document.getElementById('maintenanceDetailModal');
    const title = document.getElementById('maintenanceDetailTitle');
    const body = document.getElementById('maintenanceDetailBody');
    if (!modal || !title || !body) {
      FPH.toast.error('Maintenance details are unavailable on this page.');
      return;
    }

    modal.classList.add('active');
    title.textContent = 'Maintenance Details';
    body.innerHTML = '<div class="loading-center"><div class="loading-spinner"></div><span>Loading request details…</span></div>';
    try {
      const response = await FPH.maintenance.getById(id);
      const request = response?.data?.request;
      if (!request) throw new Error('Maintenance request details were not returned.');
      const esc = FPH.utils.escapeHtml;
      const property = request.property || {};
      const photos = (Array.isArray(request.images) ? request.images : [])
        .map(image => image?.url)
        .filter(url => typeof url === 'string' && /^https?:\/\//i.test(url));
      title.textContent = request.title || 'Maintenance Details';
      body.innerHTML = `
        <div class="overview-property-details">
          ${photos.length
            ? `<div class="overview-property-photos">${photos.map((url, index) =>
                `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(url)}" alt="${esc(`${request.title || 'Maintenance'} photo ${index + 1}`)}" loading="eager"></a>`
              ).join('')}</div>`
            : '<p class="overview-detail-empty">No photos attached.</p>'}
          <dl>
            <dt>Status</dt><dd>${esc(FPH.utils.capitalize(request.status || 'unknown'))}</dd>
            <dt>Priority</dt><dd>${esc(FPH.utils.capitalize(request.priority || '—'))}</dd>
            <dt>Property</dt><dd>${esc(property.name || '—')}</dd>
            <dt>Location</dt><dd>${esc([property.address, property.city].filter(Boolean).join(', ') || '—')}</dd>
            <dt>Submitted</dt><dd>${request.createdAt ? esc(FPH.utils.formatDate(request.createdAt)) : '—'}</dd>
            <dt>Scheduled</dt><dd>${request.scheduledAt ? esc(FPH.utils.formatDate(request.scheduledAt)) : 'Not scheduled'}</dd>
            <dt>Technician</dt><dd>${esc(request.technicianName || 'Not assigned')}</dd>
            <dt>Technician phone</dt><dd>${esc(request.technicianPhone || '—')}</dd>
          </dl>
          ${request.description ? `<section><h4>Issue reported</h4><p>${esc(request.description)}</p></section>` : ''}
          ${request.notes ? `<section><h4>Landlord update</h4><p>${esc(request.notes)}</p></section>` : ''}
          ${request.rating?.score ? `<section><h4>Your rating</h4><p>${esc(String(request.rating.score))} / 5${request.rating.comment ? ` — ${esc(request.rating.comment)}` : ''}</p></section>` : ''}
        </div>`;
    } catch (error) {
      body.innerHTML = `<div class="alert alert-danger">${FPH.utils.escapeHtml(error.message || 'Could not load maintenance details.')}</div>`;
    }
  }

  function openCreateModal() {
    if (!FPH.storage.Session.isDemo && !FPH.auth.isVerified()) {
      FPH.toast.warning('Identity verification is required to submit maintenance requests.', 'Verification Required');
      FPH.dashboardUI.openVerification();
      return;
    }
    document.getElementById('mx-title').value    = '';
    document.getElementById('mx-desc').value     = '';
    document.getElementById('mx-priority').value = 'medium';
    document.getElementById('maintenanceModal').classList.add('active');
  }

  async function submit() {
    const title    = document.getElementById('mx-title')?.value?.trim();
    const desc     = document.getElementById('mx-desc')?.value?.trim();
    const priority = document.getElementById('mx-priority')?.value;
    const images   = [...(document.getElementById('mx-images')?.files || [])];

    if (!title) { FPH.toast.error('Title is required.'); return; }
    if (!desc)  { FPH.toast.error('Description is required.'); return; }

    // Find active tenancy for property ID
    let propertyId = '';
    try {
      const d = await FPH.tenancies.getMine({ status: 'active', limit: 1 });
      propertyId = d?.data?.tenancies?.[0]?.property?._id || d?.data?.tenancies?.[0]?.property || '';
    } catch {}

    if (!propertyId) {
      FPH.toast.error('You need an active tenancy to submit a maintenance request.');
      return;
    }

    try {
      await FPH.maintenance.create({ propertyId, title, description: desc, priority }, images);
      FPH.toast.success('Maintenance request submitted.', 'Submitted');
      document.getElementById('maintenanceModal').classList.remove('active');
      FPH.dashboard.invalidate('maintenance');
      FPH.dashboard.invalidate('overview');
      FPH.dashboardUI.goTo('maintenance');
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function updateStatus(id, status) {
    if (!status) return;
    try {
      await FPH.maintenance.update(id, { status });
      FPH.toast.success('Status updated.');
      FPH.dashboard.invalidate('maintenance');
      FPH.dashboard.invalidate('overview');
      FPH.dashboardUI.goTo('maintenance');
    } catch (e) { FPH.toast.error(e.message); }
  }

  function openRateModal(id) {
    const rating = prompt('Rate this completed request (1-5 stars):');
    if (!rating || isNaN(Number(rating))) return;
    const comment = prompt('Add a comment (optional):') || '';
    FPH.maintenance.rateRequest(id, Number(rating), comment)
      .then(() => { FPH.toast.success('Thank you for your feedback.'); FPH.dashboard.invalidate('maintenance'); FPH.dashboard.invalidate('overview'); FPH.dashboardUI.goTo('maintenance'); })
      .catch(e  => FPH.toast.error(e.message));
  }

  return { viewDetails, openCreateModal, submit, updateStatus, openRateModal };
})();