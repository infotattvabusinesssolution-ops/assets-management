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

function parseRolePermissions(user) {
  let perms = user?.role?.permissions;
  if (typeof perms === 'string') {
    try { perms = JSON.parse(perms); } catch (_) { perms = null; }
  }
  return perms;
}

export function isAllowedByDataRightsModule(user, itemId, subPath = null) {
  const dr = user?.dataRights;
  if (!dr || dr.allAccess) return true;
  if (itemId === 'master-data' && subPath) {
    const tabMatch = subPath.match(/tab=([^&]+)/);
    if (tabMatch && !isMasterTabAllowedByDataRights(user, tabMatch[1])) {
      return false;
    }
  }
  if (!dr.moduleScopes || typeof dr.moduleScopes !== 'object') return true;
  const allowedScreens = dr.moduleScopes[itemId];
  if (!Array.isArray(allowedScreens)) return false;
  if (!subPath) return allowedScreens.length > 0;
  return allowedScreens.includes(subPath) || allowedScreens.includes('*');
}

export function hasUserMasterPermission(user, masterKey, action = 'View') {
  if (!user?.role) return false;
  const roleCode = user.role.code || 'SYS_ADMIN';
  if (roleCode === 'SYS_ADMIN') return true;

  const perms = parseRolePermissions(user);
  if (!perms) return false;
  if (Array.isArray(perms) && perms.includes('*')) return true;

  const baseKey = normalizeMasterTabKey(masterKey);
  const hyphenKey = baseKey.replace(/_/g, '-');
  const underscoreKey = baseKey.replace(/-/g, '_');

  const checkActionMatch = (granted, required) => {
    if (typeof granted !== 'string') return false;
    if (granted === '*') return true;
    const gLower = granted.toLowerCase();
    const rLower = (required || '').toLowerCase();
    if (gLower === rLower) return true;
    if ((rLower === 'activate' || rLower === 'deactivate' || rLower === 'status' || rLower === 'activate/deactivate') &&
        (gLower.includes('activate') || gLower.includes('deactivate'))) {
      return true;
    }
    if (rLower === 'duplicate' && gLower.includes('duplicate')) return true;
    return false;
  };

  if (typeof perms === 'object' && !Array.isArray(perms)) {
    const granular = perms[`master_data_${hyphenKey}`] ||
      perms[`master_data_${underscoreKey}`] ||
      perms[`master_${hyphenKey}`] ||
      perms[`master_${underscoreKey}`] ||
      perms[`master-data:${hyphenKey}`] ||
      perms[`master-data:${underscoreKey}`];

    if (Array.isArray(granular)) {
      if (!action) return granular.length > 0;
      return granular.some(a => checkActionMatch(a, action));
    }

    const parentActions = perms['master-data'] || perms.master_data;
    if (Array.isArray(parentActions)) {
      if (!action) return parentActions.length > 0;
      return parentActions.some(a => checkActionMatch(a, action));
    }
  }

  if (roleCode === 'ASSET_ADMIN' || roleCode === 'ADMIN') return true;
  return false;
}

