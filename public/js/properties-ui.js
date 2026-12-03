'use strict';
window.FPH = window.FPH || {};

window.FPH.propertiesUI = (() => {
  const I   = n => FPH.icons?.get(n) || '';
  const esc = s => FPH.utils.escapeHtml(s);

  // Servers behind Vercel reject request bodies over ~4.5 MB, so phone photos
  // (3-8 MB each) are resized in the browser before upload.
  const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

  async function _shrink(file, maxDim, quality) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch (_) { return file; }
  }

  async function _prepareImages(files) {
    if (files.length > 8) throw new Error('You can add up to 8 photos.');
    let out = await Promise.all(files.map(f => _shrink(f, 1600, 0.8)));
    let total = out.reduce((s, f) => s + f.size, 0);
    if (total > MAX_TOTAL_BYTES) {
      out = await Promise.all(files.map(f => _shrink(f, 1200, 0.65)));
      total = out.reduce((s, f) => s + f.size, 0);
    }
    if (total > MAX_TOTAL_BYTES) {
      throw new Error(`Your photos total ${(total / 1048576).toFixed(1)} MB. Please use fewer or smaller photos (limit about 4 MB per listing).`);
    }
    return out;
  }

  function _clearErrors() {
    document.querySelectorAll('#propertyModal .form-error').forEach(e => { e.textContent = ''; e.classList.remove('visible'); });
    document.querySelectorAll('#propertyModal .form-control.error').forEach(e => e.classList.remove('error'));
  }

  function openCreateModal() {
    _clearErrors();
    const fi = document.getElementById('pm-images'); if (fi) fi.value = '';
    document.getElementById('pm-id').value          = '';
    document.getElementById('pm-name').value        = '';
    document.getElementById('pm-type').value        = 'apartment';
    document.getElementById('pm-address').value     = '';
    document.getElementById('pm-city').value        = '';
    document.getElementById('pm-price').value       = '';
    document.getElementById('pm-rooms').value       = '2';
    document.getElementById('pm-baths').value       = '1';
    document.getElementById('pm-desc').value        = '';
    document.getElementById('propertyModalTitle').textContent = 'Add New Listing';
    document.getElementById('propertyModal').classList.add('active');
  }

  async function viewDetails(id) {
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
      const response = await FPH.properties.getById(id, { fresh: true });
      const property = response?.data?.property;
      if (!property) throw new Error('Property details were not returned.');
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
      body.innerHTML = `<div class="alert alert-danger">${esc(error.message || 'Could not load property details.')}</div>`;
    }
  }

  async function openEditModal(id) {
    try {
      _clearErrors();
      const fi = document.getElementById('pm-images'); if (fi) fi.value = '';
      if (!id) { FPH.toast.error('Could not tell which listing to edit. Please refresh and try again.'); return; }
      const d = await FPH.properties.getById(id, { fresh: true });
      const p = d?.data?.property || d?.data || {};
      document.getElementById('pm-id').value          = p._id || '';
      document.getElementById('pm-name').value        = p.name || '';
      document.getElementById('pm-type').value        = p.propertyType || 'apartment';
      document.getElementById('pm-address').value     = p.address || '';
      document.getElementById('pm-city').value        = p.city || '';
      document.getElementById('pm-price').value       = p.price || '';
      document.getElementById('pm-rooms').value       = p.rooms || '2';
      document.getElementById('pm-baths').value       = p.bathrooms || '1';
      document.getElementById('pm-desc').value        = p.description || '';
      document.getElementById('propertyModalTitle').textContent = 'Edit Listing';
      document.getElementById('propertyModal').classList.add('active');
    } catch (e) { FPH.toast.error(e.message); }
  }

  async function submit() {
    const id      = document.getElementById('pm-id').value;
    const payload = {
      name:         document.getElementById('pm-name').value.trim(),
      propertyType: document.getElementById('pm-type').value,
      address:      document.getElementById('pm-address').value.trim(),
      city:         document.getElementById('pm-city').value,
      price:        document.getElementById('pm-price').value,
      rooms:        document.getElementById('pm-rooms').value,
      bathrooms:    document.getElementById('pm-baths').value,
      description:  document.getElementById('pm-desc').value.trim(),
    };

    _clearErrors();
    const { valid, errors } = FPH.validation.validate(payload, FPH.validation.schemas.property);
    if (!valid) {
      Object.entries(errors).forEach(([f, msg]) => {
        const errEl = document.getElementById(`pm-${f}-err`);
        if (errEl) { errEl.textContent = msg; errEl.classList.add('visible'); }
        const inp = document.getElementById(`pm-${f}`);
        if (inp) inp.classList.add('error');
      });
      FPH.toast.error('Please fix the highlighted fields.'); return;
    }

    const rawImages = [...(document.getElementById('pm-images')?.files || [])];
    const btn       = document.getElementById('propertySubmitBtn');
    if (btn) { btn.disabled = true; btn.textContent = rawImages.length ? 'Preparing photos…' : (id ? 'Saving…' : 'Publishing…'); }

    try {
      const images = await _prepareImages(rawImages);
      if (btn) btn.textContent = id ? 'Saving…' : 'Publishing…';
      const res  = id ? await FPH.properties.update(id, payload, images)
                      : await FPH.properties.create(payload, images);
      const live = res?.data?.property?.status === 'approved';
      FPH.toast.success(
        id ? 'Listing updated.' : (live ? 'Your listing is live.' : 'Listing created. It is now pending admin approval.'),
        id ? 'Updated' : (live ? 'Published' : 'Submitted'));
      if (res?.data?.warning) FPH.toast.warning(res.data.warning);
      document.getElementById('propertyModal').classList.remove('active');
      FPH.dashboard.invalidate('listings');
      FPH.dashboard.invalidate('overview');
      FPH.dashboardUI.goTo('listings');
    } catch (e) { FPH.toast.error(e.message); }
    finally { if (btn) { btn.disabled = false; btn.textContent = 'Save Listing'; } }
  }

  function confirmDelete(id, name) {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
    FPH.properties.remove(id)
      .then(() => {
        FPH.toast.success('Listing removed.');
        FPH.dashboard.invalidate('listings');
        FPH.dashboard.invalidate('overview');
        FPH.dashboardUI.goTo('listings');
      })
      .catch(e => FPH.toast.error(e.message));
  }

  return { openCreateModal, viewDetails, openEditModal, submit, confirmDelete };
})();