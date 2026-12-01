import fs from 'fs';
import path from 'path';
import prisma from '../../config/prisma.js';
import { isSqlServerConnected } from '../../config/db.js';

// Local backup file for resilient offline mode persistence
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_RIGHTS_FILE = path.join(DATA_DIR, 'data_rights_store.json');

if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (_) {}
}

let inMemoryDataRights = {
  users: {},
  roles: {}
};

function loadFromFile() {
  try {
    if (fs.existsSync(DATA_RIGHTS_FILE)) {
      const content = fs.readFileSync(DATA_RIGHTS_FILE, 'utf-8');
      inMemoryDataRights = JSON.parse(content);
    }
  } catch (e) {
    console.warn('[DataRights] Failed reading data_rights_store.json:', e.message);
  }
}
loadFromFile();

function saveToFile() {
  try {
    fs.writeFileSync(DATA_RIGHTS_FILE, JSON.stringify(inMemoryDataRights, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[DataRights] Failed writing data_rights_store.json:', e.message);
  }
}

/**
 * Normalizes rights payload to standard shape
 */
function normalizeRights(raw) {
  if (!raw) return null;
  const scopes = Array.isArray(raw.scopes)
    ? raw.scopes
        .filter(s => s && (s.companyId || s.departmentId || s.sectionId))
        .map(s => ({
          companyId: s.companyId || null,
          departmentId: s.departmentId || null,
          sectionId: s.sectionId || null
        }))
    : [];

  return {
    allAccess: Boolean(raw.allAccess),
    scopes,
    companyIds: Array.isArray(raw.companyIds) ? raw.companyIds : [],
    departmentIds: Array.isArray(raw.departmentIds) ? raw.departmentIds : [],
    sectionIds: Array.isArray(raw.sectionIds) ? raw.sectionIds : [],
    assetGroupIds: Array.isArray(raw.assetGroupIds) ? raw.assetGroupIds : [],
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

/**
 * Fetch hierarchical structure: Companies -> Departments -> Sections
 * Plus Asset Groups.
 * Strictly scoped to the logged-in tenant's company unless platform Super Admin.
 */
export async function getHierarchyData({ tenantCompanyId = null, isPlatformSuperAdmin = false, fallbackCompany = null } = {}) {
  let companies = [];
  let assetGroups = [];

  if (isSqlServerConnected) {
    try {
      const companyWhere = (!isPlatformSuperAdmin && tenantCompanyId)
        ? { id: tenantCompanyId }
        : { active: true };

      const dbCompanies = await prisma.company.findMany({
        where: companyWhere,
        include: {
          departments: {
            where: { active: true },
            include: {
              sections: {
                where: { active: true },
                orderBy: { name: 'asc' }
              }
            },
            orderBy: { name: 'asc' }
          }
        },
        orderBy: { name: 'asc' }
      });

      const assetGroupWhere = (!isPlatformSuperAdmin && tenantCompanyId)
        ? { active: true, companyId: tenantCompanyId }
        : { active: true };

      const dbAssetGroups = await prisma.assetGroup.findMany({
        where: assetGroupWhere,
        include: {
          assetSubGroups: {
            where: { active: true },
            orderBy: { name: 'asc' }
          }
        },
        orderBy: { name: 'asc' }
      }).catch(() => []);

      companies = dbCompanies.map(c => ({
        id: c.id,
        code: c.code,
        name: c.name,
        currency: c.currency || 'USD',
        departments: (c.departments || []).map(d => ({
          id: d.id,
          code: d.code,
          name: d.name,
          companyId: c.id,
          sections: (d.sections || []).map(s => ({
            id: s.id,
            code: s.code,
            name: s.name,
            departmentId: d.id,
            companyId: c.id
          }))
        }))
      }));

      assetGroups = dbAssetGroups.map(g => ({
        id: g.id,
        code: g.code,
        name: g.name,
        companyId: g.companyId || null,
        subGroups: (g.assetSubGroups || []).map(sg => ({
          id: sg.id,
          code: sg.code,
          name: sg.name,
          groupId: g.id
        }))
      }));

      return { companies, assetGroups };
    } catch (err) {
      console.warn('[DataRights] DB hierarchy fetch failed, falling back to memory:', err.message);
    }
  }

  // Fallback data when DB is offline
  const compId = tenantCompanyId || fallbackCompany?.id || 'cmp-001';
  const compCode = fallbackCompany?.code || 'CMP-GLOBAL';
  const compName = fallbackCompany?.name || 'Infotatwaa Enterprise Corp';

  companies = [
    {
      id: compId,
      code: compCode,
      name: compName,
      currency: fallbackCompany?.currency || 'USD',
      departments: [
        {
          id: 'dept-001',
          code: 'IT-01',
          name: 'Corporate IT',
          companyId: compId,
          sections: [
            { id: 'sec-001', code: 'IT-INFRA', name: 'Infrastructure & Cloud', departmentId: 'dept-001', companyId: compId },
            { id: 'sec-002', code: 'IT-APP', name: 'Enterprise Applications', departmentId: 'dept-001', companyId: compId },
            { id: 'sec-003', code: 'IT-SEC', name: 'Cybersecurity & Governance', departmentId: 'dept-001', companyId: compId }
          ]
        },
        {
          id: 'dept-002',
          code: 'OPS-01',
          name: 'Asset Operations',
          companyId: compId,
          sections: [
            { id: 'sec-004', code: 'OPS-LOG', name: 'Warehouse Logistics', departmentId: 'dept-002', companyId: compId },
            { id: 'sec-005', code: 'OPS-TAG', name: 'Asset Tagging & Receiving', departmentId: 'dept-002', companyId: compId }
          ]
        },
        {
          id: 'dept-003',
          code: 'FIN-01',
          name: 'Finance & Accounting',
          companyId: compId,
          sections: [
            { id: 'sec-006', code: 'FIN-AP', name: 'Accounts Payable', departmentId: 'dept-003', companyId: compId },
            { id: 'sec-007', code: 'FIN-FA', name: 'Fixed Assets Management', departmentId: 'dept-003', companyId: compId },
            { id: 'sec-008', code: 'FIN-AUD', name: 'Internal Financial Audit', departmentId: 'dept-003', companyId: compId }
          ]
        },
        {
          id: 'dept-004',
          code: 'HR-01',
          name: 'Human Resources',
          companyId: compId,
          sections: [
            { id: 'sec-009', code: 'HR-REC', name: 'Talent Acquisition & Recruitment', departmentId: 'dept-004', companyId: compId },
            { id: 'sec-010', code: 'HR-OPS', name: 'Employee Relations & Operations', departmentId: 'dept-004', companyId: compId }
          ]
        }
      ]
    }
  ];

  assetGroups = [
    {
      id: 'grp-001',
      code: 'IT-EQUIP',
      name: 'Information Technology Equipment',
      subGroups: [
        { id: 'sub-001', code: 'IT-LAP', name: 'Laptops & Workstations', groupId: 'grp-001' },
        { id: 'sub-002', code: 'IT-SRV', name: 'Servers & Storage', groupId: 'grp-001' },
        { id: 'sub-003', code: 'IT-NET', name: 'Network & Security', groupId: 'grp-001' }
      ]
    },
    {
      id: 'grp-002',
      code: 'OFF-FURN',
      name: 'Office Furniture & Fixtures',
      subGroups: [
        { id: 'sub-004', code: 'FURN-DESK', name: 'Desks & Chairs', groupId: 'grp-002' },
        { id: 'sub-005', code: 'FURN-CONF', name: 'Conference Room Assets', groupId: 'grp-002' }
      ]
    },
    {
      id: 'grp-003',
      code: 'FAC-MACH',
      name: 'Plant & Heavy Machinery',
      subGroups: [
        { id: 'sub-006', code: 'MACH-GEN', name: 'Power Generators', groupId: 'grp-003' },
        { id: 'sub-007', code: 'MACH-HVAC', name: 'HVAC Units', groupId: 'grp-003' }
      ]
    }
  ];

  return { companies, assetGroups };
}

/**
 * Retrieve data rights assigned to a user or role
 */
export async function getDataRightsForTarget(targetType, targetId) {
  if (!targetType || !targetId) return null;

  const pool = targetType === 'user' ? inMemoryDataRights.users : inMemoryDataRights.roles;
  if (pool && pool[targetId]) {
    return normalizeRights(pool[targetId]);
  }

  if (isSqlServerConnected) {
    try {
      if (targetType === 'user') {
        const assignment = await prisma.userDataScope.findFirst({
          where: { userId: targetId },
          include: { dataScope: true }
        });
        if (assignment && assignment.dataScope) {
          const ds = assignment.dataScope;
          let extra = {};
          try {
            extra = ds.siteIds ? JSON.parse(ds.siteIds) : {};
          } catch (_) {}

          let companyIds = [];
          let departmentIds = [];
          let sectionIds = [];

          try { companyIds = ds.companyIds ? JSON.parse(ds.companyIds) : []; } catch (_) { companyIds = ds.companyIds ? [ds.companyIds] : []; }
          try { departmentIds = ds.departmentIds ? JSON.parse(ds.departmentIds) : []; } catch (_) { departmentIds = ds.departmentIds ? [ds.departmentIds] : []; }
          try { sectionIds = ds.costCenterIds ? JSON.parse(ds.costCenterIds) : []; } catch (_) { sectionIds = ds.costCenterIds ? [ds.costCenterIds] : []; }

          const rights = normalizeRights({
            allAccess: Boolean(extra.allAccess),
            scopes: Array.isArray(extra.scopes) ? extra.scopes : [],
            companyIds,
            departmentIds,
            sectionIds,
            assetGroupIds: Array.isArray(extra.assetGroupIds) ? extra.assetGroupIds : [],
            updatedAt: ds.updatedAt ? ds.updatedAt.toISOString() : new Date().toISOString()
          });

          inMemoryDataRights.users[targetId] = rights;
          return rights;
        }
      } else if (targetType === 'role') {
        const role = await prisma.role.findFirst({
          where: { OR: [{ id: targetId }, { code: targetId }, { name: targetId }] }
        });
        if (role && role.permissions) {
          try {
            const perms = typeof role.permissions === 'string' ? JSON.parse(role.permissions) : role.permissions;
            if (perms && perms.dataRights) {
              const rights = normalizeRights(perms.dataRights);
              inMemoryDataRights.roles[targetId] = rights;
              return rights;
            }
          } catch (_) {}
        }
      }
    } catch (err) {
      console.warn('[DataRights] Query from DB failed:', err.message);
    }
  }

  return null;
}

/**
 * Save data rights for a user or role
 */
export async function saveDataRightsForTarget(targetType, targetId, rightsData) {
  if (!targetType || !targetId) {
    throw new Error('targetType and targetId are required');
  }

  const normalized = normalizeRights({
    ...rightsData,
    updatedAt: new Date().toISOString()
  });

  if (targetType === 'user') {
    inMemoryDataRights.users[targetId] = normalized;
  } else {
    inMemoryDataRights.roles[targetId] = normalized;
  }
  saveToFile();

  if (isSqlServerConnected) {
    try {
      if (targetType === 'user') {
        const existingAssignment = await prisma.userDataScope.findFirst({
          where: { userId: targetId },
          include: { dataScope: true }
        });

        const extraData = JSON.stringify({
          allAccess: normalized.allAccess,
          scopes: normalized.scopes,
          assetGroupIds: normalized.assetGroupIds
        });

        if (existingAssignment && existingAssignment.dataScopeId) {
          await prisma.dataScope.update({
            where: { id: existingAssignment.dataScopeId },
            data: {
              name: `Data Rights for User ${targetId}`,
              companyIds: JSON.stringify(normalized.companyIds),
              departmentIds: JSON.stringify(normalized.departmentIds),
              costCenterIds: JSON.stringify(normalized.sectionIds),
              siteIds: extraData
            }
          });
        } else {
          const newScope = await prisma.dataScope.create({
            data: {
              name: `Data Rights for User ${targetId}`,
              companyIds: JSON.stringify(normalized.companyIds),
              departmentIds: JSON.stringify(normalized.departmentIds),
              costCenterIds: JSON.stringify(normalized.sectionIds),
              siteIds: extraData
            }
          });
          await prisma.userDataScope.create({
            data: {
              userId: targetId,
              dataScopeId: newScope.id
            }
          });
        }
      } else if (targetType === 'role') {
        const role = await prisma.role.findFirst({
          where: { OR: [{ id: targetId }, { code: targetId }, { name: targetId }] }
        });
        if (role) {
          let perms = {};
          try {
            perms = typeof role.permissions === 'string' ? JSON.parse(role.permissions) : (role.permissions || {});
          } catch (_) {
            perms = {};
          }
          perms.dataRights = normalized;
          await prisma.role.update({
            where: { id: role.id },
            data: {
              permissions: JSON.stringify(perms)
            }
          });
        }
      }
    } catch (err) {
      console.warn('[DataRights] DB save failed, saved in memory/file store:', err.message);
    }
  }

  return normalized;
}

/**
 * Resolves the effective data rights for a user:
 * 1. User-specific data rights (if explicitly set)
 * 2. Role-based data rights (if assigned to role)
 * 3. Default fallback (SYS_ADMIN / unconfigured defaults to full company access)
 */
export async function getEffectiveDataRightsForUser(user) {
  if (!user) {
    return {
      allAccess: false,
      scopes: [],
      companyIds: [],
      departmentIds: [],
      sectionIds: [],
      assetGroupIds: []
    };
  }

  const userId = user.id || user.username;
  const roleCode = user.role?.code || (typeof user.role === 'string' ? user.role : 'STANDARD');
  const roleId = user.roleId || user.role?.id || roleCode;

  // 1. Check user-specific rights
  const userRights = await getDataRightsForTarget('user', userId);
  if (userRights) {
    return userRights;
  }

  // 2. Check role-specific rights
  if (roleId) {
    const roleRights = await getDataRightsForTarget('role', roleId);
    if (roleRights) {
      return roleRights;
    }
  }
  if (roleCode && roleCode !== roleId) {
    const roleRightsByCode = await getDataRightsForTarget('role', roleCode);
    if (roleRightsByCode) {
      return roleRightsByCode;
    }
  }

  // 3. Default when no custom Data Rights are configured
  return {
    allAccess: true,
    scopes: [],
    companyIds: user.companyId ? [user.companyId] : [],
    departmentIds: [],
    sectionIds: [],
    assetGroupIds: []
  };
}

/**
 * Builds the Prisma WHERE condition for Asset queries from effective data rights.
 * Supports exact (Company, Department, Section) combinations as well as legacy flat ID arrays.
 */
export function buildDataScopeWhereClause(effectiveRights, tenantCompanyId = null) {
  if (!effectiveRights || effectiveRights.allAccess) {
    return tenantCompanyId ? { companyId: tenantCompanyId } : {};
  }

  const andConditions = [];

  // Multi-tenant boundary: always lock to the user's company if set
  if (tenantCompanyId) {
    andConditions.push({ companyId: tenantCompanyId });
  }

  const scopes = Array.isArray(effectiveRights.scopes) ? effectiveRights.scopes : [];
  const companyIds = Array.isArray(effectiveRights.companyIds) ? effectiveRights.companyIds : [];
  const departmentIds = Array.isArray(effectiveRights.departmentIds) ? effectiveRights.departmentIds : [];
  const sectionIds = Array.isArray(effectiveRights.sectionIds) ? effectiveRights.sectionIds : [];
  const assetGroupIds = Array.isArray(effectiveRights.assetGroupIds) ? effectiveRights.assetGroupIds : [];

  if (scopes.length > 0) {
    const orClauses = scopes.map(s => {
      const clause = {};
      if (s.companyId) clause.companyId = s.companyId;
      if (s.departmentId) clause.departmentId = s.departmentId;
      if (s.sectionId) clause.costCenterId = s.sectionId;
      return clause;
    }).filter(c => Object.keys(c).length > 0);

    if (orClauses.length === 1) {
      andConditions.push(orClauses[0]);
    } else if (orClauses.length > 1) {
      andConditions.push({ OR: orClauses });
    }
  } else {
    // Fallback to flat ID lists
    if (!tenantCompanyId && companyIds.length > 0) {
      andConditions.push({
        companyId: companyIds.length === 1 ? companyIds[0] : { in: companyIds }
      });
    }
    if (departmentIds.length > 0) {
      andConditions.push({
        departmentId: departmentIds.length === 1 ? departmentIds[0] : { in: departmentIds }
      });
    }
    if (sectionIds.length > 0) {
      andConditions.push({
        costCenterId: sectionIds.length === 1 ? sectionIds[0] : { in: sectionIds }
      });
    }
  }

  if (assetGroupIds.length > 0) {
    andConditions.push({
      category: {
        assetSubGroup: {
          assetGroupId: assetGroupIds.length === 1
            ? assetGroupIds[0]
            : { in: assetGroupIds }
        }
      }
    });
  }

  const hasSelections =
    scopes.length > 0 ||
    companyIds.length > 0 ||
    departmentIds.length > 0 ||
    sectionIds.length > 0 ||
    assetGroupIds.length > 0;

  if (!hasSelections) {
    return { id: '__no_data_access__' };
  }

  if (andConditions.length === 0) return {};
  if (andConditions.length === 1) return andConditions[0];
  return { AND: andConditions };
}
