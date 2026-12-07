/**
 * Frontend Data Rights & Role Permission helpers.
 * Module & screen navigation is controlled by Roles & Permissions;
 * record-level Data Rights are enforced on Company -> Department -> Section.
 */

const normalizeMasterTabKey = (tabId = '') => {
  if (tabId === 'classes') return 'sub-groups';
  if (tabId === 'asset-conditions') return 'conditions';
  return tabId;
};

export function isMasterTabAllowedByDataRights() {
  return true;
}

export function isRouteAllowedByDataRights() {
  return true;
}

export function filterLocalItemsByDataRights(_user, _scopeKey, items) {
  return items;
}

function parseRolePermissions(user) {
  let perms = user?.role?.permissions;
  if (typeof perms === 'string') {
    try { perms = JSON.parse(perms); } catch (_) { perms = null; }
  }
  return perms;
}

export function isAllowedByDataRightsModule() {
  return true;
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
