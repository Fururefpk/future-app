'use strict';
window.FPH = window.FPH || {};

window.FPH.dashboard = (() => {
  let _currentTab = 'overview';
  let _role = 'tenant';

  const TABS = {
    tenant:   ['overview','tenancies','rent','maintenance','inquiries','settings'],
    landlord: ['overview','listings','tenancies','rent','maintenance','inquiries','settings'],
    admin:    ['overview','approvals','properties','users','verifications','tenancies','rent','inquiries','audit','settings'],
  };

  const TAB_LABELS = {
    overview:'Overview', listings:'My Listings', tenancies:'Tenancies',
    rent:'Rent & Invoices', maintenance:'Maintenance', inquiries:'Messages',
    settings:'Settings', properties:'Listings & approvals', users:'Users',
    approvals:'Approvals Center', verifications:'Identity verification', audit:'Audit Log',
  };

  const TAB_ICONS = {
    overview:'dashboard', approvals:'check-circle', listings:'building', tenancies:'list',
    rent:'receipt', maintenance:'tool', inquiries:'message-square',
    settings:'settings', properties:'building', users:'users',
    verifications:'shield', audit:'clipboard',
  };

  async function init() {
    const user = FPH.auth.getUser();
    if (!user) return;
    _role = FPH.auth.getRole();
    _currentTab = FPH.settings.getDashTab();
    const tabs = TABS[_role] || TABS.tenant;
    if (!tabs.includes(_currentTab)) _currentTab = 'overview';
  }

  function goTo(tab) {
    _currentTab = tab;
    FPH.settings.setDashTab(tab);
    window.dispatchEvent(new CustomEvent('fph:tab-change', {detail:{tab}}));
  }

  function getCurrentTab() { return _currentTab; }
  function getTabs()       { return TABS[_role] || TABS.tenant; }
  function getRole()       { return _role; }
  function getTabLabel(t)  { return TAB_LABELS[t] || t; }
  function getTabIcon(t)   { return TAB_ICONS[t] || '•'; }

  // Load data for a specific tab (with cache)
  async function loadTabData(tab) {
    const { Cache } = FPH.storage;
    const cacheKey = `dash:${tab}`;
    const hit = Cache.get(cacheKey);
    if (hit) return hit;

    let data = null;
    try {
      switch(tab) {
        case 'overview':
          if (_role==='admin') {
            data = await FPH.admin.getDashboard();
          } else if (_role === 'landlord') {
            const results = await Promise.allSettled([
              FPH.tenancies.getMine({limit:5}),
              FPH.tenancies.getMine({status:'active',limit:1}),
              FPH.tenancies.getMine({status:'pending',limit:5}),
              FPH.rent.getAll({limit:5}),
              FPH.rent.getAll({status:'unpaid',limit:1}),
              FPH.rent.getAll({status:'overdue',limit:1}),
              FPH.properties.getMyListings(),
              FPH.chat.getAll({limit:5}),
            ]);
            data = {
              tenancies: results[0].status==='fulfilled' ? results[0].value : null,
              activeTenancies: results[1].status==='fulfilled' ? results[1].value : null,
              pendingTenancies: results[2].status==='fulfilled' ? results[2].value : null,
              invoices: results[3].status==='fulfilled' ? results[3].value : null,
              unpaidInvoices: results[4].status==='fulfilled' ? results[4].value : null,
              overdueInvoices: results[5].status==='fulfilled' ? results[5].value : null,
              listings: results[6].status==='fulfilled' ? results[6].value : null,
              messages: results[7].status==='fulfilled' ? results[7].value : null,
            };
          } else {
            const results = await Promise.allSettled([
              FPH.tenancies.getMine({limit:5}),
              FPH.tenancies.getMine({status:'active',limit:1}),
              FPH.tenancies.getMine({status:'pending',limit:5}),
              FPH.rent.myInvoices({limit:5}),
              FPH.rent.myInvoices({status:'unpaid',limit:5}),
              FPH.rent.myInvoices({status:'overdue',limit:5}),
              FPH.maintenance.myRequests({limit:5}),
              FPH.maintenance.getStats(),
              FPH.chat.getAll({limit:5}),
            ]);
            data = {
              tenancies: results[0].status==='fulfilled' ? results[0].value : null,
              activeTenancies: results[1].status==='fulfilled' ? results[1].value : null,
              pendingTenancies: results[2].status==='fulfilled' ? results[2].value : null,
              invoices: results[3].status==='fulfilled' ? results[3].value : null,
              unpaidInvoices: results[4].status==='fulfilled' ? results[4].value : null,
              overdueInvoices: results[5].status==='fulfilled' ? results[5].value : null,
              maintenance: results[6].status==='fulfilled' ? results[6].value : null,
              maintenanceStats: results[7].status==='fulfilled' ? results[7].value : null,
              messages: results[8].status==='fulfilled' ? results[8].value : null,
            };
          }
          break;
        case 'listings':    data = await FPH.properties.getMyListings(); break;
        case 'tenancies':
          data = _role === 'admin'
            ? await FPH.tenancies.getAll({ limit: 50 })
            : await FPH.tenancies.getMine();
          break;
        case 'rent':        data = _role === 'landlord' ? await FPH.rent.getAll() : await FPH.rent.myInvoices(); break;
        case 'inquiries':   data = await FPH.chat.getAll(); break;
        case 'users':       data = await FPH.admin.getUsers(); break;
        case 'properties': {
          const sRes = await FPH.admin.getSettings().catch(() => null);
          const requireApproval = !!sRes?.data?.settings?.requireListingApproval;
          // First visit: show the waiting list if approval is on, otherwise everything
          const filter = FPH.adminUI.getPropFilter() ?? (requireApproval ? 'pending' : 'all');
          const params = { limit: 50 };
          if (filter !== 'all') params.status = filter;
          const list = await FPH.admin.getAllProperties(params);
          data = { ...list, data: { ...list.data, filter, settings: { requireListingApproval: requireApproval } } };
          break;
        }
        case 'approvals': {
          const [list, verifications, settings] = await Promise.all([
            FPH.admin.getAllProperties({ status: 'pending', limit: 50 }),
            FPH.admin.getPendingVerifications(),
            FPH.admin.getSettings(),
          ]);
          data = {
            listings: {
              ...list,
              data: {
                ...(list.data || {}),
                filter: 'pending',
                settings: {
                  requireListingApproval: !!settings?.data?.settings?.requireListingApproval,
                },
              },
            },
            verifications,
          };
          break;
        }
        case 'verifications': data = await FPH.admin.getPendingVerifications(); break;
        case 'audit':       data = await FPH.admin.getAuditLog(); break;
        case 'maintenance': data = await FPH.maintenance.myRequests(); break;
        case 'settings':    data = await FPH.settings.getProfile(); break;
      }
    } catch(e) {
      // In demo mode or when server is unreachable, show empty state rather than error
      const isNetworkErr = e.offline || e.status === 0 || FPH.storage.Session.isDemo;
      data = isNetworkErr ? _emptyDataForTab(tab) : {error: e.message};
    }
    if (data && !data.error) Cache.set(cacheKey, data);
    return data;
  }

  function invalidate(tab) { FPH.storage.Cache.del(`dash:${tab}`); }
  function invalidateAll() { getTabs().forEach(t => invalidate(t)); }

  function _emptyDataForTab(tab) {
    const empty = {data:{properties:[],tenancies:[],invoices:[],requests:[],inquiries:[],tickets:[],users:[],logs:[],total:0}};
    return empty;
  }

    return { init, goTo, getCurrentTab, getTabs, getRole, getTabLabel, getTabIcon, loadTabData, invalidate, invalidateAll };
})();