'use strict';
window.FPH = window.FPH || {};

window.FPH.dashboardUIHelpers2 = (() => {
  const I      = n => FPH.icons?.get(n) || '';
  const esc    = s => FPH.utils.escapeHtml(s);
  const ghs    = n => FPH.utils.formatGHS(n);
  const dt     = d => FPH.utils.formatDate(d);
  const ago    = d => FPH.utils.timeAgo(d);
  const cap    = s => FPH.utils.capitalize(s);
  const badge  = s => FPH.dashboardUIHelpers.statusBadge(s);
  const empty  = (icon,t,d,a) => FPH.dashboardUIHelpers.emptyState(icon,t,d,a);
  const header = (t,s,a) => FPH.dashboardUIHelpers.panelHeader(t,s,a);
  const photoUrl = value => {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value, window.location.origin);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  };

  /* ── Inquiries / Chat ──────────────────────────────────── */
  function renderInquiries(data) {
    const items = data?.data?.inquiries || [];
    const role  = FPH.dashboard.getRole();
    const isLandlordOrAdmin = role==='landlord'||role==='admin';
    const description = role === 'admin'
      ? 'Conversations you participate in'
      : 'Private property conversations between tenants and landlords';

    return `
      ${header('Messages', description,
        !isLandlordOrAdmin
          ? `<button class="btn btn-primary btn-sm" data-action="FPH.chatUI.openNewModal">${I('plus')} Message a landlord</button>`
          : '')}
      ${items.length === 0
        ? empty('message-square','No Conversations',
            role === 'admin'
              ? 'Only conversations where you are a participant appear here.'
              : isLandlordOrAdmin
                ? 'When a tenant messages you about one of your listings, the conversation will appear here.'
                : 'Start a conversation from a property listing or send a new message.',
            !isLandlordOrAdmin
              ? `<button class="btn btn-primary" data-action="FPH.chatUI.openNewModal">${I('plus')} Message a landlord</button>`
              : '')
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Subject</th><th>Property</th><th>${isLandlordOrAdmin?'From':'To'}</th><th>Status</th><th>Last Activity</th><th>Actions</th></tr></thead>
            <tbody>${items.map(q => {
              const me      = FPH.auth.getUser()?._id;
              const other   = q.sender?._id===me||q.sender===me ? q.recipient : q.sender;
              const otherName = (other?.firstName||'')+' '+(other?.lastName||'');
              return `<tr>
                <td>
                  <div style="font-weight:500;display:flex;align-items:center;gap:8px;">
                    ${q.unreadCount ? `<span class="badge badge-danger" style="padding:2px 6px;font-size:10px;">${q.unreadCount}</span>` : ''}
                    ${esc(q.subject||'Inquiry')}
                  </div>
                </td>
                <td style="color:var(--gray-600);font-size:13px;">${esc(q.property?.name||'—')}</td>
                <td style="font-size:13px;">${esc(otherName.trim()||'—')}</td>
                <td>${badge(q.status)}</td>
                <td style="color:var(--gray-400);font-size:12px;">${ago(q.updatedAt||q.createdAt)}</td>
                <td><div class="table-actions">
                  <button class="btn btn-outline btn-sm" data-action="FPH.chatUI.openThread" data-value="${esc(q._id)}">${I('message-square')} Open</button>
                  ${q.status!=='closed'
                    ? `<button class="btn btn-ghost btn-sm" data-action="FPH.chatUI.close" data-value="${esc(q._id)}">Close</button>`
                    : ''}
                </div></td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`}`;
  }

  /* ── Maintenance ───────────────────────────────────────── */
  function renderMaintenance(data) {
    const items = data?.data?.requests || [];
    const role  = FPH.dashboard.getRole();
    const PRIORITY_COLORS = { low:'success', medium:'warning', high:'danger', emergency:'danger' };

    return `
      ${header('Maintenance','Track and manage maintenance requests',
        role==='tenant'
          ? `<button class="btn btn-primary btn-sm" data-action="FPH.maintenanceUI.openCreateModal">${I('plus')} New Request</button>`
          : '')}
      ${items.length === 0
        ? empty('tool','No Maintenance Requests',
            role==='tenant'
              ? 'Submit a request when something needs attention.'
              : 'No maintenance requests from your tenants.',
            role==='tenant'
              ? `<button class="btn btn-primary" data-action="FPH.maintenanceUI.openCreateModal">${I('plus')} Submit Request</button>`
              : '')
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Title</th><th>Property</th><th>Priority</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>${items.map(x => `<tr>
              <td><div style="font-weight:500;">${esc(x.title||'Request')}</div></td>
              <td style="font-size:13px;color:var(--gray-600);">${esc(x.property?.name||'—')}</td>
              <td><span class="badge badge-${PRIORITY_COLORS[x.priority]||'neutral'}">${esc(cap(x.priority||''))}</span></td>
              <td>${badge(x.status)}</td>
              <td style="font-size:12px;color:var(--gray-400);">${dt(x.createdAt)}</td>
              <td><div class="table-actions">
                <button class="btn btn-outline btn-sm" data-action="FPH.maintenanceUI.viewDetails" data-value="${esc(x._id)}">Details</button>
                ${role!=='tenant'&&x.status!=='completed'&&x.status!=='cancelled'
                  ? `<select class="form-control" style="height:32px;font-size:12px;padding:0 8px;min-width:130px;" data-action-change="FPH.maintenanceUI.updateStatus" data-value="${esc(x._id)}">
                      <option value="">Update status</option>
                      <option value="in_progress"${x.status==='in_progress'?' selected':''}>In Progress</option>
                      <option value="completed"${x.status==='completed'?' selected':''}>Completed</option>
                      <option value="cancelled"${x.status==='cancelled'?' selected':''}>Cancelled</option>
                    </select>`
                  : ''}
                ${x.status==='completed'&&role==='tenant'&&!x.rating
                  ? `<button class="btn btn-outline btn-sm" data-action="FPH.maintenanceUI.openRateModal" data-value="${esc(x._id)}">${I('star')} Rate</button>`
                  : ''}
              </div></td>
            </tr>`).join('')}</tbody>
          </table></div>`}`;
  }

  /* ── Admin: Users ──────────────────────────────────────── */
  function renderUsers(data) {
    const users = data?.data?.users || [];
    const total = data?.data?.total || 0;

    return `
      ${header('User Management',`${total} registered users`,
        `<div class="panel-actions">
          <div class="search-bar"><span>${I('search')}</span>
            <input type="text" class="form-control" id="userSearchInput" placeholder="Search users…" data-action="FPH.adminUI.searchUsers" data-target="input" style="height:36px;">
          </div>
          <select class="form-control" style="height:36px;width:140px;" data-action-change="FPH.adminUI.filterUsers">
            <option value="">All roles</option>
            <option value="tenant">Tenants</option>
            <option value="landlord">Landlords</option>
            <option value="admin">Admins</option>
          </select>
        </div>`)}
      ${users.length === 0
        ? empty('users','No Users Found','No users match the current filter.')
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>User</th><th>Role</th><th>Verification</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
            <tbody>${users.map(u => `<tr>
              <td><div class="table-user">
                <div class="table-avatar">${esc(FPH.utils.initials(u.firstName,u.lastName))}</div>
                <div><div class="table-user-name">${esc(u.firstName+' '+u.lastName)}</div>
                     <div class="table-user-email">${esc(u.email)}</div></div>
              </div></td>
              <td>${badge(u.role)}</td>
              <td>${badge(u.verification?.status||'unverified')}</td>
              <td>${u.isActive!==false?'<span class="badge badge-success">Active</span>':'<span class="badge badge-danger">Suspended</span>'}</td>
              <td style="font-size:12px;color:var(--gray-400);">${dt(u.createdAt)}</td>
              <td><div class="table-actions">
                ${u.isActive!==false
                  ? `<button class="btn btn-danger btn-sm" data-action="FPH.adminUI.toggleUser" data-value="${esc(u._id)}" data-name="false">Suspend</button>`
                  : `<button class="btn btn-secondary btn-sm" data-action="FPH.adminUI.toggleUser" data-value="${esc(u._id)}" data-name="true">Activate</button>`}
                <select class="form-control" style="height:32px;font-size:12px;padding:0 8px;min-width:120px;" data-action-change="FPH.adminUI.changeRole" data-value="${esc(u._id)}">
                  <option value="">Change role</option>
                  <option value="tenant">Tenant</option>
                  <option value="landlord">Landlord</option>
                  <option value="admin">Admin</option>
                </select>
              </div></td>
            </tr>`).join('')}</tbody>
          </table></div>`}`;
  }

  /* ── Admin: Properties ─────────────────────────────────── */
  function renderAdminProperties(data) {
    const d      = data?.data || {};
    const props  = d.properties || [];
    const counts = d.counts || { pending: 0, approved: 0, rejected: 0 };
    const filter = d.filter || 'all';
    const review = !!d.settings?.requireListingApproval;
    const all    = counts.pending + counts.approved + counts.rejected;

    const chip = (key, label, n, alert) =>
      `<button class="chip${filter === key ? ' active' : ''}${alert && n ? ' alert' : ''}" data-action="FPH.adminUI.filterProperties" data-value="${key}">${label}<span class="count">${n}</span></button>`;
    const emptyMsg = {
      pending:  ['check-circle', 'Nothing waiting for approval', 'You are all caught up.'],
      approved: ['building',     'No live listings yet',         'Approved listings appear here.'],
      rejected: ['building',     'Nothing taken down',           'Listings you take down appear here.'],
      all:      ['building',     'No listings yet',              'No properties have been added.'],
    }[filter] || ['building', 'No listings', ''];

    return `
      ${header('Listings & approvals', 'Review submitted property details and photos, then approve or take down listings.')}

      <div class="approval-card">
        <div>
          <strong>When a landlord adds a listing</strong>
          <span class="hint">${review
            ? 'It stays hidden until you approve it. Landlords are emailed your decision.'
            : 'It goes live immediately. You can still take it down at any time.'}</span>
        </div>
        <div class="seg" role="group" aria-label="Listing approval mode">
          <button class="${review ? '' : 'active'}" data-action="FPH.adminUI.setApprovalMode" data-value="instant">Publish instantly</button>
          <button class="${review ? 'active' : ''}" data-action="FPH.adminUI.setApprovalMode" data-value="review">I approve first</button>
        </div>
      </div>

      ${counts.pending > 0 ? `<div class="banner banner-warning">
        <div class="banner-content">${I('clock')} ${counts.pending} listing${counts.pending > 1 ? 's are' : ' is'} waiting for approval.</div>
        <div>
          ${filter !== 'pending' ? `<button class="btn btn-outline btn-sm" data-action="FPH.adminUI.filterProperties" data-value="pending">Review</button>` : ''}
          <button class="btn btn-primary btn-sm" data-action="FPH.adminUI.approveAll">Approve all</button>
        </div></div>` : ''}

      <div class="chip-row">
        ${chip('pending',  'Waiting',     counts.pending, true)}
        ${chip('approved', 'Live',        counts.approved)}
        ${chip('rejected', 'Taken down',  counts.rejected)}
        ${chip('all',      'All',         all)}
      </div>

      ${props.length === 0
        ? empty(emptyMsg[0], emptyMsg[1], emptyMsg[2])
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Property</th><th>Photos</th><th>Landlord</th><th>City</th><th>Price</th><th>Status</th><th>Added</th><th>Actions</th></tr></thead>
            <tbody>${props.map(p => `<tr>
              <td><div style="font-weight:500;">${esc(p.name||'')}</div>
                  <div style="font-size:12px;color:var(--gray-500);">${esc(cap(p.propertyType||''))}</div></td>
              <td>${(() => {
                const photos = (Array.isArray(p.images) ? p.images : []).map(image => photoUrl(image?.url)).filter(Boolean);
                if (!photos.length) return '<span class="admin-no-photos">No photos uploaded</span>';
                const alt = esc(`${p.name || 'Property'} photo`);
                return `<div class="admin-photo-cell">
                  <a href="${esc(photos[0])}" target="_blank" rel="noopener noreferrer" aria-label="Open first property photo">
                    <img class="admin-photo-thumb" src="${esc(photos[0])}" alt="${alt}" width="64" height="48">
                  </a>
                  <details class="admin-photo-details">
                    <summary>View ${photos.length} photo${photos.length === 1 ? '' : 's'}</summary>
                    <div class="admin-photo-links">${photos.map((url, index) =>
                      `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open photo ${index + 1}</a>`
                    ).join('')}</div>
                  </details>
                </div>`;
              })()}</td>
              <td><div style="font-size:13px;">${esc((p.landlord?.firstName||'')+' '+(p.landlord?.lastName||''))}</div>
                  <div style="font-size:11px;color:var(--gray-400);">${esc(p.landlord?.email||'')}</div></td>
              <td>${esc(p.city||'')}</td>
              <td style="font-weight:600;">${ghs(p.price)}</td>
              <td>${badge(p.status)}</td>
              <td style="font-size:12px;color:var(--gray-400);">${dt(p.createdAt)}</td>
              <td><div class="table-actions">
                ${p.status!=='approved' ? `<button class="btn btn-secondary btn-sm" data-action="FPH.adminUI.reviewProperty" data-value="${esc(p._id)}" data-name="approved">${I('check')} ${p.status==='rejected'?'Restore':'Approve'}</button>` : ''}
                ${p.status!=='rejected' ? `<button class="btn btn-danger btn-sm" data-action="FPH.adminUI.reviewProperty" data-value="${esc(p._id)}" data-name="rejected">${I('x')} Take down</button>` : ''}
                <button class="btn btn-ghost btn-sm" data-action="FPH.adminUI.removeProperty" data-value="${esc(p._id)}" data-name="${esc(p.name||'')}">Remove</button>
              </div></td>
            </tr>`).join('')}</tbody>
          </table></div>`}`;
  }

  /* ── Admin: Verifications ──────────────────────────────── */
  function renderVerifications(data) {
    const users = data?.data?.users || [];

    return `
      ${header('Verification Queue',`${users.length} users pending identity review`)}
      ${users.length === 0
        ? empty('shield-check','All Verified','No identity submissions are pending review.')
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>User</th><th>Ghana Card</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>${users.map(u => {
              const v = u.verification || {};
              return `<tr>
                <td><div class="table-user">
                  <div class="table-avatar">${esc(FPH.utils.initials(u.firstName,u.lastName))}</div>
                  <div><div class="table-user-name">${esc(u.firstName+' '+u.lastName)}</div>
                       <div class="table-user-email">${esc(u.email)}</div></div>
                </div></td>
                <td>
                  <div style="font-size:13px;font-weight:500;">${esc(v.ghanaCardNumber||'—')}</div>
                  <div style="font-size:11px;color:var(--gray-500);">${esc(v.ghanaCardName||'')}</div>
                  ${v.ghanaCardImageUrl ? `<a href="${esc(v.ghanaCardImageUrl)}" target="_blank" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11px;">${I('eye')} View Card</a>` : ''}
                </td>
                <td style="font-size:12px;color:var(--gray-400);">${v.submittedAt?dt(v.submittedAt):'—'}</td>
                <td><div class="table-actions">
                  <button class="btn btn-secondary btn-sm" data-action="FPH.adminUI.reviewVerification" data-value="${esc(u._id)}" data-name="approved">${I('check-circle')} Approve</button>
                  <button class="btn btn-danger btn-sm" data-action="FPH.adminUI.reviewVerification" data-value="${esc(u._id)}" data-name="rejected">${I('x-circle')} Reject</button>
                  <button class="btn btn-outline btn-sm" data-action="FPH.adminUI.override" data-value="${esc(u._id)}">Override</button>
                </div></td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`}`;
  }

  function renderApprovalCenter(data) {
    const listingData = data?.listings;
    const pendingListings = listingData?.data?.counts?.pending || 0;
    const pendingVerifications = data?.verifications?.data?.users?.length || 0;

    return `
      ${header('Approvals Center', 'Review landlord listings and identity submissions from one place.')}
      <div class="stats-grid approval-center-stats">
        ${FPH.dashboardUIHelpers.statCard('building', 'Listings waiting', pendingListings, 'Landlord details and photos', 'green', 'FPH.adminUI.filterProperties', 'pending')}
        ${FPH.dashboardUIHelpers.statCard('shield', 'Identity checks', pendingVerifications, 'Pending verification submissions', 'amber', 'FPH.dashboardUI.goTo', 'verifications')}
      </div>
      <section class="approval-center-queue" aria-label="Landlord listing approvals">
        ${renderAdminProperties(listingData)}
      </section>
      <section class="approval-center-queue" aria-label="Identity verification approvals">
        ${renderVerifications(data?.verifications)}
      </section>
      <section class="card approval-center-messages" aria-labelledby="approvalCenterMessagesHeading">
        <div class="card-header"><h3 id="approvalCenterMessagesHeading">Landlord-tenant conversations</h3></div>
        <div class="card-body">
          <p>Landlords and tenants can message each other from the Messages tab. Conversations are private to their participants; admins can only access threads they participate in.</p>
        </div>
      </section>`;
  }

  /* ── Admin: Audit Log ──────────────────────────────────── */
  function renderAuditLog(data) {
    const logs  = data?.data?.logs  || [];
    const total = data?.data?.total || 0;

    return `
      ${header('Audit Log',`${total} administrative actions recorded`)}
      ${logs.length === 0
        ? empty('clipboard','No Audit Records','No administrative actions have been recorded yet.')
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Action</th><th>Admin</th><th>Target</th><th>Details</th><th>When</th></tr></thead>
            <tbody>${logs.map(l => `<tr>
              <td><span class="badge badge-neutral" style="font-size:11px;">${esc(l.action||'')}</span></td>
              <td style="font-size:13px;">${esc((l.admin?.firstName||'')+' '+(l.admin?.lastName||''))}</td>
              <td style="font-size:12px;color:var(--gray-500);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(l.target||'—')}</td>
              <td style="font-size:12px;color:var(--gray-600);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(l.details||'—')}</td>
              <td style="font-size:12px;color:var(--gray-400);white-space:nowrap;">${ago(l.createdAt)}</td>
            </tr>`).join('')}</tbody>
          </table></div>`}`;
  }

  return { renderInquiries, renderMaintenance, renderUsers, renderAdminProperties, renderVerifications, renderApprovalCenter, renderAuditLog };
})();