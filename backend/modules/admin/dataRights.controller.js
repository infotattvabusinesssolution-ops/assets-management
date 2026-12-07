import prisma from '../../config/prisma.js';
import { isSqlServerConnected } from '../../config/db.js';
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
      taxonomyScopes: [],
      companyIds: [],
      departmentIds: [],
      sectionIds: [],
      assetGroupIds: [],
      assetSubGroupIds: [],
      categoryIds: [],
      subCategoryIds: [],
      assetIds: [],
      assetRestricted: false,
      siteIds: [],
      siteRestricted: false,
      locationLevelIds: [],
      masterScopes: null,
      moduleScopes: null
    };

    let effectiveRights = rights;
    let effectiveSource = rights ? targetType : 'default';

    if (!rights && targetType === 'user') {
      try {
        let targetUser = null;
        if (isSqlServerConnected) {
          targetUser = await prisma.user.findFirst({
            where: { OR: [{ id: targetId }, { username: targetId }] },
            include: { role: true }
          });
        }
        if (targetUser) {
          const roleId = targetUser.roleId || targetUser.role?.id;
          const roleCode = targetUser.role?.code;
          const roleRights =
            (roleId ? await getDataRightsForTarget('role', roleId) : null) ||
            (roleCode ? await getDataRightsForTarget('role', roleCode) : null);
          if (roleRights) {
            effectiveRights = roleRights;
            effectiveSource = 'role';
          }
        }
      } catch (_) {}
    }

    res.json({
      success: true,
      targetType,
      targetId,
      dataRights: rights || fallback,
      effectiveDataRights: effectiveRights || fallback,
      effectiveSource,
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
      taxonomyScopes = [],
      companyIds = [],
      departmentIds = [],
      sectionIds = [],
      assetGroupIds = [],
      assetSubGroupIds = [],
      categoryIds = [],
      subCategoryIds = [],
      assetIds = [],
      assetRestricted = false,
      siteIds = [],
      siteRestricted = false,
      locationLevelIds = [],
      masterScopes = null,
      moduleScopes = null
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
      taxonomyScopes: Array.isArray(taxonomyScopes) ? taxonomyScopes : [],
      companyIds: safeCompanyIds,
      departmentIds: Array.isArray(departmentIds) ? departmentIds : [],
      sectionIds: Array.isArray(sectionIds) ? sectionIds : [],
      assetGroupIds: Array.isArray(assetGroupIds) ? assetGroupIds : [],
      assetSubGroupIds: Array.isArray(assetSubGroupIds) ? assetSubGroupIds : [],
      categoryIds: Array.isArray(categoryIds) ? categoryIds : [],
      subCategoryIds: Array.isArray(subCategoryIds) ? subCategoryIds : [],
      assetIds: Array.isArray(assetIds) ? assetIds : [],
      assetRestricted: Boolean(assetRestricted),
      siteIds: Array.isArray(siteIds) ? siteIds : [],
      siteRestricted: Boolean(siteRestricted),
      locationLevelIds: Array.isArray(locationLevelIds) ? locationLevelIds : [],
      masterScopes: (masterScopes && typeof masterScopes === 'object' && !Array.isArray(masterScopes)) ? masterScopes : null,
      moduleScopes: (moduleScopes && typeof moduleScopes === 'object' && !Array.isArray(moduleScopes)) ? moduleScopes : null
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
