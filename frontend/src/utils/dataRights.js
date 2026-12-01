/**
 * Frontend Data Rights enforcement helpers.
 * Evaluates saved user.dataRights (masterScopes, moduleScopes, siteRestricted, etc.)
 * consistently across Sidebar, MainLayout route guard, MasterDataSetup, and local catalogs.
 */

const normalizeMasterTabKey = (tabId = '') => {
  if (tabId === 'classes') return 'sub-groups';
  if (tabId === 'asset-conditions') return 'conditions';
  return tabId;
};

export function isMasterTabAllowedByDataRights(user, tabId) {
  const dr = user?.dataRights;
  if (!dr || dr.allAccess) return true;

  const normTab = normalizeMasterTabKey(tabId);

  if (dr.moduleScopes && typeof dr.moduleScopes === 'object') {
    const allowedMasterPaths = dr.moduleScopes['master-data'];
    if (!Array.isArray(allowedMasterPaths) || allowedMasterPaths.length === 0) {
      return false;
    }
    const matchesTab = allowedMasterPaths.some(p => {
      if (p === '*') return true;
      const m = String(p).match(/tab=([^&]+)/);
      if (!m) return false;
      return normalizeMasterTabKey(m[1]) === normTab;
    });
    if (!matchesTab && normTab !== 'code-prefixes') {
      return false;
    }
  }

  if (dr.masterScopes && Array.isArray(dr.masterScopes[normTab]) && dr.masterScopes[normTab].length === 0) {
    return false;
  }

  if (normTab === 'locations' && dr.siteRestricted && (!Array.isArray(dr.siteIds) || dr.siteIds.length === 0)) {
    return false;
  }

  return true;
}

export function resolveModuleIdForPath(pathname = '') {
  const p = String(pathname || '/').toLowerCase();
  if (p === '/' || p === '') return 'dashboard';
  if (p.startsWith('/admin/master-data') || p.startsWith('/master-data') || p.startsWith('/asset-groups') || p.startsWith('/admin/asset-groups') || p.startsWith('/classes') || p.startsWith('/admin/classes')) {
    return 'master-data';
  }
  if (p.startsWith('/admin') || p === '/workflows' || p === '/integrations' || p === '/notifications' || p === '/backup-scheduler' || p === '/data-rights' || p === '/users') {
    return 'administration';
  }
  if (p.startsWith('/assets/disposal')) return 'disposal';
  if (p.startsWith('/disposal')) return 'disposal';
  if (p.startsWith('/assets') || p === '/my-assets' || p === '/bulk-upload' || p === '/hierarchy' || p === '/approvals') return 'assets';
  if (p.startsWith('/receiving') || p === '/receive-without-po' || p === '/tagging') return 'receiving';
  if (p.startsWith('/movements') || p === '/movement-history' || p === '/movement-approvals') return 'movements';
  if (p.startsWith('/stocktakes') || p.startsWith('/audit') || p === '/verification' || p === '/reports/audit') return 'stocktakes';
  if (p.startsWith('/maintenance') || p === '/preventive-maintenance' || p === '/service-providers' || p === '/spare-parts' || p.startsWith('/inventory')) return 'maintenance';
  if (p.startsWith('/discovery')) return 'discovery';
  if (p.startsWith('/asset-tracking') || p.startsWith('/location-') || p === '/geofencing' || p === '/proximity-search' || p.startsWith('/rtls') || p.startsWith('/tracking')) return 'tracking';
  if (p.startsWith('/reports')) return 'reports';
  if (p.startsWith('/ai-insights') || p.startsWith('/ai-assistant')) return 'ai-assistant';
  return null;
}

export function isRouteAllowedByDataRights(user, pathname = '/', search = '', navStructure = []) {
  const dr = user?.dataRights;
  if (!dr || dr.allAccess || !dr.moduleScopes || typeof dr.moduleScopes !== 'object') {
    return true;
  }

  const modId = resolveModuleIdForPath(pathname);
  if (!modId || modId === 'dashboard') return true;

  if (modId === 'master-data') {
    const allowedMaster = dr.moduleScopes['master-data'];
    if (!Array.isArray(allowedMaster) || allowedMaster.length === 0) return false;
    const params = new URLSearchParams(search || '');
    const tab = params.get('tab');
    if (tab) {
      return isMasterTabAllowedByDataRights(user, tab);
    }
    return true;
  }

  const allowedScreens = dr.moduleScopes[modId];
  if (!Array.isArray(allowedScreens) || allowedScreens.length === 0) {
    return false;
  }

  const modDef = (navStructure || []).find(m => m.id === modId);
  if (modDef?.subItems?.length) {
    const fullUrl = `${pathname}${search || ''}`;
    const matchedSub = modDef.subItems.find(sub => sub.path === fullUrl || sub.path === pathname);
    if (matchedSub) {
      return allowedScreens.includes(matchedSub.path) || allowedScreens.includes('*');
    }
  }

  return true;
}

export function filterLocalItemsByDataRights(user, scopeKey, items, idGetter = null) {
  const dr = user?.dataRights;
  if (!dr || dr.allAccess || !dr.masterScopes || !Array.isArray(dr.masterScopes[scopeKey])) {
    return items;
  }
  const allowedSet = new Set(dr.masterScopes[scopeKey]);
  return (items || []).filter(item => {
    const key = idGetter ? idGetter(item) : (item?.id || item?.code);
    return allowedSet.has(key);
  });
}