export function getVisibleNavItems(user, navStructure = [], hasMasterPermFn = null) {
  const userRoleCode = user?.role?.code || 'SYS_ADMIN';
  const perms = parseRolePermissions(user);
  const checkMasterView = hasMasterPermFn || ((key, act) => hasUserMasterPermission(user, key, act));

  return (navStructure || []).filter(item => {
    if (!isAllowedByDataRightsModule(user, item.id)) return false;
    if (userRoleCode === 'SYS_ADMIN') return true;

    if (item.id === 'dashboard') {
      if (perms && typeof perms === 'object' && !Array.isArray(perms) && Array.isArray(perms.dashboard)) {
        return perms.dashboard.length > 0;
      }
      return true;
    }

    if (item.id === 'master-data') {
      if (perms && typeof perms === 'object' && !Array.isArray(perms)) {
        const modActions = perms['master-data'] || perms.master_data;
        if (Array.isArray(modActions) && modActions.length > 0) return true;
        return Object.keys(perms).some(k => k.startsWith('master_data_') && Array.isArray(perms[k]) && perms[k].length > 0);
      }
      if (userRoleCode === 'ASSET_ADMIN') return true;
      return false;
    }

    if (perms && typeof perms === 'object' && !Array.isArray(perms)) {
      const modActions = perms[item.id] || (item.id === 'stocktakes' ? perms.audit : null);
      if (Array.isArray(modActions) && modActions.length > 0) return true;
      if (typeof modActions === 'boolean' && modActions) return true;
      return false;
    }

    if (userRoleCode === 'ASSET_ADMIN') return true;
    if (item.roles?.includes('*')) return true;
    return Boolean(item.roles?.includes(userRoleCode));
  }).map(item => {
    if (!item.subItems) return item;

    const filteredSubs = item.subItems.filter(sub => {
      if (!isAllowedByDataRightsModule(user, item.id, sub.path)) return false;

      const subLower = sub.name.toLowerCase();
      if (subLower.includes('roles & permissions') || subLower.includes('user management') || subLower.includes('data rights')) {
        return userRoleCode === 'SYS_ADMIN';
      }

      if (userRoleCode === 'SYS_ADMIN') return true;

      const hasConfiguredPerms = Boolean(perms && typeof perms === 'object' && !Array.isArray(perms) && Object.keys(perms).length > 0);
      if (!hasConfiguredPerms && user?.dataRights && !user.dataRights.allAccess && Array.isArray(user.dataRights.moduleScopes?.[item.id])) {
        return true;
      }

      if (item.id === 'master-data') {
        const tabMatch = sub.path.match(/tab=([^&]+)/);
        const tab = tabMatch ? tabMatch[1] : '';
        const entityKey = tab.startsWith('location-level-') ? 'location-levels' : normalizeMasterTabKey(tab);
        return checkMasterView(entityKey, 'View');
      }

      if (hasConfiguredPerms) {
        const modActions = perms[item.id] || (item.id === 'stocktakes' ? perms.audit : []);
        if (Array.isArray(modActions)) {
          if (subLower.includes('new') || subLower.includes('create') || subLower.includes('add')) {
            return modActions.some(a => ['create', 'receive', 'create audit'].includes(a.toLowerCase()));
          }
          if (subLower.includes('edit') || subLower.includes('update')) {
            return modActions.some(a => ['edit'].includes(a.toLowerCase()));
          }
          if (subLower.includes('approval') || subLower.includes('approve')) {
            return modActions.some(a => ['approve', 'approve disposal'].includes(a.toLowerCase()));
          }
          if (subLower.includes('bulk upload') || subLower.includes('import')) {
            return modActions.some(a => ['import', 'create'].includes(a.toLowerCase()));
          }
          return modActions.length > 0;
        }
      }

      if (userRoleCode === 'ASSET_ADMIN') return true;
      if (!sub.roles || sub.roles.includes('*')) return true;
      return sub.roles.includes(userRoleCode);
    });

    return { ...item, subItems: filteredSubs };
  }).filter(item => !item.subItems || item.subItems.length > 0);
}

export function getDefaultLandingRoute(user, navStructure = [], preferredPath = null) {
  const visible = getVisibleNavItems(user, navStructure);
  if (visible.length === 0) return '/';

  const allowedPaths = new Set();
  visible.forEach(item => {
    if (item.subItems && item.subItems.length > 0) {
      item.subItems.forEach(sub => allowedPaths.add(sub.path));
    } else if (item.path) {
      allowedPaths.add(item.path);
    }
  });

  if (preferredPath && allowedPaths.has(preferredPath)) {
    return preferredPath;
  }

  const dashItem = visible.find(item => item.id === 'dashboard');
  if (dashItem) {
    return dashItem.path || '/';
  }

  const first = visible[0];
  return first.subItems?.[0]?.path || first.path || '/';
}
