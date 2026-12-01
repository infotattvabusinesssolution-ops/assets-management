import {
  getHierarchyData,
  getDataRightsForTarget,
  saveDataRightsForTarget,
  getEffectiveDataRightsForUser,
  buildDataScopeWhereClause
} from './dataRights.service.js';

export async function getDataRightsHierarchy(req, res) {
  try {
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId || req.user?.company?.id || null;
    // SYS_ADMIN is a single-company admin, NOT a cross-company platform super admin.
    const isPlatformSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';

    const data = await getHierarchyData({
      tenantCompanyId,
      isPlatformSuperAdmin,
      fallbackCompany: req.user?.company || null
    });

    res.json({
      success: true,
      ...data
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getDataRights(req, res) {
  try {
    const targetType = req.query.targetType || (req.query.userId ? 'user' : (req.query.roleId ? 'role' : 'user'));
    const targetId = req.query.targetId || req.query.userId || req.query.roleId || req.user?.id || req.user?.username;

    if (!targetId) {
      return res.status(400).json({ success: false, message: 'Target ID is required' });
    }

    const rights = await getDataRightsForTarget(targetType, targetId);

    const fallback = {
      allAccess: true,
      scopes: [],
      companyIds: [],
      departmentIds: [],
      sectionIds: [],
      assetGroupIds: []
    };

    res.json({
      success: true,
      targetType,
      targetId,
      dataRights: rights || fallback,
      isConfigured: Boolean(rights)
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function saveDataRights(req, res) {
  try {
    const {
      targetType = 'user',
      targetId,
      allAccess = false,
      scopes = [],
      companyIds = [],
      departmentIds = [],
      sectionIds = [],
      assetGroupIds = []
    } = req.body;

    if (!targetId) {
      return res.status(400).json({ success: false, message: 'Target ID (user or role) is required' });
    }

    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId || req.user?.company?.id || null;
    const isPlatformSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';

    // Lock non-platform admins to their own company
    let safeScopes = Array.isArray(scopes) ? scopes : [];
    let safeCompanyIds = Array.isArray(companyIds) ? companyIds : [];

    if (!isPlatformSuperAdmin && tenantCompanyId) {
      safeScopes = safeScopes.filter(s => !s.companyId || s.companyId === tenantCompanyId);
      safeCompanyIds = safeCompanyIds.filter(cid => cid === tenantCompanyId);
    }

    const saved = await saveDataRightsForTarget(targetType, targetId, {
      allAccess: Boolean(allAccess),
      scopes: safeScopes,
      companyIds: safeCompanyIds,
      departmentIds: Array.isArray(departmentIds) ? departmentIds : [],
      sectionIds: Array.isArray(sectionIds) ? sectionIds : [],
      assetGroupIds: Array.isArray(assetGroupIds) ? assetGroupIds : []
    });

    res.json({
      success: true,
      message: `Data rights for ${targetType} saved successfully`,
      dataRights: saved
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getMyDataRights(req, res) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const rights = await getEffectiveDataRightsForUser(user);
    const filter = buildDataScopeWhereClause(rights, req.tenantCompanyId);

    res.json({
      success: true,
      user: {
        id: user.id || user.username,
        username: user.username,
        role: user.role?.code || user.role
      },
      dataRights: rights,
      dataScopeFilter: filter
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
