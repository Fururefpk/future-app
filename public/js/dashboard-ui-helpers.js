'use strict';
window.FPH = window.FPH || {};

window.FPH.dashboardUIHelpers = (() => {
  const I   = n  => FPH.icons?.get(n) || '';
  const esc = s  => FPH.utils.escapeHtml(s);
  const ghs = n  => FPH.utils.formatGHS(n);
  const dt  = d  => FPH.utils.formatDate(d);
  const ago = d  => FPH.utils.timeAgo(d);
  const cap = s  => FPH.utils.capitalize(s);

  /* ── Shared components ─────────────────────────────────── */
  function statCard(icon, label, value, sub, color = 'blue', action = '', actionValue = '') {
    const tag = action ? 'button' : 'div';
    const actionAttrs = action
      ? ` type="button" data-action="${esc(action)}" data-value="${esc(actionValue)}" aria-label="${esc(`${label}: ${value}. View details`)}"`
      : '';
    return `<${tag} class="stat-card${action ? ' stat-card-clickable' : ''}"${actionAttrs}>
      <div class="stat-icon-wrap ${color}">${I(icon)}</div>
      <div class="stat-content">
        <div class="stat-value">${esc(String(value))}</div>
        <div class="stat-label">${esc(label)}</div>
        ${sub ? `<div class="stat-change">${esc(sub)}</div>` : ''}
        ${action ? `<div class="stat-action-label">View details ${I('arrow-right')}</div>` : ''}
      </div>
    </${tag}>`;
  }

  function emptyState(icon, title, desc, action = '') {
    return `<div class="empty-state">
      <div class="empty-icon">${I(icon)}</div>
      <div class="empty-title">${esc(title)}</div>
      <div class="empty-desc">${esc(desc)}</div>
      ${action}
    </div>`;
  }

  function statusBadge(status) {
    const map = {
      active: 'success', approved: 'success', paid: 'success', completed: 'success', verified: 'success',
      pending: 'warning', unpaid: 'warning', in_progress: 'warning',
      rejected: 'danger', overdue: 'danger', cancelled: 'danger',
      ended: 'neutral', closed: 'neutral', voided: 'neutral', unverified: 'neutral', open: 'primary',
    };
    const cls = map[status] || 'neutral';
    return `<span class="badge badge-${cls}">${esc(cap(status?.replace('_', ' ') || ''))}</span>`;
  }

  function actionBtn(label, fnPath, type = 'outline', value) {
    const fn = fnPath || 'FPH.dashboardUI.goTo';
    const val = value !== undefined ? ` data-value="${esc(value)}"` : '';
    return `<button class="btn btn-${type} btn-sm" data-action="${fn}"${val}>${label}</button>`;
  }

  function panelHeader(title, subtitle = '', actions = '') {
    return `<div class="panel-header">
      <div><div class="panel-title">${esc(title)}</div>${subtitle ? `<div style="font-size:13px;color:var(--gray-500);margin-top:2px;">${esc(subtitle)}</div>` : ''}</div>
      ${actions ? `<div class="panel-actions">${actions}</div>` : ''}
    </div>`;
  }

  function verificationBanner(user) {
    const v = user?.verification;
    const tenant = FPH.dashboard.getRole() === 'tenant';
    if (v?.status === 'verified') return '';
    if (v?.status === 'pending') {
      return `<div class="banner banner-info">
        <div class="banner-content">${I('info')} Your identity verification is under review. ${tenant ? 'You can browse properties while you wait.' : 'We will notify you within 24-48 hours.'}</div>
      </div>`;
    }
    return `<div class="banner banner-info">
      <div class="banner-content">${I('info')} ${tenant
        ? 'Verify your identity before requesting a tenancy or submitting maintenance requests.'
        : 'Identity verification is optional. You can post and manage listings right now; verify to earn a Verified badge.'}</div>
      <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.openVerification">${tenant ? 'Verify identity' : 'Verify (optional)'}</button>
    </div>`;
  }

  /* ── Overview panel ────────────────────────────────────── */
  function renderOverview(data) {
    const user = FPH.auth.getUser();
    const role = FPH.dashboard.getRole();

    if (role === 'admin') return renderAdminOverview(data);
    if (role === 'landlord') return renderLandlordOverview(data, user);
    return renderTenantOverview(data, user);
  }

  function renderAdminOverview(data) {
    const s = data?.data?.stats || {};
    const recent = data?.data?.recentUsers || [];
    const props  = data?.data?.recentProperties || [];
    const pending = Number(s.properties?.pending || 0);

    return `
      ${panelHeader('Platform Overview', 'Real-time statistics and recent activity',
        '<button class="btn btn-primary btn-sm" data-action="FPH.dashboardUI.goTo" data-value="approvals">Open Approvals Center</button>')}
      <div class="stats-grid">
        ${statCard('users',    'Total Users',      s.users?.total || 0,        `${s.users?.landlords||0} landlords, ${s.users?.tenants||0} tenants`, 'blue', 'FPH.dashboardUI.goTo', 'users')}
        ${statCard('building', 'Total Properties', s.properties?.total || 0,   `${s.properties?.pending||0} pending review`, 'green', 'FPH.adminUI.filterProperties', 'all')}
        ${statCard('list',     'Active Tenancies', s.tenancies?.active || 0,   `${s.tenancies?.total||0} total`, 'amber', 'FPH.dashboardUI.goTo', 'tenancies')}
        ${statCard('shield',   'Pending Verif.',   s.verifications?.pending||0,'awaiting review', 'red', 'FPH.dashboardUI.goTo', 'verifications')}
      </div>
      ${pending ? `<div class="banner banner-warning" role="status">
        <div class="banner-content">${I('clock')} ${pending} listing${pending === 1 ? ' is' : 's are'} waiting for admin approval.</div>
        <button class="btn btn-primary btn-sm" data-action="FPH.adminUI.filterProperties" data-value="pending">Review pending listings</button>
      </div>` : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:8px;">
        <div class="card">
          <div class="card-header">
            <h3>Recent Registrations</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="users">All users</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${recent.length
              ? `<table class="data-table">${recent.map(u => `
                  <tr>
                    <td><div class="table-user">
                      <div class="table-avatar">${esc(FPH.utils.initials(u.firstName,u.lastName))}</div>
                      <div><button class="overview-row-link" data-action="FPH.adminUI.viewUserDetails" data-value="${esc(u._id)}">${esc(`${u.firstName||''} ${u.lastName||''}`.trim()||'User details')}</button>
                           <div class="table-user-email">${esc(u.email)}</div></div>
                    </div></td>
                    <td>${statusBadge(u.role)}</td>
                    <td>${statusBadge(u.verification?.status||'unverified')}</td>
                    <td style="color:var(--gray-400);font-size:12px;">${ago(u.createdAt)}</td>
                  </tr>`).join('')}</table>`
              : emptyState('users','No recent users','No new registrations yet.')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Recent Listings</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.adminUI.filterProperties" data-value="all">Listings &amp; approvals</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${props.length
              ? `<table class="data-table">${props.map(p => `
                  <tr>
                    <td><button class="overview-row-link" data-action="FPH.adminUI.viewPropertyDetails" data-value="${esc(p._id)}">${esc(p.name||'Property details')}</button><div style="font-size:12px;color:var(--gray-500);">${esc(p.city||'')}</div></td>
                    <td>${statusBadge(p.status)}</td>
                    <td style="color:var(--gray-400);font-size:12px;">${ago(p.createdAt)}</td>
                  </tr>`).join('')}</table>`
              : emptyState('building','No listings yet','No properties have been added.')}
          </div>
        </div>
      </div>`;
  }

  function renderTenantOverview(data, user) {
    const tenancies = data?.tenancies?.data?.tenancies || [];
    const pendingTenancies = data?.pendingTenancies?.data?.tenancies || tenancies.filter(t => t.status === 'pending');
    const activeCount = Number(data?.activeTenancies?.data?.total ?? tenancies.filter(t => ['active','approved'].includes(t.status)).length);
    const pendingCount = Number(data?.pendingTenancies?.data?.total ?? pendingTenancies.length);
    const invoices = data?.invoices?.data?.invoices || [];
    const unpaidInvoices = data?.unpaidInvoices?.data?.invoices || invoices.filter(i => i.status === 'unpaid');
    const overdueInvoices = data?.overdueInvoices?.data?.invoices || invoices.filter(i => i.status === 'overdue');
    const unpaidCount = Number(data?.unpaidInvoices?.data?.total ?? unpaidInvoices.length);
    const overdueCount = Number(data?.overdueInvoices?.data?.total ?? overdueInvoices.length);
    const outstandingInvoices = [...new Map([...overdueInvoices, ...unpaidInvoices].map(invoice => [invoice._id, invoice])).values()]
      .sort((a, b) => (a.status === 'overdue' ? -1 : 0) - (b.status === 'overdue' ? -1 : 0)
        || new Date(a.dueDate || 0) - new Date(b.dueDate || 0))
      .slice(0, 5);
    const maintenance = data?.maintenance?.data?.requests || [];
    const maintenanceStats = data?.maintenanceStats?.data?.stats;
    const maintenanceOpen = Array.isArray(maintenanceStats)
      ? maintenanceStats.filter(stat => ['open','in_progress'].includes(stat._id)).reduce((total, stat) => total + Number(stat.count || 0), 0)
      : maintenance.filter(item => ['open','in_progress'].includes(item.status)).length;
    const messages = data?.messages?.data?.inquiries || [];
    const unreadMessages = messages.reduce((total, message) => total + Number(message.unreadCount || 0), 0);
    const maintenanceAction = '<button class="btn btn-primary btn-sm" data-action="FPH.maintenanceUI.openCreateModal">Report an issue</button>';

    return `
      ${verificationBanner(user)}
      ${panelHeader(`Welcome back, ${esc(user?.firstName||'there')}`, 'Stay on top of your home, rent, repairs and messages',
        `<a class="btn btn-outline btn-sm" href="/index.html#properties">Browse homes</a>${activeCount ? '<button class="btn btn-primary btn-sm" data-action="FPH.maintenanceUI.openCreateModal">Report an issue</button>' : ''}`)}
      <div class="stats-grid">
        ${statCard('list', 'Active Tenancies', activeCount, `${pendingCount} request${pendingCount === 1 ? '' : 's'} awaiting a decision`, 'blue', 'FPH.dashboardUI.goTo', 'tenancies')}
        ${statCard('receipt', 'Rent to Pay', unpaidCount + overdueCount, `${overdueCount} overdue`, overdueCount ? 'red' : unpaidCount ? 'amber' : 'green', 'FPH.dashboardUI.goTo', 'rent')}
        ${statCard('tool', 'Open Maintenance', maintenanceOpen, 'open or in progress', maintenanceOpen ? 'amber' : 'green', 'FPH.dashboardUI.goTo', 'maintenance')}
        ${statCard('message-square', 'Unread Messages', unreadMessages, `${messages.length} recent conversations`, unreadMessages ? 'amber' : 'blue', 'FPH.dashboardUI.goTo', 'inquiries')}
      </div>
      ${overdueCount ? `<div class="alert alert-danger">${I('alert-triangle')}
        <div><div class="alert-title">Rent payment overdue</div>You have ${overdueCount} overdue invoice${overdueCount === 1 ? '' : 's'}.</div>
        <button class="btn btn-primary btn-sm" data-action="FPH.dashboardUI.goTo" data-value="rent">Pay rent</button>
      </div>` : ''}
      ${pendingCount ? `<div class="alert alert-info">${I('info')}
        <div><div class="alert-title">Tenancy request awaiting a decision</div>${pendingCount} request${pendingCount === 1 ? ' is' : 's are'} still pending with the landlord.</div>
        <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="tenancies">View requests</button>
      </div>` : ''}
      <div class="overview-tenant-grid">
        <div class="card">
          <div class="card-header"><h3>My Tenancies</h3>
            ${tenancies.length
              ? '<button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="tenancies">All tenancies</button>'
              : '<a class="btn btn-primary btn-sm" href="/index.html#properties">Browse homes</a>'}
          </div>
          <div class="card-body" style="padding:0;">
            ${tenancies.length
              ? `<table class="data-table"><thead><tr><th>Property</th><th>Status</th><th>Since</th><th>Actions</th></tr></thead>
                <tbody>${tenancies.slice(0,5).map(t => {
                  const id = esc(t._id);
                  return `<tr>
                    <td><div style="font-weight:500;">${esc(t.property?.name || 'Property')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(t.property?.city || '')}</div></td>
                    <td>${statusBadge(t.status)}</td>
                    <td style="color:var(--gray-500);font-size:12px;">${dt(t.startDate || t.createdAt)}</td>
                    <td><div class="table-actions">
                      <button class="btn btn-outline btn-sm" data-action="FPH.tenanciesUI.viewDetails" data-value="${id}">Details</button>
                      ${['active','approved'].includes(t.status) ? '<button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="maintenance">Report issue</button>' : ''}
                    </div></td>
                  </tr>`;
                }).join('')}</tbody></table>`
              : emptyState('list', 'No tenancies yet', 'Browse available homes to find a property and send a tenancy request.',
                  '<a class="btn btn-primary btn-sm" href="/index.html#properties">Browse available homes</a>')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Rent to Pay</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="rent">All invoices</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${outstandingInvoices.length
              ? `<table class="data-table"><thead><tr><th>Invoice / Property</th><th>Amount</th><th>Due</th><th>Actions</th></tr></thead>
                <tbody>${outstandingInvoices.map(invoice => {
                  const id = esc(invoice._id);
                  return `<tr>
                    <td><div style="font-weight:500;">${esc(invoice.description || 'Rent invoice')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(invoice.property?.name || 'Property')} · ${statusBadge(invoice.status)}</div></td>
                    <td>${ghs(invoice.amount)}</td>
                    <td style="font-size:12px;${invoice.status === 'overdue' ? 'color:var(--danger);' : ''}">${dt(invoice.dueDate)}</td>
                    <td><div class="table-actions">
                      <button class="btn btn-primary btn-sm" data-action="FPH.rentUI.startPaystack('${id}')">Pay</button>
                      <a class="btn btn-outline btn-sm" href="${FPH.rent.pdfUrl(id)}" target="_blank" rel="noopener noreferrer">Invoice</a>
                    </div></td>
                  </tr>`;
                }).join('')}</tbody></table>`
              : emptyState('check-circle', 'No rent due', 'Unpaid invoices and due dates will appear here.',
                  '<button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="rent">View payment history</button>')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Maintenance Progress</h3>
            ${activeCount ? maintenanceAction : ''}
          </div>
          <div class="card-body" style="padding:0;">
            ${maintenance.length
              ? `<table class="data-table"><thead><tr><th>Request</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
                <tbody>${maintenance.slice(0,5).map(item => {
                  const id = esc(item._id);
                  return `<tr>
                    <td><div style="font-weight:500;">${esc(item.title || 'Maintenance request')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(item.property?.name || 'Property')}</div></td>
                    <td>${statusBadge(item.status)}</td>
                    <td style="font-size:12px;color:var(--gray-500);">${dt(item.createdAt)}</td>
                    <td><div class="table-actions">
                      <button class="btn btn-outline btn-sm" data-action="FPH.maintenanceUI.viewDetails" data-value="${id}">Details</button>
                      ${item.status === 'completed' && !item.rating ? `<button class="btn btn-outline btn-sm" data-action="FPH.maintenanceUI.openRateModal" data-value="${id}">Rate</button>` : ''}
                    </div></td>
                  </tr>`;
                }).join('')}</tbody></table>`
              : emptyState('tool', 'No repair requests', activeCount ? 'Report an issue with your home and track updates here.' : 'Maintenance requests are available after a tenancy becomes active.',
                  activeCount ? '<button class="btn btn-primary btn-sm" data-action="FPH.maintenanceUI.openCreateModal">Report an issue</button>' : '')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Recent Conversations</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="inquiries">Open Messages</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${messages.length
              ? `<table class="data-table"><thead><tr><th>Conversation</th><th>Last activity</th><th></th></tr></thead>
                <tbody>${messages.slice(0,5).map(message => {
                  const me = FPH.auth.getUser()?._id;
                  const other = message.sender?._id === me || message.sender === me ? message.recipient : message.sender;
                  const name = `${other?.firstName || ''} ${other?.lastName || ''}`.trim() || 'Landlord';
                  return `<tr>
                    <td><div style="font-weight:500;">${esc(message.subject || 'Conversation')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(message.property?.name || 'Property')} · ${esc(name)}</div></td>
                    <td style="font-size:12px;color:var(--gray-500);">${ago(message.updatedAt || message.createdAt)}</td>
                    <td><button class="btn btn-outline btn-sm" data-action="FPH.chatUI.openThread" data-value="${esc(message._id)}">Open</button></td>
                  </tr>`;
                }).join('')}</tbody></table>`
              : emptyState('message-square', 'No conversations yet', 'Messages from landlords appear here. Start one from a property listing.',
                  '<a class="btn btn-outline btn-sm" href="/index.html#properties">Browse properties</a>')}
          </div>
        </div>
      </div>`;
  }

  function renderLandlordOverview(data, user) {
    const tenancies = data?.tenancies?.data?.tenancies || [];
    const pendingTenancies = data?.pendingTenancies?.data?.tenancies || tenancies.filter(t => t.status === 'pending');
    const invoices  = data?.invoices?.data?.invoices   || [];
    const listings  = data?.listings?.data?.properties || [];
    const messages  = data?.messages?.data?.inquiries || [];
    const activeCount = Number(data?.activeTenancies?.data?.total ?? tenancies.filter(t => t.status === 'active').length);
    const pendingCount = Number(data?.pendingTenancies?.data?.total ?? pendingTenancies.length);
    const unpaidCount = Number(data?.unpaidInvoices?.data?.total ?? invoices.filter(i => i.status === 'unpaid').length);
    const overdueCount = Number(data?.overdueInvoices?.data?.total ?? invoices.filter(i => i.status === 'overdue').length);
    const unreadCount = messages.reduce((total, message) => total + Number(message.unreadCount || 0), 0);
    const me = FPH.auth.getUser()?._id;

    return `
      ${verificationBanner(user)}
      ${panelHeader(`Welcome back, ${esc(user?.firstName||'there')}`, 'Manage your properties, tenants, rent and conversations',
        '<button class="btn btn-primary btn-sm" data-action="FPH.propertiesUI.openCreateModal">Add a listing</button>')}
      <div class="stats-grid">
        ${statCard('building', 'My Listings', listings.length, `${listings.filter(p => p.status === 'pending').length} awaiting approval`, 'blue', 'FPH.dashboardUI.goTo', 'listings')}
        ${statCard('list', 'Active Tenancies', activeCount, `${pendingCount} requests to review`, 'green', 'FPH.dashboardUI.goTo', 'tenancies')}
        ${statCard('check-circle', 'Requests to Review', pendingCount, 'tenant applications', pendingCount ? 'amber' : 'green', 'FPH.dashboardUI.goTo', 'tenancies')}
        ${statCard('receipt', 'Unpaid Invoices', unpaidCount + overdueCount, `${overdueCount} overdue`, overdueCount ? 'red' : 'amber', 'FPH.dashboardUI.goTo', 'rent')}
        ${statCard('message-square', 'Unread Messages', unreadCount, `${messages.length} recent conversations`, unreadCount ? 'amber' : 'blue', 'FPH.dashboardUI.goTo', 'inquiries')}
      </div>
      ${pendingCount ? `<div class="alert alert-warning">${I('alert-triangle')}
        <div><div class="alert-title">Pending Tenancy Requests</div>
        You have ${pendingCount} request${pendingCount === 1 ? '' : 's'} awaiting your decision.</div>
        <button class="btn btn-primary btn-sm" data-action="FPH.dashboardUI.goTo" data-value="tenancies">Review requests</button>
      </div>` : ''}
      ${unpaidCount + overdueCount ? `<div class="alert ${overdueCount ? 'alert-danger' : 'alert-warning'}">${I('receipt')}
        <div><div class="alert-title">Rent invoices need attention</div>
        ${unpaidCount + overdueCount} invoice${unpaidCount + overdueCount === 1 ? '' : 's'} outstanding${overdueCount ? `, including ${overdueCount} overdue` : ''}.</div>
        <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="rent">Manage invoices</button>
      </div>` : ''}
      <div class="overview-landlord-grid">
        <div class="card">
          <div class="card-header"><h3>Tenancy Requests</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="tenancies">All tenancies</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${pendingTenancies.length
              ? `<table class="data-table"><thead><tr><th>Tenant / Property</th><th>Requested</th><th>Actions</th></tr></thead>
                <tbody>${pendingTenancies.slice(0,5).map(t => {
                  const id = esc(t._id);
                  const tenant = `${t.tenant?.firstName || ''} ${t.tenant?.lastName || ''}`.trim() || 'Tenant';
                  return `<tr>
                    <td><div style="font-weight:500;">${esc(tenant)}</div><div style="font-size:12px;color:var(--gray-500);">${esc(t.property?.name || 'Property')} · ${esc(t.property?.city || '')}</div></td>
                    <td style="color:var(--gray-500);font-size:12px;">${dt(t.createdAt)}</td>
                    <td><div class="table-actions">
                      <button class="btn btn-outline btn-sm" data-action="FPH.tenanciesUI.viewDetails" data-value="${id}">Details</button>
                      <button class="btn btn-secondary btn-sm" data-action="FPH.tenanciesUI.decide('${id}','approved')">Approve</button>
                      <button class="btn btn-danger btn-sm" data-action="FPH.tenanciesUI.decide('${id}','rejected')">Reject</button>
                    </div></td>
                  </tr>`;
                }).join('')}</tbody></table>`
              : emptyState('check-circle', 'No requests to review', 'New tenant applications for your properties will appear here.')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Recent Listings</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="listings">Manage listings</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${listings.length
              ? `<table class="data-table"><thead><tr><th>Property</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>${listings.slice(0,5).map(p => `<tr>
                  <td><div style="font-weight:500;">${esc(p.name || 'Property')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(p.city || '')} · ${ghs(p.price)} / month</div></td>
                  <td>${statusBadge(p.status)}</td>
                  <td><div class="table-actions">
                    <button class="btn btn-outline btn-sm" data-action="FPH.propertiesUI.viewDetails" data-value="${esc(p._id)}">Details</button>
                    <button class="btn btn-outline btn-sm" data-action="FPH.propertiesUI.openEditModal" data-value="${esc(p._id)}">Edit</button>
                  </div></td>
                </tr>`).join('')}</tbody></table>`
              : emptyState('building', 'No listings yet', 'Add a property to start building your portfolio.',
                  '<button class="btn btn-primary btn-sm" data-action="FPH.propertiesUI.openCreateModal">Add a listing</button>')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Recent Conversations</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="inquiries">Open Messages</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${messages.length
              ? `<table class="data-table"><thead><tr><th>Conversation</th><th>Last activity</th><th></th></tr></thead>
                <tbody>${messages.slice(0,5).map(q => {
                  const other = q.sender?._id === me || q.sender === me ? q.recipient : q.sender;
                  const name = `${other?.firstName || ''} ${other?.lastName || ''}`.trim() || 'Tenant';
                  return `<tr>
                    <td><div style="font-weight:500;">${esc(q.subject || 'Conversation')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(q.property?.name || 'Property')} · ${esc(name)}</div></td>
                    <td style="color:var(--gray-500);font-size:12px;">${ago(q.updatedAt || q.createdAt)}</td>
                    <td><button class="btn btn-outline btn-sm" data-action="FPH.chatUI.openThread" data-value="${esc(q._id)}">Open</button></td>
                  </tr>`;
                }).join('')}</tbody></table>`
              : emptyState('message-square', 'No conversations yet', 'Tenant messages about your listings will appear here.')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Recent Rent Invoices</h3>
            <button class="btn btn-outline btn-sm" data-action="FPH.dashboardUI.goTo" data-value="rent">Manage rent</button>
          </div>
          <div class="card-body" style="padding:0;">
            ${invoices.length
              ? `<table class="data-table"><thead><tr><th>Property / Tenant</th><th>Amount</th><th>Due</th><th>Status</th></tr></thead>
                <tbody>${invoices.slice(0,5).map(invoice => {
                  const tenant = `${invoice.tenant?.firstName || ''} ${invoice.tenant?.lastName || ''}`.trim() || 'Tenant';
                  return `<tr>
                    <td><div style="font-weight:500;">${esc(invoice.property?.name || 'Property')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(tenant)}</div></td>
                    <td>${ghs(invoice.amount)}</td>
                    <td style="font-size:12px;">${dt(invoice.dueDate)}</td>
                    <td>${statusBadge(invoice.status)}</td>
                  </tr>`;
                }).join('')}</tbody></table>`
              : emptyState('receipt', 'No invoices yet', 'Generate rent invoices for active tenancies.',
                  '<button class="btn btn-primary btn-sm" data-action="FPH.dashboardUI.goTo" data-value="rent">Open Rent &amp; Invoices</button>')}
          </div>
        </div>
      </div>`;
  }

  /* ── Listings panel ────────────────────────────────────── */
  function renderListings(data) {
    const listings = data?.data?.properties || [];
    return `
      ${panelHeader('My Listings','Manage your property listings',
        `<button class="btn btn-primary btn-sm" data-action="FPH.propertiesUI.openCreateModal">${I('plus')} New Listing</button>`)}
      ${listings.length === 0
        ? emptyState('building','No Listings Yet','You have not added any property listings.',
            `<button class="btn btn-primary" data-action="FPH.propertiesUI.openCreateModal">${I('plus')} Add Your First Listing</button>`)
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Property</th><th>City</th><th>Price</th><th>Status</th><th>Added</th><th>Actions</th></tr></thead>
            <tbody>${listings.map(p => `<tr>
              <td><button class="overview-row-link" data-action="FPH.propertiesUI.viewDetails" data-value="${esc(p._id)}">${esc(p.name||'')}</button><div style="font-size:12px;color:var(--gray-500);">${esc(cap(p.propertyType||''))}</div></td>
              <td>${esc(p.city||'')}</td>
              <td>${ghs(p.price)}</td>
              <td>${p.status==='approved' ? '<span class="badge badge-success">Live</span>' : statusBadge(p.status)}
                  ${p.status==='pending' ? '<div class="listing-note">Waiting for admin approval</div>' : ''}
                  ${p.status==='rejected' && p.rejectionReason ? `<div style="font-size:11px;color:var(--danger);margin-top:2px;">${esc(p.rejectionReason)}</div>` : ''}</td>
              <td style="color:var(--gray-500);font-size:13px;">${dt(p.createdAt)}</td>
              <td><div class="table-actions">
                <button class="btn btn-outline btn-sm" data-action="FPH.propertiesUI.openEditModal" data-value="${esc(p._id)}">Edit</button>
                <button class="btn btn-danger btn-sm" data-action="FPH.propertiesUI.confirmDelete" data-value="${esc(p._id)}" data-name="${esc(p.name||'')}">Delete</button>
              </div></td>
            </tr>`).join('')}</tbody>
          </table></div>`}`;
  }

  /* ── Tenancies panel ───────────────────────────────────── */
  function renderTenancies(data) {
    const items = data?.data?.tenancies || [];
    const role  = FPH.dashboard.getRole();
    return `
      ${panelHeader('Tenancies','Track all tenancy requests and active agreements')}
      ${items.length === 0
        ? emptyState('list','No Tenancies Found',role==='tenant'?'You have not requested any tenancies yet.':'No tenancy records for your properties.')
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Property</th><th>${role==='tenant'?'Landlord':'Tenant'}</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
            <tbody>${items.map(t => {
              const prop    = t.property?.name || 'Property';
              const partner = role==='tenant'
                ? (t.property?.landlord?.firstName||'') + ' ' + (t.property?.landlord?.lastName||'')
                : (t.tenant?.firstName||'') + ' ' + (t.tenant?.lastName||'');
              const id = esc(t._id);
              return `<tr>
                <td><div style="font-weight:500;">${esc(prop)}</div><div style="font-size:12px;color:var(--gray-500);">${esc(t.property?.city||'')}</div></td>
                <td>${esc(partner.trim()||'—')}</td>
                <td>${statusBadge(t.status)}</td>
                <td style="color:var(--gray-500);font-size:13px;">${dt(t.createdAt)}</td>
                <td><div class="table-actions">
                  <button class="btn btn-outline btn-sm" data-action="FPH.tenanciesUI.viewDetails" data-value="${id}">Details</button>
                  ${t.status==='pending'&&role!=='tenant'
                    ? actionBtn('Approve',`FPH.tenanciesUI.decide('${id}','approved')`,'secondary')+
                      actionBtn('Reject', `FPH.tenanciesUI.decide('${id}','rejected')`,'danger')
                    : ''}
                  ${t.status==='active'
                    ? actionBtn('End',`FPH.tenanciesUI.endTenancy('${id}')`)
                    : ''}
                </div></td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`}`;
  }

  /* ── Rent & Invoices panel ─────────────────────────────── */
  function renderRent(data) {
    const invoices = data?.data?.invoices || [];
    const role     = FPH.dashboard.getRole();
    const overdue  = invoices.filter(i => i.status === 'overdue');
    const totalOut = invoices.filter(i => ['unpaid','overdue'].includes(i.status)).reduce((s,i)=>s+(i.amount||0),0);

    return `
      ${panelHeader('Rent & Invoices','Manage invoices and payment records',
        role==='landlord'||role==='admin'
          ? `<button class="btn btn-primary btn-sm" data-action="FPH.rentUI.openGenerateModal">${I('plus')} Generate Invoice</button>`
          : '')}
      ${overdue.length ? `<div class="alert alert-danger">${I('alert-triangle')}<div>
        <div class="alert-title">${overdue.length} Overdue Invoice${overdue.length>1?'s':''}</div>
        Total outstanding: ${ghs(totalOut)}. Please settle immediately to avoid penalties.
      </div></div>` : ''}
      ${invoices.length === 0
        ? emptyState('receipt','No Invoices Yet','No invoices have been generated yet.')
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Description</th>${role==='landlord'?'<th>Property / Tenant</th>':role==='tenant'?'<th>Property</th>':''}<th>Amount</th><th>Due Date</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${invoices.map(inv => {
              const id = esc(inv._id);
              return `<tr>
                <td><div style="font-weight:500;">${esc(inv.description||'Rent Invoice')}</div></td>
                ${role==='landlord'?`<td><div style="font-weight:500;">${esc(inv.property?.name||'Property')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(`${inv.tenant?.firstName||''} ${inv.tenant?.lastName||''}`.trim()||'Tenant')}</div></td>`:''}
                ${role==='tenant'?`<td><div style="font-weight:500;">${esc(inv.property?.name||'Property')}</div><div style="font-size:12px;color:var(--gray-500);">${esc(inv.property?.city||'')}</div></td>`:''}
                <td style="font-weight:600;">${ghs(inv.amount)}</td>
                <td style="color:${inv.status==='overdue'?'var(--danger)':'var(--gray-700)'};">${dt(inv.dueDate)}</td>
                <td>${statusBadge(inv.status)}</td>
                <td><div class="table-actions">
                  ${role==='tenant'&&inv.status!=='paid'&&inv.status!=='voided'
                    ? actionBtn('Pay with Paystack',`FPH.rentUI.startPaystack('${id}')`, 'primary')
                    : ''}
                  ${inv.status!=='paid'&&inv.status!=='voided'
                    ? actionBtn('Record Payment',`FPH.rentUI.openPayModal('${id}')`, 'secondary')
                    : ''}
                  <a class="btn btn-outline btn-sm" href="${FPH.rent.pdfUrl(id)}" target="_blank">${I('download')} PDF</a>
                  ${(role==='landlord'||role==='admin')&&inv.status!=='paid'
                    ? actionBtn('Void',`FPH.rentUI.voidInvoice('${id}')`)
                    : ''}
                </div></td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`}`;
  }

  return { renderOverview, renderListings, renderTenancies, renderRent, statCard, emptyState, statusBadge, panelHeader };
})();