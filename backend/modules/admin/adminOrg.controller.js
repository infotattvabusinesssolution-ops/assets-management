import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import prisma from '../../config/prisma.js';
import { isSqlServerConnected } from '../../config/db.js';
import { generateAutoCode } from '../master-data/masterData.controller.js';
import { getPolicyForCompany, validatePasswordAgainstPolicy, generateCompliantPassword } from './passwordPolicy.service.js';
import { validateCanAddCompany, validateCanAddUser } from './license.service.js';
import { sendNewUserWelcomeEmail } from '../../config/mailer.js';
import { deleteCompanyCascade } from './superAdmin.service.js';
import { getScopedMasterFilters } from './dataRights.service.js';

const __adminFilename = fileURLToPath(import.meta.url);
const __adminDirname = path.dirname(__adminFilename);
const ROLE_PERMS_FILE = path.resolve(__adminDirname, '../../data/role_permissions_store.json');

let rolePermsStore = {};
try {
  if (fs.existsSync(ROLE_PERMS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(ROLE_PERMS_FILE, 'utf-8'));
    if (parsed && typeof parsed === 'object') rolePermsStore = parsed;
  }
} catch (_) {}

function saveRolePermsToStore(roleId, roleCode, perms) {
  if (!perms || typeof perms !== 'object') return;
  try {
    if (roleId) rolePermsStore[roleId] = perms;
    if (roleCode) rolePermsStore[roleCode] = perms;
    const dir = path.dirname(ROLE_PERMS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ROLE_PERMS_FILE, JSON.stringify(rolePermsStore, null, 2), 'utf-8');
  } catch (_) {}
}

export function getStoredRolePermissions(roleId, roleCode) {
  return (roleId && rolePermsStore[roleId]) || (roleCode && rolePermsStore[roleCode]) || null;
}

let roleColumnWidened = false;
async function ensureRolePermissionsColumnMax() {
  if (roleColumnWidened || !isSqlServerConnected) return;
  try {
    await prisma.$executeRawUnsafe(`
      IF EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_NAME = 'roles' AND COLUMN_NAME = 'permissions' AND CHARACTER_MAXIMUM_LENGTH > 0
      )
      ALTER TABLE roles ALTER COLUMN permissions NVARCHAR(MAX) NULL;
    `);
    roleColumnWidened = true;
  } catch (_) {}
}

// ==========================================
// SEED DATA PRE-LOADED WITH SCREENSHOT MATCH
// ==========================================

export let memoryUsers = [];

export const DEFAULT_PERMISSIONS = {
  assets: {
    name: 'Asset Management',
    screens: {
      assetRegister: { name: 'Asset Register', actions: ['View', 'Create', 'Edit', 'Delete', 'Export', 'Import'] },
      assetForm: { name: 'New Asset Registration', actions: ['View', 'Create', 'Edit'] },
      myAssets: { name: 'My Assets', actions: ['View', 'Transfer'] },
      assetHierarchy: { name: 'Asset Hierarchy', actions: ['View', 'Edit'] },
      assetApprovals: { name: 'Asset Approvals', actions: ['View', 'Approve', 'Reject'] }
    }
  },
  movements: {
    name: 'Assignment & Movement',
    screens: {
      transferMovement: { name: 'Transfer & Movement', actions: ['View', 'Create', 'Execute', 'Approve', 'Export'] },
      assignAsset: { name: 'Assign Asset', actions: ['View', 'Assign', 'Edit'] },
      movementApprovals: { name: 'Movement Approvals', actions: ['View', 'Approve', 'Reject'] },
      movementHistory: { name: 'Movement History', actions: ['View', 'Export'] }
    }
  },
  audit: {
    name: 'Verification & Audit',
    screens: {
      auditManagement: { name: 'Audit Management', actions: ['View', 'Create', 'Edit', 'Delete', 'Assign'] },
      auditExecution: { name: 'Audit Execution', actions: ['View', 'Execute', 'Verify'] },
      auditReport: { name: 'Audit Reports', actions: ['View', 'Export'] }
    }
  },
  maintenance: {
    name: 'Maintenance',
    screens: {
      workOrders: { name: 'Work Orders', actions: ['View', 'Create', 'Edit', 'Execute', 'Approve', 'Delete'] },
      preventiveMaintenance: { name: 'Preventive Maintenance', actions: ['View', 'Create', 'Edit', 'Schedule'] }
    }
  },
  administration: {
    name: 'Administration',
    screens: {
      userManagement: { name: 'User Management', actions: ['View', 'Create', 'Edit', 'Delete', 'Administer'] },
      rolesPermissions: { name: 'Roles & Permissions', actions: ['View', 'Create', 'Edit', 'Delete', 'Administer'] },
      companyOrg: { name: 'Company & Organization', actions: ['View', 'Create', 'Edit', 'Delete', 'Administer'] },
      systemConfig: { name: 'System Configuration', actions: ['View', 'Edit', 'Administer'] },
      masterData: { name: 'Master Data Setup', actions: ['View', 'Create', 'Edit', 'Delete', 'Import', 'Export'] },
      integrations: { name: 'Integrations', actions: ['View', 'Edit', 'Execute', 'Administer'] },
      auditLogs: { name: 'Audit Logs', actions: ['View', 'Export'] },
      notifications: { name: 'Email Notifications', actions: ['View', 'Create', 'Edit', 'Administer'] },
      backupScheduler: { name: 'Backup & Scheduler', actions: ['View', 'Execute', 'Administer'] }
    }
  }
};

export let memoryRoles = [
  {
    id: 'ROLE-001',
    name: 'System Administrator',
    description: 'Full system access and configuration',
    roleType: 'System Role',
    userCount: 5,
    status: 'Active',
    dateCreated: '15 Jan 2025',
    createdBy: 'System',
    isSystem: true,
    permissions: { all: true }
  },
  {
    id: 'ROLE-002',
    name: 'Asset Manager',
    description: 'Manage assets and asset lifecycle',
    roleType: 'Custom Role',
    userCount: 8,
    status: 'Active',
    dateCreated: '20 Jan 2025',
    createdBy: 'John Doe',
    isSystem: false,
    permissions: {
      assets: ['View', 'Create', 'Edit', 'Delete', 'Export', 'Import', 'Approve'],
      movements: ['View', 'Create', 'Execute', 'Approve', 'Export'],
      audit: ['View', 'Create', 'Export'],
      administration: ['View']
    }
  },
  {
    id: 'ROLE-003',
    name: 'Maintenance Manager',
    description: 'Manage maintenance operations',
    roleType: 'Custom Role',
    userCount: 6,
    status: 'Active',
    dateCreated: '25 Jan 2025',
    createdBy: 'Sarah Ahmed',
    isSystem: false,
    permissions: {
      maintenance: ['View', 'Create', 'Edit', 'Execute', 'Approve', 'Schedule'],
      assets: ['View', 'Edit'],
      movements: ['View']
    }
  },
  {
    id: 'ROLE-004',
    name: 'Inventory Manager',
    description: 'Manage inventory and spare parts',
    roleType: 'Custom Role',
    userCount: 4,
    status: 'Active',
    dateCreated: '28 Jan 2025',
    createdBy: 'Ramesh Kumar',
    isSystem: false,
    permissions: {
      assets: ['View', 'Edit'],
      movements: ['View', 'Create', 'Execute'],
      inventory: ['View', 'Create', 'Edit', 'Execute', 'Export']
    }
  },
  {
    id: 'ROLE-005',
    name: 'Audit Manager',
    description: 'Access to audit and verification modules',
    roleType: 'Custom Role',
    userCount: 3,
    status: 'Active',
    dateCreated: '02 Feb 2025',
    createdBy: 'Priya Nair',
    isSystem: false,
    permissions: {
      audit: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Execute', 'Verify', 'Export'],
      assets: ['View', 'Export']
    }
  },
  {
    id: 'ROLE-006',
    name: 'Standard User',
    description: 'Basic access for daily operations',
    roleType: 'System Role',
    userCount: 28,
    status: 'Active',
    dateCreated: '10 Feb 2025',
    createdBy: 'System',
    isSystem: true,
    permissions: {
      assets: ['View'],
      movements: ['View', 'Create']
    }
  },
  {
    id: 'ROLE-007',
    name: 'Read Only User',
    description: 'View-only access to assigned data',
    roleType: 'System Role',
    userCount: 12,
    status: 'Active',
    dateCreated: '12 Feb 2025',
    createdBy: 'John Doe',
    isSystem: true,
    permissions: {
      assets: ['View'],
      movements: ['View'],
      audit: ['View'],
      maintenance: ['View']
    }
  },
  {
    id: 'ROLE-008',
    name: 'External Auditor',
    description: 'Limited access for external auditors',
    roleType: 'Custom Role',
    userCount: 2,
    status: 'Inactive',
    dateCreated: '15 Feb 2025',
    createdBy: 'Sarah Ahmed',
    isSystem: false,
    permissions: {
      audit: ['View', 'Verify', 'Export'],
      assets: ['View', 'Export']
    }
  },
  {
    id: 'ROLE-009',
    name: 'Contractor',
    description: 'Access to specific modules',
    roleType: 'Custom Role',
    userCount: 3,
    status: 'Active',
    dateCreated: '18 Feb 2025',
    createdBy: 'Ramesh Kumar',
    isSystem: false,
    permissions: {
      maintenance: ['View', 'Execute']
    }
  },
  {
    id: 'ROLE-010',
    name: 'Guest User',
    description: 'Temporary access',
    roleType: 'System Role',
    userCount: 1,
    status: 'Inactive',
    dateCreated: '20 Feb 2025',
    createdBy: 'System',
    isSystem: true,
    permissions: {
      assets: ['View']
    }
  }
];

// ==========================================
// ORGANIZATIONAL HIERARCHY (SCREENSHOTS 3, 4, 5)
// ==========================================

export let memoryCompanies = [];

export let memoryBusinessUnits = [];

export let memoryDepartments = [];

export let memoryLocations = [];

export let memoryCostCenters = [];

// ==========================================
// USER MANAGEMENT ENDPOINTS
// ==========================================

export async function getAdminUsers(req, res) {
  try {
    const {
      page = 1,
      limit = 100,
      search = '',
      status = '',
      role = '',
      department = '',
      location = '',
      company = '',
      companyId = '',
      userType = '',
      accountStatus = ''
    } = req.query;

    let requestedCompanyId = companyId || null;
    if (!requestedCompanyId && company && company !== 'All Companies' && company !== 'ALL') {
      const matchedComp = await prisma.company.findFirst({
        where: { OR: [{ id: company }, { name: company }, { code: company }] },
        select: { id: true }
      }).catch(() => null);
      if (matchedComp) requestedCompanyId = matchedComp.id;
    }

    // MULTI-TENANT ENFORCEMENT:
    // If the authenticated user belongs to a specific company, they are locked to that company.
    // Company administrators can NEVER view users, administrators, or records from other companies.
    const userCompanyId = req.tenantCompanyId || req.user?.companyId || (req.user?.company && req.user.company.id) || null;
    const isSuperAdminPlatform = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';

    const tenantCompanyId = (!isSuperAdminPlatform && userCompanyId) ? userCompanyId : (requestedCompanyId || userCompanyId);
    const userWhere = tenantCompanyId ? { companyId: tenantCompanyId } : {};

    const masterScope = getScopedMasterFilters(req);
    if (masterScope.isRestricted && masterScope.hasOrgScope && masterScope.allowAllDeptsForCompIds.length === 0) {
      const orUsr = [];
      if (masterScope.allowAllSectionsForDeptIds.length > 0) {
        orUsr.push({ departmentId: { in: masterScope.allowAllSectionsForDeptIds } });
      }
      if (masterScope.sectionIds.length > 0) {
        orUsr.push({ costCenterId: { in: masterScope.sectionIds } });
      }
      if (orUsr.length === 0 && masterScope.departmentIds.length > 0) {
        orUsr.push({ departmentId: { in: masterScope.departmentIds } });
      }
      if (orUsr.length === 1) Object.assign(userWhere, orUsr[0]);
      else if (orUsr.length > 1) userWhere.AND = [{ OR: orUsr }];
      else userWhere.id = '__no_data_access__';
    }

    let dbUsers = [];
    try {
      dbUsers = await prisma.user.findMany({
        where: userWhere,
        include: {
          role: true,
          department: true,
          company: true,
          section: true,
          employee: true
        },
        orderBy: { createdAt: 'desc' }
      });
    } catch (e) {
      console.warn('Prisma getAdminUsers query fallback:', e.message);
    }

    let filtered = dbUsers.map(u => ({
      id: u.id,
      name: u.fullName || u.username,
      username: u.username,
      email: u.email,
      phone: u.phone || '',
      employeeId: u.employee?.employeeCode || u.employeeId || 'EMP-001',
      role: u.role?.name || 'Standard User',
      roleId: u.role?.id || u.roleId,
      department: u.department?.name || '',
      location: '',
      company: u.company?.name || '',
      businessUnit: 'Corporate Operations',
      costCenter: u.costCenter?.name || u.costCenter?.code || '',
      section: u.costCenter?.name || u.costCenter?.code || '',
      userType: 'System User',
      status: u.active ? 'Active' : 'Inactive',
      accountStatus: u.active ? 'Active' : 'Locked',
      mfaEnabled: true,
      lastLogin: u.lastLogin ? new Date(u.lastLogin).toLocaleDateString('en-GB') : 'Recently',
      createdDate: new Date(u.createdAt).toISOString().split('T')[0],
      assignedLocations: [],
      assignedCompanies: [u.company?.name].filter(Boolean)
    }));

    const existingIds = new Set(filtered.map(u => u.id));
    const userCompanyName = req.user?.company?.name || (typeof req.user?.company === 'string' ? req.user?.company : null);
    const memoryOnly = memoryUsers.filter(mu =>
      !existingIds.has(mu.id) &&
      (tenantCompanyId
        ? (mu.companyId === tenantCompanyId || (userCompanyName && mu.company === userCompanyName))
        : isSuperAdminPlatform)
    );
    filtered = [...memoryOnly, ...filtered];

    // Multi-tenant barrier: Non-platform users only ever see users belonging to their own company
    if (!isSuperAdminPlatform && (tenantCompanyId || userCompanyName)) {
      filtered = filtered.filter(u => {
        if (tenantCompanyId && u.companyId && u.companyId !== tenantCompanyId) return false;
        if (userCompanyName && u.company && u.company.toLowerCase() !== userCompanyName.toLowerCase()) return false;
        return true;
      });
    }

    // Status filter
    if (status && status !== 'All' && status !== 'ALL') {
      filtered = filtered.filter(u => u.status.toLowerCase() === status.toLowerCase());
    }

    // Role filter
    if (role && role !== 'All Roles' && role !== 'ALL') {
      filtered = filtered.filter(u => u.role.toLowerCase() === role.toLowerCase() || u.roleId === role);
    }

    // Department filter
    if (department && department !== 'All Departments' && department !== 'ALL') {
      filtered = filtered.filter(u => u.department.toLowerCase() === department.toLowerCase());
    }

    // Location filter
    if (location && location !== 'All Locations' && location !== 'ALL') {
      filtered = filtered.filter(u => u.location.toLowerCase() === location.toLowerCase());
    }

    // Company filter
    if (company && company !== 'All Companies' && company !== 'ALL') {
      filtered = filtered.filter(u => u.company.toLowerCase() === company.toLowerCase());
    }

    // Search query
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(u =>
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employeeId.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    }

    const total = filtered.length;
    const startIndex = (parseInt(page) - 1) * parseInt(limit);
    const paginated = filtered.slice(startIndex, startIndex + parseInt(limit));

    res.json({
      success: true,
      users: paginated,
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(total / parseInt(limit))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function formatDuplicateUserError(username, email, excludeId = null) {
  try {
    const ors = [];
    if (username && String(username).trim()) ors.push({ username: String(username).trim() });
    if (email && String(email).trim()) ors.push({ email: String(email).trim() });
    if (ors.length > 0 && prisma?.user) {
      const existing = await prisma.user.findFirst({
        where: {
          ...(excludeId ? { id: { not: excludeId } } : {}),
          OR: ors
        },
        select: { username: true, email: true }
      });
      if (existing) {
        const sameUsername = username && existing.username && existing.username.toLowerCase() === String(username).trim().toLowerCase();
        const sameEmail = email && existing.email && existing.email.toLowerCase() === String(email).trim().toLowerCase();
        if (sameUsername && sameEmail) {
          return `Username "${username}" and email "${email}" already exist.`;
        }
        if (sameEmail) {
          return `A user with email "${email}" already exists.`;
        }
        if (sameUsername) {
          return `A user with username "${username}" already exists.`;
        }
      }
    }
  } catch (_) {}
  return 'A user with this username or email already exists.';
}

export async function createAdminUser(req, res) {
  try {
    // Enterprise User Licensing Gate
    const licenseCheck = await validateCanAddUser();
    if (!licenseCheck.allowed) {
      return res.status(403).json({
        success: false,
        code: licenseCheck.code,
        error: licenseCheck.message,
        message: licenseCheck.message
      });
    }

    const data = req.body;
    if (!data.name || !data.email || !data.username) {
      return res.status(400).json({ success: false, error: 'Name, username, and email are required fields.' });
    }

    // Dynamic Company Password Policy Validation & Auto-generation if empty
    let companyId = data.companyId || null;
    if (!companyId && data.company) {
      const comp = await prisma.company.findFirst({
        where: { OR: [{ id: data.company }, { name: data.company }, { code: data.company }] }
      }).catch(() => null);
      if (comp) companyId = comp.id;
    }
    if (!companyId) {
      companyId = req.tenantCompanyId || req.user?.companyId || null;
    }
    const policy = await getPolicyForCompany(companyId);

    if (!data.password || !data.password.trim()) {
      data.password = generateCompliantPassword(policy);
    } else {
      const validation = validatePasswordAgainstPolicy(data.password, policy);
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: `Password does not meet company requirements: ${validation.errors.join(' ')}`,
          errors: validation.errors
        });
      }
    }

    let createdId = `USR-${String(Date.now()).slice(-6)}`;
    let compRecord = null;
    let finalCompanyId = companyId;
    try {
      if (prisma && prisma.user) {
        if (companyId || data.company || data.companyId) {
          compRecord = await prisma.company.findFirst({
            where: { OR: [{ id: companyId || '' }, { id: data.companyId || '' }, { name: data.company || '' }, { code: data.company || '' }] }
          }).catch(() => null);
        }
        finalCompanyId = compRecord ? compRecord.id : companyId;

        const scopedRoleWhere = finalCompanyId
          ? {
              AND: [
                { OR: [{ companyId: finalCompanyId }, { companyId: null }] },
                { OR: [{ id: data.roleId || '' }, { code: data.roleId || '' }, { name: { contains: data.role || 'Standard' } }] }
              ]
            }
          : { OR: [{ id: data.roleId || '' }, { name: { contains: data.role || 'Standard' } }] };
        let roleRecord = await prisma.role.findFirst({ where: scopedRoleWhere });
        if (!roleRecord) {
          roleRecord = await prisma.role.findFirst({
            where: finalCompanyId ? { OR: [{ companyId: finalCompanyId }, { companyId: null }] } : {}
          });
        }

        const companyScope = finalCompanyId ? { companyId: finalCompanyId } : {};

        let siteRecord = null;
        if (data.location || data.siteId) {
          siteRecord = await prisma.site.findFirst({
            where: {
              ...companyScope,
              OR: [{ id: data.siteId || '' }, { name: data.location || '' }, { code: data.location || '' }]
            }
          }).catch(() => null);
        }

        let deptRecord = null;
        if (data.department || data.departmentId) {
          deptRecord = await prisma.department.findFirst({
            where: {
              ...companyScope,
              OR: [{ id: data.departmentId || '' }, { name: data.department || '' }, { code: data.department || '' }]
            }
          }).catch(() => null);
        }

        let costCenterRecord = null;
        if (data.section || data.costCenter || data.costCenterId) {
          costCenterRecord = await prisma.section.findFirst({
            where: {
              ...companyScope,
              OR: [{ id: data.costCenterId || '' }, { name: data.section || data.costCenter || '' }, { code: data.section || data.costCenter || '' }]
            }
          }).catch(() => null);
        }

        let employeeRecord = null;
        if (data.employeeId && String(data.employeeId).trim()) {
          employeeRecord = await prisma.employee.findFirst({
            where: {
              ...companyScope,
              OR: [{ id: String(data.employeeId).trim() }, { employeeCode: String(data.employeeId).trim() }]
            }
          }).catch(() => null);
        }

        if (roleRecord) {
          const passwordHash = data.password
            ? await bcrypt.hash(data.password, 10).catch(() => '$2a$10$dummyHashForAdminCreatedUser')
            : '$2a$10$dummyHashForAdminCreatedUser';

          const dbCreated = await prisma.user.create({
            data: {
              fullName: data.name,
              username: data.username,
              email: data.email,
              phone: data.phone || '',
              passwordHash,
              roleId: roleRecord.id,
              departmentId: deptRecord ? deptRecord.id : null,
              companyId: finalCompanyId,
              costCenterId: costCenterRecord ? costCenterRecord.id : null,
              employeeId: employeeRecord ? employeeRecord.id : null,
              active: data.status ? String(data.status).toLowerCase() === 'active' : true,
              forcePasswordChange: data.forcePasswordChange !== false
            }
          });
          if (dbCreated) {
            createdId = dbCreated.id;
            const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
            await prisma.$executeRawUnsafe(`
              UPDATE users
              SET temporary_password_expires_at = '${expiresAt.toISOString()}',
                  must_change_password = 1
              WHERE id = '${createdId}'
            `).catch(() => null);
          }
        }
      }
    } catch (dbErr) {
      if (dbErr.code === 'P2002') {
        const duplicateMsg = await formatDuplicateUserError(data.username, data.email);
        return res.status(409).json({
          success: false,
          error: duplicateMsg
        });
      }
      console.warn('Failed to insert user into DB, continuing with memory persistence:', dbErr.message);
    }

    const expiresAt = new Date(Date.now() + 20 * 60 * 1000); // 20 minutes expiration

    // Dispatch Welcome Email containing Username & Temporary Password (20 minutes validity)
    let emailSent = false;
    if (data.email && data.password) {
      try {
        await sendNewUserWelcomeEmail({
          to: data.email.trim(),
          fullName: data.name ? data.name.trim() : data.username,
          username: data.username.trim(),
          initialPassword: data.password,
          expiresAt,
          expiresInMinutes: 20
        });
        emailSent = true;
      } catch (mailErr) {
        console.warn('[MAILER] Failed to send credentials email to ' + data.email + ':', mailErr.message);
      }
    }

    const newUser = {
      id: createdId,
      name: data.name,
      username: data.username,
      email: data.email,
      phone: data.phone || '',
      employeeId: data.employeeId || `EMP-${String(Math.floor(100 + Math.random() * 900))}`,
      role: data.role || 'Standard User',
      roleId: data.roleId || 'ROLE-006',
      department: data.department || '',
      location: data.location || '',
      company: compRecord ? compRecord.name : (data.company || ''),
      companyId: finalCompanyId,
      businessUnit: data.businessUnit || '',
      costCenter: data.section || data.costCenter || '',
      section: data.section || data.costCenter || '',
      userType: data.userType || 'System User',
      status: data.status || 'Active',
      accountStatus: 'Active',
      mfaEnabled: Boolean(data.mfaEnabled),
      lastLogin: 'Never',
      createdDate: new Date().toISOString().split('T')[0],
      temporaryPasswordExpiresAt: expiresAt.toISOString(),
      expiresInMinutes: 20,
      mustChangePassword: true,
      assignedLocations: data.assignedLocations || [data.location].filter(Boolean),
      assignedCompanies: data.assignedCompanies || [compRecord ? compRecord.name : data.company].filter(Boolean)
    };

    memoryUsers.unshift(newUser);
    res.status(201).json({
      success: true,
      user: newUser,
      emailSent,
      temporaryPasswordExpiresAt: expiresAt.toISOString(),
      expiresInMinutes: 20,
      message: emailSent
        ? `User created successfully! Temporary credentials valid for 20 minutes have been sent to ${data.email}.`
        : 'User created successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function updateAdminUser(req, res) {
  try {
    const { id } = req.params;
    const index = memoryUsers.findIndex(u => u.id === id);
    if (index !== -1) {
      memoryUsers[index] = { ...memoryUsers[index], ...req.body, id };
    } else {
      memoryUsers.unshift({ ...req.body, id });
    }

    try {
      let roleRecord = null;
      if (req.body.role || req.body.roleId) {
        roleRecord = await prisma.role.findFirst({
          where: { OR: [{ id: req.body.roleId || '' }, { name: { contains: req.body.role || '' } }] }
        }).catch(() => null);
      }
      let compRecord = null;
      if (req.body.company || req.body.companyId) {
        compRecord = await prisma.company.findFirst({
          where: { OR: [{ id: req.body.companyId || '' }, { name: req.body.company || '' }, { code: req.body.company || '' }] }
        }).catch(() => null);
      }
      const resolvedCompanyId = compRecord?.id || req.tenantCompanyId || req.user?.companyId || req.body.companyId || null;
      const updateCompanyScope = resolvedCompanyId ? { companyId: resolvedCompanyId } : {};

      let siteRecord = null;
      if (req.body.location || req.body.siteId) {
        siteRecord = await prisma.site.findFirst({
          where: { ...updateCompanyScope, OR: [{ id: req.body.siteId || '' }, { name: req.body.location || '' }, { code: req.body.location || '' }] }
        }).catch(() => null);
      }
      let deptRecord = null;
      if (req.body.department || req.body.departmentId) {
        deptRecord = await prisma.department.findFirst({
          where: { ...updateCompanyScope, OR: [{ id: req.body.departmentId || '' }, { name: req.body.department || '' }, { code: req.body.department || '' }] }
        }).catch(() => null);
      }
      let costCenterRecord = null;
      if (req.body.section || req.body.costCenter || req.body.costCenterId) {
        costCenterRecord = await prisma.section.findFirst({
          where: { ...updateCompanyScope, OR: [{ id: req.body.costCenterId || '' }, { name: req.body.section || req.body.costCenter || '' }, { code: req.body.section || req.body.costCenter || '' }] }
        }).catch(() => null);
      }

      const updateData = {
        fullName: req.body.name,
        username: req.body.username,
        email: req.body.email,
        phone: req.body.phone,
        active: req.body.status ? String(req.body.status).toLowerCase() === 'active' : true
      };
      if (roleRecord) updateData.roleId = roleRecord.id;
      if (deptRecord) updateData.departmentId = deptRecord.id;
      if (compRecord) updateData.companyId = compRecord.id;
      if (costCenterRecord) updateData.costCenterId = costCenterRecord.id;

      if (req.body.password && req.body.password.trim()) {
        const policy = await getPolicyForCompany(compRecord ? compRecord.id : (req.body.companyId || null));
        const validation = validatePasswordAgainstPolicy(req.body.password, policy);
        if (!validation.isValid) {
          return res.status(400).json({
            success: false,
            error: `Password does not meet company requirements: ${validation.errors.join(' ')}`,
            errors: validation.errors
          });
        }
        updateData.passwordHash = await bcrypt.hash(req.body.password, 10);
        if (req.body.forcePasswordChange !== undefined) {
          updateData.forcePasswordChange = Boolean(req.body.forcePasswordChange);
        }
      }

      await prisma.user.update({
        where: { id },
        data: updateData
      });
    } catch (e) {
      if (e?.code === 'P2002') {
        const duplicateMsg = await formatDuplicateUserError(req.body.username, req.body.email, id);
        return res.status(409).json({
          success: false,
          error: duplicateMsg
        });
      }
    }

    res.json({ success: true, user: memoryUsers[0], message: 'User updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function toggleAdminUserStatus(req, res) {
  try {
    const { id } = req.params;
    let user = memoryUsers.find(u => u.id === id);
    if (!user) {
      try {
        const dbU = await prisma.user.findUnique({ where: { id } });
        if (dbU) {
          const updated = await prisma.user.update({
            where: { id },
            data: { active: !dbU.active }
          });
          return res.json({
            success: true,
            user: { id, status: updated.active ? 'Active' : 'Inactive' },
            message: `User status changed to ${updated.active ? 'Active' : 'Inactive'}`
          });
        }
      } catch (e) {
        console.warn(e);
      }
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    user.status = user.status === 'Active' ? 'Inactive' : 'Active';
    user.accountStatus = user.status === 'Active' ? 'Active' : 'Locked';

    try {
      await prisma.user.update({
        where: { id },
        data: { active: user.status === 'Active' }
      }).catch(() => null);
    } catch (e) {}

    res.json({ success: true, user, message: `User status changed to ${user.status}` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function resetAdminUserPassword(req, res) {
  try {
    const { id } = req.params;
    let user = memoryUsers.find(u => u.id === id);
    let dbUser = null;
    if (prisma && prisma.user) {
      dbUser = await prisma.user.findUnique({ where: { id } }).catch(() => null);
    }
    const target = dbUser || user;
    if (!target) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    let companyId = target.companyId || null;
    if (!companyId && target.company) {
      const comp = await prisma.company.findFirst({
        where: { OR: [{ id: target.company }, { name: target.company }, { code: target.company }] }
      }).catch(() => null);
      if (comp) companyId = comp.id;
    }
    const policy = await getPolicyForCompany(companyId);

    let effectivePassword = (req.body?.password || req.body?.tempPassword || req.body?.newPassword || '').trim();

    if (effectivePassword) {
      const validation = validatePasswordAgainstPolicy(effectivePassword, policy);
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: `Password does not meet company requirements: ${validation.errors.join(' ')}`,
          errors: validation.errors
        });
      }
    } else {
      effectivePassword = generateCompliantPassword(policy);
    }

    const passwordHash = await bcrypt.hash(effectivePassword, 10);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    if (prisma && prisma.user) {
      await prisma.user.update({
        where: { id },
        data: {
          passwordHash,
          forcePasswordChange: true
        }
      }).catch(() => null);

      const safeId = (id || '').replace(/'/g, "''");
      await prisma.$executeRawUnsafe(`
        UPDATE users 
        SET temporary_password_expires_at = '${expiresAt.toISOString()}',
            must_change_password = 1 
        WHERE id = '${safeId}'
      `).catch(() => null);

      // Record Audit Log for administrator reset
      if (prisma.auditEvent) {
        await prisma.auditEvent.create({
          data: {
            userId: req.user?.id || null,
            action: 'RESET_PASSWORD',
            entityType: 'User',
            entityId: id,
            beforeState: JSON.stringify({ username: target.username, email: target.email }),
            afterState: JSON.stringify({ forcePasswordChange: true, temporaryPasswordExpiresAt: expiresAt.toISOString() }),
            ipAddress: req.ip || null,
            userAgent: req.headers ? req.headers['user-agent'] : null
          }
        }).catch(() => null);
      }
    }

    if (user) {
      user.passwordHash = passwordHash;
      user.forcePasswordChange = true;
      user.mustChangePassword = true;
      user.temporaryPasswordExpiresAt = expiresAt;
    }

    res.json({
      success: true,
      message: `Password reset successfully for ${target.name || target.fullName || target.username || 'User'}`,
      tempPassword: effectivePassword,
      temporaryPasswordExpiresAt: expiresAt.toISOString(),
      expiresInHours: 24,
      mustChangePassword: true,
      instructions: 'A one-time temporary password has been generated, valid for 24 hours. The user must create a new permanent password on next login.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteAdminUser(req, res) {
  try {
    const { id } = req.params;
    if (id === req.user?.id) {
      return res.status(400).json({ success: false, error: 'Security restriction: You cannot delete your own account.' });
    }
    let user = memoryUsers.find(u => u.id === id);

    // Safety: prevent deletion of primary administrator
    if (user && user.role === 'System Administrator' && user.id === 'USR-001') {
      return res.status(400).json({ success: false, error: 'Primary System Administrator account cannot be deleted.' });
    }

    memoryUsers = memoryUsers.filter(u => u.id !== id);

    try {
      await prisma.userDataScope.deleteMany({ where: { userId: id } }).catch(() => null);
      await prisma.user.delete({ where: { id } }).catch(() => null);
    } catch (e) {}

    res.json({ success: true, message: 'User record deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

// ==========================================
// ROLES & PERMISSIONS ENDPOINTS
// ==========================================

export async function getAdminRoles(req, res) {
  try {
    const userCompanyId = req.tenantCompanyId || req.user?.companyId || null;
    const isPlatformSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';
    const targetCompanyId = (!isPlatformSuperAdmin && userCompanyId)
      ? userCompanyId
      : (req.query.companyId || userCompanyId);

    const whereClause = targetCompanyId
      ? {
          OR: [
            { isSystem: true },
            { companyId: null },
            { companyId: targetCompanyId }
          ]
        }
      : {};

    const userWhere = targetCompanyId ? { companyId: targetCompanyId } : {};

    const dbRoles = await prisma.role.findMany({
      where: whereClause,
      include: {
        company: {
          select: { id: true, name: true, code: true }
        },
        users: {
          where: userWhere,
          select: { id: true }
        }
      },
      orderBy: { name: 'asc' }
    });

    if (dbRoles && dbRoles.length > 0) {
      const mapped = dbRoles.map(r => {
        let parsedPerms = r.permissions ? (typeof r.permissions === 'string' ? ((r.permissions.startsWith('[') || r.permissions.startsWith('{')) ? JSON.parse(r.permissions) : r.permissions) : r.permissions) : {};
        const isEmptyObj = parsedPerms && typeof parsedPerms === 'object' && !Array.isArray(parsedPerms) && Object.keys(parsedPerms).length === 0;
        if (isEmptyObj || (Array.isArray(parsedPerms) && parsedPerms.length === 0)) {
          const backedUp = getStoredRolePermissions(r.id, r.code);
          if (backedUp) parsedPerms = backedUp;
        }
        return {
          id: r.id,
          name: r.name,
          code: r.code,
          companyId: r.companyId,
          companyName: r.company?.name || null,
          company: r.company || null,
          description: r.description || `Enterprise ${r.name} role`,
          roleType: r.isSystem ? 'System Role' : 'Custom Role',
          userCount: r.users ? r.users.length : 0,
          status: r.active ? 'Active' : 'Inactive',
          active: r.active,
          dateCreated: new Date(r.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          createdBy: r.isSystem ? 'System Setup' : 'Administrator',
          isSystem: Boolean(r.isSystem),
          permissions: parsedPerms
        };
      });
      return res.json({ success: true, roles: mapped, total: mapped.length, availableModules: DEFAULT_PERMISSIONS });
    }
    const filteredMemoryRoles = targetCompanyId
      ? memoryRoles.filter(r => r.isSystem || !r.companyId || r.companyId === targetCompanyId)
      : memoryRoles;
    res.json({
      success: true,
      roles: filteredMemoryRoles,
      total: filteredMemoryRoles.length,
      availableModules: DEFAULT_PERMISSIONS
    });
  } catch (err) {
    console.error('getAdminRoles error:', err);
    res.json({
      success: true,
      roles: memoryRoles,
      total: memoryRoles.length,
      availableModules: DEFAULT_PERMISSIONS
    });
  }
}

const FULL_ROLE_MODULE_ACTIONS = {
  dashboard: ['View', 'Export'],
  assets: ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Export', 'Import'],
  receiving: ['View', 'Receive', 'Tag', 'Print', 'Export', 'Approve'],
  tracking: ['View', 'Locate', 'Configure Geofence', 'Export'],
  discovery: ['View', 'Scan', 'Import', 'Configure'],
  movements: ['View', 'Create', 'Assign', 'Transfer', 'Approve', 'Export'],
  stocktakes: ['View', 'Create Audit', 'Scan Tags', 'Reconcile', 'Approve', 'Export'],
  maintenance: ['View', 'Create', 'Edit', 'Assign', 'Close', 'Approve', 'Export'],
  disposal: ['View', 'Initiate Disposal', 'Approve Disposal', 'Execute', 'Export'],
  reports: ['View', 'Generate', 'Export', 'Schedule'],
  'master-data': ['View', 'Create', 'Edit', 'Delete', 'Duplicate', 'Activate/Deactivate', 'Import', 'Export'],
  administration: ['View', 'Create', 'Edit', 'Delete', 'Administer', 'Export']
};

const FULL_MASTER_DEFAULT_ACTIONS = ['View', 'Create', 'Edit', 'Delete', 'Duplicate', 'Activate/Deactivate', 'Import', 'Export'];
const FULL_MASTER_KEYS = [
  'item-master', 'asset-groups', 'sub-groups', 'categories', 'subcategories',
  'custodians', 'locations', 'location-levels', 'departments', 'cost-centers',
  'suppliers', 'manufacturers', 'brands', 'uom', 'status-codes',
  'disposal-statuses', 'conditions'
];

function buildDefaultFullRolePermissions() {
  const perms = {};
  Object.entries(FULL_ROLE_MODULE_ACTIONS).forEach(([k, acts]) => { perms[k] = [...acts]; });
  FULL_MASTER_KEYS.forEach(k => { perms[`master_data_${k}`] = [...FULL_MASTER_DEFAULT_ACTIONS]; });
  perms.master_data_depreciation = ['View', 'Create', 'Edit', 'Delete', 'Duplicate', 'Activate/Deactivate', 'Export'];
  return perms;
}

export async function createAdminRole(req, res) {
  try {
    const data = req.body;
    if (!data.name || !data.name.trim()) {
      return res.status(400).json({ success: false, error: 'Role name is required' });
    }

    const trimmedName = data.name.trim();
    const userCompanyId = req.tenantCompanyId || req.user?.companyId || null;
    const isPlatformSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';
    const targetCompanyId = (!isPlatformSuperAdmin && userCompanyId)
      ? userCompanyId
      : (data.companyId || userCompanyId || null);

    // Check if a role with this name already exists in this company (or system defaults)
    const allDbRoles = await prisma.role.findMany({
      where: {
        OR: [
          { isSystem: true },
          { companyId: null },
          ...(targetCompanyId ? [{ companyId: targetCompanyId }] : [])
        ]
      },
      select: { id: true, name: true, code: true, companyId: true }
    }).catch(() => []);

    const isDuplicateName = allDbRoles.some(r => r.name.trim().toLowerCase() === trimmedName.toLowerCase()) ||
      (!isSqlServerConnected && memoryRoles.some(r => (!r.companyId || r.companyId === targetCompanyId) && r.name.trim().toLowerCase() === trimmedName.toLowerCase()));

    if (isDuplicateName) {
      return res.status(400).json({ success: false, error: `A role named "${trimmedName}" already exists. Duplicate roles are not allowed.` });
    }

    let generatedCode = data.code ? data.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_') : '';
    if (!generatedCode) {
      generatedCode = 'ROLE_' + trimmedName.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15);
    }

    // Ensure generated code is unique within this company (and global system roles)
    const scopedCodes = await prisma.role.findMany({
      where: {
        OR: [
          { companyId: null },
          ...(targetCompanyId ? [{ companyId: targetCompanyId }] : [])
        ]
      },
      select: { code: true }
    }).catch(() => []);
    let uniqueCode = generatedCode;
    let codeSuffix = 1;
    while (scopedCodes.some(r => r.code === uniqueCode) || (!isSqlServerConnected && memoryRoles.some(r => r.code === uniqueCode))) {
      uniqueCode = `${generatedCode}_${codeSuffix++}`;
    }
    generatedCode = uniqueCode;

    const initialPermissions = data.permissions !== undefined
      ? data.permissions
      : buildDefaultFullRolePermissions();

    const permissionsString = typeof initialPermissions === 'object'
      ? JSON.stringify(initialPermissions)
      : String(initialPermissions);

    const isActive = data.status ? data.status === 'Active' : (data.active !== undefined ? Boolean(data.active) : true);

    let createdDbRole = null;
    try {
      await ensureRolePermissionsColumnMax();
      createdDbRole = await prisma.role.create({
        data: {
          name: trimmedName,
          code: generatedCode,
          companyId: targetCompanyId,
          description: data.description?.trim() || '',
          permissions: permissionsString,
          isSystem: false,
          active: isActive
        },
        include: {
          company: {
            select: { id: true, name: true, code: true }
          }
        }
      });
    } catch (dbErr) {
      console.warn('Prisma role.create error:', dbErr);
      if (dbErr.code === 'P2002') {
        return res.status(400).json({ success: false, error: 'A role with this name or code already exists in database.' });
      }
      throw dbErr;
    }

    const mappedRole = {
      id: createdDbRole.id,
      name: createdDbRole.name,
      code: createdDbRole.code,
      companyId: createdDbRole.companyId,
      companyName: createdDbRole.company?.name || null,
      company: createdDbRole.company || null,
      description: createdDbRole.description || '',
      roleType: 'Custom Role',
      userCount: 0,
      status: createdDbRole.active ? 'Active' : 'Inactive',
      active: createdDbRole.active,
      dateCreated: new Date(createdDbRole.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      createdBy: req.user?.name || 'Administrator',
      isSystem: false,
      permissions: initialPermissions
    };

    saveRolePermsToStore(createdDbRole.id, createdDbRole.code, initialPermissions);
    memoryRoles.unshift(mappedRole);

    return res.status(201).json({
      success: true,
      role: mappedRole,
      message: 'Role created successfully in database'
    });
  } catch (err) {
    console.error('createAdminRole error:', err);
    // Graceful fallback to memory array
    const fallbackRole = {
      id: `ROLE-${Date.now()}`,
      name: req.body.name,
      code: 'ROLE_' + req.body.name.toUpperCase().replace(/[^A-Z0-9]/g, '_'),
      companyId: req.body.companyId || req.tenantCompanyId || req.user?.companyId || null,
      description: req.body.description || '',
      roleType: 'Custom Role',
      userCount: 0,
      status: req.body.status || 'Active',
      active: req.body.status === 'Active',
      dateCreated: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      createdBy: req.user?.name || 'Administrator',
      isSystem: false,
      permissions: req.body.permissions || {}
    };
    memoryRoles.unshift(fallbackRole);
    res.status(201).json({ success: true, role: fallbackRole, message: 'Role created successfully' });
  }
}

export async function updateAdminRole(req, res) {
  try {
    const { id } = req.params;
    const data = req.body;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId || null;
    const isPlatformSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';

    let targetRole = await prisma.role.findFirst({
      where: {
        OR: [
          { id: id },
          ...(tenantCompanyId ? [{ code: id, companyId: tenantCompanyId }, { code: id, companyId: null }] : [{ code: id }])
        ]
      }
    }).catch(() => null);

    if (targetRole) {
      if (!isPlatformSuperAdmin && tenantCompanyId && targetRole.companyId && targetRole.companyId !== tenantCompanyId) {
        return res.status(403).json({ success: false, error: 'Access denied: role belongs to another company.' });
      }
      if (targetRole.isSystem && data.name && data.name.trim() !== targetRole.name) {
        return res.status(400).json({ success: false, error: 'System Role names cannot be renamed.' });
      }

      const updateData = {};
      if (data.name && !targetRole.isSystem) {
        const trimmedUpdateName = data.name.trim();
        const targetCompany = (!isPlatformSuperAdmin && tenantCompanyId)
          ? tenantCompanyId
          : (data.companyId !== undefined ? data.companyId : targetRole.companyId);
        const allDbRoles = await prisma.role.findMany({
          where: {
            id: { not: targetRole.id },
            OR: [
              { isSystem: true },
              { companyId: null },
              ...(targetCompany ? [{ companyId: targetCompany }] : [])
            ]
          },
          select: { id: true, name: true }
        }).catch(() => []);
        const isDuplicate = allDbRoles.some(r => r.name.trim().toLowerCase() === trimmedUpdateName.toLowerCase());
        if (isDuplicate) {
          return res.status(400).json({ success: false, error: `A role named "${trimmedUpdateName}" already exists.` });
        }
        updateData.name = trimmedUpdateName;
      }
      if (data.companyId !== undefined && !targetRole.isSystem && isPlatformSuperAdmin) updateData.companyId = data.companyId || null;
      if (data.description !== undefined) updateData.description = data.description?.trim() || '';
      if (data.status !== undefined) updateData.active = data.status === 'Active';
      if (data.active !== undefined) updateData.active = Boolean(data.active);
      if (data.permissions !== undefined) {
        updateData.permissions = typeof data.permissions === 'object' ? JSON.stringify(data.permissions) : String(data.permissions);
        saveRolePermsToStore(targetRole.id, targetRole.code, data.permissions);
      }

      await ensureRolePermissionsColumnMax();
      const updated = await prisma.role.update({
        where: { id: targetRole.id },
        data: updateData,
        include: {
          company: {
            select: { id: true, name: true, code: true }
          }
        }
      });

      const mapped = {
        id: updated.id,
        name: updated.name,
        code: updated.code,
        companyId: updated.companyId,
        companyName: updated.company?.name || null,
        company: updated.company || null,
        description: updated.description || '',
        roleType: updated.isSystem ? 'System Role' : 'Custom Role',
        userCount: data.userCount || 0,
        status: updated.active ? 'Active' : 'Inactive',
        active: updated.active,
        dateCreated: new Date(updated.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        createdBy: updated.isSystem ? 'System Setup' : 'Administrator',
        isSystem: Boolean(updated.isSystem),
        permissions: data.permissions || (updated.permissions ? JSON.parse(updated.permissions) : {})
      };

      return res.json({ success: true, role: mapped, message: 'Role updated successfully in database' });
    }

    const index = memoryRoles.findIndex(r => r.id === id);
    if (index === -1) return res.status(404).json({ success: false, error: 'Role not found' });

    if (memoryRoles[index].isSystem && req.body.name && req.body.name !== memoryRoles[index].name) {
      return res.status(400).json({ success: false, error: 'System Role names cannot be renamed.' });
    }

    memoryRoles[index] = { ...memoryRoles[index], ...req.body, id };
    res.json({ success: true, role: memoryRoles[index], message: 'Role permissions updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function cloneAdminRole(req, res) {
  try {
    const { id } = req.params;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId || null;
    const isPlatformSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';
    let source = await prisma.role.findFirst({
      where: {
        OR: [
          { id: id },
          ...(tenantCompanyId ? [{ code: id, companyId: tenantCompanyId }, { code: id, companyId: null }] : [{ code: id }])
        ]
      }
    }).catch(() => null);

    if (source) {
      if (!isPlatformSuperAdmin && tenantCompanyId && source.companyId && source.companyId !== tenantCompanyId) {
        return res.status(403).json({ success: false, error: 'Access denied: role belongs to another company.' });
      }
      const targetCompanyId = (!isPlatformSuperAdmin && tenantCompanyId) ? tenantCompanyId : (source.companyId || null);
      const cloneName = `${source.name} (Copy)`;
      const cloneCode = `ROLE_${source.code}_${Date.now().toString().slice(-4)}`.slice(0, 30);

      const cloned = await prisma.role.create({
        data: {
          name: cloneName,
          code: cloneCode,
          companyId: targetCompanyId,
          description: `Cloned from ${source.name}. ${source.description || ''}`,
          permissions: source.permissions || JSON.stringify({}),
          isSystem: false,
          active: true
        },
        include: {
          company: {
            select: { id: true, name: true, code: true }
          }
        }
      });

      const mapped = {
        id: cloned.id,
        name: cloned.name,
        code: cloned.code,
        companyId: cloned.companyId,
        companyName: cloned.company?.name || null,
        company: cloned.company || null,
        description: cloned.description,
        roleType: 'Custom Role',
        userCount: 0,
        status: 'Active',
        active: true,
        dateCreated: new Date(cloned.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        createdBy: req.user?.name || 'Administrator',
        isSystem: false,
        permissions: source.permissions ? JSON.parse(source.permissions) : {}
      };

      memoryRoles.unshift(mapped);
      return res.status(201).json({ success: true, role: mapped, message: 'Role cloned successfully in database' });
    }

    const memSource = memoryRoles.find(r => r.id === id);
    if (!memSource) return res.status(404).json({ success: false, error: 'Source role not found' });

    const clonedMem = {
      id: `ROLE-${String(memoryRoles.length + 1).padStart(3, '0')}`,
      name: `${memSource.name} (Copy)`,
      description: `Cloned from ${memSource.name}. ${memSource.description}`,
      roleType: 'Custom Role',
      userCount: 0,
      status: 'Active',
      active: true,
      dateCreated: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      createdBy: req.user?.name || 'Administrator',
      isSystem: false,
      permissions: JSON.parse(JSON.stringify(memSource.permissions || {}))
    };

    memoryRoles.unshift(clonedMem);
    res.status(201).json({ success: true, role: clonedMem, message: 'Role cloned successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteAdminRole(req, res) {
  try {
    const { id } = req.params;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId || null;
    const isPlatformSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN' || req.user?.role?.code === 'PLATFORM_SUPER_ADMIN';

    const role = await prisma.role.findFirst({
      where: {
        OR: [
          { id: id },
          ...(tenantCompanyId ? [{ code: id, companyId: tenantCompanyId }, { code: id, companyId: null }] : [{ code: id }])
        ]
      },
      include: {
        _count: { select: { users: true } }
      }
    }).catch(() => null);

    if (role) {
      if (!isPlatformSuperAdmin && tenantCompanyId && role.companyId && role.companyId !== tenantCompanyId) {
        return res.status(403).json({ success: false, error: 'Access denied: role belongs to another company.' });
      }
      if (role.isSystem) {
        return res.status(400).json({ success: false, error: 'System roles cannot be deleted.' });
      }

      if (role._count?.users > 0) {
        return res.status(400).json({
          success: false,
          error: `Cannot delete role "${role.name}" because it is currently assigned to ${role._count.users} user(s). Please reassign those users first.`
        });
      }

      await prisma.role.delete({ where: { id: role.id } });
      memoryRoles = memoryRoles.filter(r => r.id !== id && r.id !== role.id);
      return res.json({ success: true, message: 'Role deleted successfully from database' });
    }

    const memRole = memoryRoles.find(r => r.id === id);
    if (!memRole) return res.status(404).json({ success: false, error: 'Role not found' });

    if (memRole.isSystem) {
      return res.status(400).json({ success: false, error: 'System roles cannot be deleted.' });
    }

    if (memRole.userCount > 0) {
      return res.status(400).json({ success: false, error: `Cannot delete role. It is currently assigned to ${memRole.userCount} users.` });
    }

    memoryRoles = memoryRoles.filter(r => r.id !== id);
    res.json({ success: true, message: 'Role deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function assignUsersToRole(req, res) {
  try {
    const { id } = req.params;
    const { userIds } = req.body;

    if (!Array.isArray(userIds)) {
      return res.status(400).json({ success: false, error: 'userIds array is required' });
    }

    const role = await prisma.role.findFirst({
      where: { OR: [{ id: id }, { code: id }] }
    }).catch(() => null);

    if (!role) {
      return res.status(404).json({ success: false, error: 'Role not found' });
    }

    // 1. Assign selected users to this role
    if (userIds.length > 0) {
      await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { roleId: role.id }
      }).catch(err => console.warn('Prisma updateMany assigned error:', err.message));
    }

    const targetCompanyId = req.tenantCompanyId || req.user?.companyId || null;
    const userCompanyWhere = targetCompanyId ? { companyId: targetCompanyId } : {};

    // 2. For users who had this role in THIS company but were unselected, reassign them to Standard User
    const standardRole = await prisma.role.findFirst({
      where: { OR: [{ code: 'STANDARD_USER' }, { name: 'Standard User' }] }
    }).catch(() => null);

    if (standardRole && standardRole.id !== role.id) {
      await prisma.user.updateMany({
        where: {
          roleId: role.id,
          id: { notIn: userIds },
          ...userCompanyWhere
        },
        data: { roleId: standardRole.id }
      }).catch(err => console.warn('Prisma updateMany unassigned error:', err.message));
    }

    // 3. Keep memoryUsers in sync
    memoryUsers = memoryUsers.map(u => {
      if (userIds.includes(u.id)) {
        return { ...u, role: role.name, roleId: role.id };
      }
      if (u.roleId === role.id && !userIds.includes(u.id)) {
        return { ...u, role: standardRole?.name || 'Standard User', roleId: standardRole?.id || '' };
      }
      return u;
    });

    const userCount = await prisma.user.count({
      where: {
        roleId: role.id,
        ...userCompanyWhere
      }
    }).catch(() => userIds.length);

    // Also update role's userCount in memoryRoles
    const memRoleIndex = memoryRoles.findIndex(r => r.id === role.id || r.code === role.code);
    if (memRoleIndex !== -1) {
      memoryRoles[memRoleIndex].userCount = userCount;
    }

    res.json({
      success: true,
      message: `Assigned ${userIds.length} user(s) to role "${role.name}"`,
      roleId: role.id,
      userCount
    });
  } catch (err) {
    console.error('assignUsersToRole error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
}

// ==========================================
// ORGANIZATION HIERARCHY ENDPOINTS
// ==========================================

export async function getCompaniesList(req, res) {
  try {
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    const isSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN';
    const where = (tenantCompanyId && !isSuperAdmin) ? { id: tenantCompanyId } : {};

    const dbCompanies = await prisma.company.findMany({
      where,
      include: { sites: true, departments: true, sections: true },
      orderBy: { name: 'asc' }
    });
    const mapped = dbCompanies.map(c => ({
      id: c.id,
      code: c.code,
      name: c.name,
      currency: c.currency || 'USD',
      region: 'Middle East',
      type: 'Operating Entity',
      businessUnitsCount: 0,
      locationsCount: c.sites ? c.sites.length : 0,
      departmentsCount: c.departments ? c.departments.length : 0,
      status: c.active ? 'Active' : 'Inactive',
      createdOn: new Date(c.createdAt).toLocaleDateString('en-GB')
    }));
    return res.json({ success: true, companies: mapped, total: mapped.length });
  } catch (err) {
    res.json({ success: true, companies: memoryCompanies, total: memoryCompanies.length });
  }
}

export async function getBusinessUnitsList(req, res) {
  try {
    const { companyId = '', search = '', status = '' } = req.query;
    let list = [...memoryBusinessUnits];
    if (companyId) list = list.filter(b => b.companyId === companyId || b.company === companyId);
    if (status && status !== 'All Status') list = list.filter(b => b.status.toLowerCase() === status.toLowerCase());
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(b => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q));
    }
    res.json({ success: true, businessUnits: list, total: list.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getDepartmentsList(req, res) {
  try {
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    const isSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN';
    const where = (tenantCompanyId && !isSuperAdmin) ? { companyId: tenantCompanyId } : {};

    const masterScope = getScopedMasterFilters(req);
    if (masterScope.isRestricted && masterScope.hasOrgScope && masterScope.allowAllDeptsForCompIds.length === 0) {
      where.id = { in: masterScope.departmentIds.length > 0 ? masterScope.departmentIds : ['__no_data_access__'] };
    }

    const dbDepts = await prisma.department.findMany({
      where,
      include: { company: true },
      orderBy: { name: 'asc' }
    });
    const mapped = dbDepts.map(d => ({
      id: d.id,
      code: d.code,
      name: d.name,
      businessUnit: 'Corporate Operations',
      company: d.company?.name || '-',
      companyId: d.companyId,
      departmentHead: 'Unassigned',
      location: '-',
      costCenter: '-',
      status: d.active ? 'Active' : 'Inactive',
      createdOn: new Date(d.createdAt).toLocaleDateString('en-GB'),
      type: 'Operational'
    }));
    return res.json({ success: true, departments: mapped, total: mapped.length });
  } catch (err) {
    res.json({ success: true, departments: memoryDepartments, total: memoryDepartments.length });
  }
}

export async function getLocationsList(req, res) {
  try {
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    const isSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN';
    const where = (tenantCompanyId && !isSuperAdmin) ? { companyId: tenantCompanyId } : {};

    const dbSites = await prisma.site.findMany({
      where,
      include: { company: true, buildings: true },
      orderBy: { name: 'asc' }
    });
    const mapped = dbSites.map(s => ({
      id: s.id,
      code: s.code,
      name: s.name,
      company: s.company?.name || '-',
      companyId: s.companyId,
      businessUnit: 'Corporate Operations',
      city: s.city || '-',
      country: s.country || '-',
      buildingsCount: s.buildings ? s.buildings.length : 0,
      locationType: 'Primary Facility',
      status: s.active ? 'Active' : 'Inactive',
      createdOn: new Date(s.createdAt).toLocaleDateString('en-GB')
    }));
    return res.json({ success: true, locations: mapped, total: mapped.length });
  } catch (err) {
    res.json({ success: true, locations: memoryLocations, total: memoryLocations.length });
  }
}

export async function getCostCentersList(req, res) {
  try {
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    const isSuperAdmin = req.user?.role?.code === 'SUPER_ADMIN';
    const where = (tenantCompanyId && !isSuperAdmin) ? { companyId: tenantCompanyId } : {};

    const masterScope = getScopedMasterFilters(req);
    if (masterScope.isRestricted && masterScope.hasOrgScope && masterScope.allowAllDeptsForCompIds.length === 0) {
      const orSec = [];
      if (masterScope.sectionIds.length > 0) orSec.push({ id: { in: masterScope.sectionIds } });
      if (masterScope.allowAllSectionsForDeptIds.length > 0) orSec.push({ departmentId: { in: masterScope.allowAllSectionsForDeptIds } });
      if (orSec.length === 1) Object.assign(where, orSec[0]);
      else if (orSec.length > 1) where.AND = [{ OR: orSec }];
      else where.id = '__no_data_access__';
    }

    const dbCC = await prisma.section.findMany({
      where,
      include: { company: true },
      orderBy: { code: 'asc' }
    });
    const mapped = dbCC.map(c => ({
      id: c.id,
      code: c.code,
      name: c.name,
      company: c.company?.name || '-',
      companyId: c.companyId,
      businessUnit: 'Corporate Operations',
      department: '-',
      location: '-',
      costCenterType: 'Operational',
      currency: c.company?.currency || 'USD',
      active: c.active !== false,
      status: c.active ? 'Active' : 'Inactive',
      createdOn: new Date(c.createdAt).toLocaleDateString('en-GB')
    }));
    return res.json({ success: true, costCenters: mapped, sections: mapped, total: mapped.length });
  } catch (err) {
    res.json({ success: true, costCenters: memoryCostCenters, total: memoryCostCenters.length });
  }
}

export async function createCompany(req, res) {
  try {
    // Enterprise Licensing Gate: Validate Single vs Multi-Company Allowance
    const licenseCheck = await validateCanAddCompany();
    if (!licenseCheck.allowed) {
      return res.status(403).json({
        success: false,
        code: licenseCheck.code,
        error: licenseCheck.message,
        message: licenseCheck.message
      });
    }

    const data = req.body;
    if (!data.name) return res.status(400).json({ success: false, error: 'Company Name is required' });
    if (!data.code || !data.code.trim()) {
      data.code = await generateAutoCode('company', data.name, memoryCompanies, 'companies');
    }

    let createdCompany = null;
    try {
      createdCompany = await prisma.company.create({
        data: {
          code: data.code.toUpperCase(),
          name: data.name,
          currency: data.currency || 'USD',
          taxId: data.taxId || null,
          address: data.address || null,
          active: data.status !== 'Inactive'
        }
      });
    } catch (dbErr) {
      console.warn('Prisma create company error:', dbErr.message);
    }

    const newCompany = {
      id: createdCompany ? createdCompany.id : `CMP-${String(Date.now()).slice(-6)}`,
      name: data.name,
      code: data.code.toUpperCase(),
      type: data.type || 'Operating',
      region: data.region || 'UAE',
      businessUnitsCount: 0,
      locationsCount: 0,
      status: data.status || 'Active',
      createdOn: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      parentCompany: data.parentCompany || null
    };

    memoryCompanies.unshift(newCompany);
    res.status(201).json({ success: true, company: newCompany, message: 'Company created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function updateCompany(req, res) {
  try {
    const { id } = req.params;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    if (tenantCompanyId && id !== tenantCompanyId && req.user?.role?.code !== 'SUPER_ADMIN') {
      return res.status(403).json({ success: false, error: 'Access denied: cannot modify another company.' });
    }
    const data = req.body;

    try {
      await prisma.company.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code ? data.code.toUpperCase() : undefined,
          active: data.status !== 'Inactive' && data.active !== false
        }
      }).catch(() => null);
    } catch (e) {}

    const index = memoryCompanies.findIndex(c => c.id === id);
    if (index !== -1) {
      memoryCompanies[index] = { ...memoryCompanies[index], ...data };
    }

    res.json({ success: true, company: { id, ...data }, message: 'Company updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteCompany(req, res) {
  try {
    const { id } = req.params;
    const force = req.query.force === 'true';
    const action = req.query.action;

    if (action === 'deactivate') {
      const { deactivateCompany } = await import('./superAdmin.service.js');
      const deactivated = await deactivateCompany(id);
      const index = memoryCompanies.findIndex(c => c.id === id);
      if (index !== -1) memoryCompanies[index].status = 'Inactive';
      return res.json({ success: true, message: 'Company deactivated successfully.', company: deactivated.company });
    }

    const { getCompanyDeletionAudit, deleteCompanyCascade } = await import('./superAdmin.service.js');
    const audit = await getCompanyDeletionAudit(id).catch(() => null);

    if (audit && audit.counts.assets > 0 && !force) {
      return res.status(400).json({
        success: false,
        requiresConfirmation: true,
        linkedCount: audit.counts.assets,
        details: audit.counts,
        message: `Company "${audit.company.name}" has ${audit.counts.assets} active asset(s) and historical transactions. To preserve audit and compliance records, deactivation is recommended. Or pass force=true to purge.`
      });
    }

    const cascadeResult = await deleteCompanyCascade(id, { force });

    const index = memoryCompanies.findIndex(c => c.id === id);
    if (index !== -1) memoryCompanies.splice(index, 1);

    res.json({
      success: true,
      message: 'Company and associated records deleted successfully',
      details: cascadeResult
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createDepartment(req, res) {
  try {
    const data = req.body;
    if (!data.name) return res.status(400).json({ success: false, error: 'Department Name is required' });
    if (!data.code || !data.code.trim()) {
      data.code = await generateAutoCode('department', data.name, memoryDepartments, 'departments');
    }

    let comp = null;
    if (data.companyId || data.company) {
      comp = await prisma.company.findFirst({
        where: { OR: [{ id: data.companyId || '' }, { name: data.company || '' }, { code: data.company || '' }] }
      }).catch(() => null);
    }
    if (!comp) comp = await prisma.company.findFirst().catch(() => null);

    let createdDept = null;
    if (comp) {
      try {
        createdDept = await prisma.department.create({
          data: {
            companyId: comp.id,
            code: data.code.toUpperCase(),
            name: data.name,
            active: data.status !== 'Inactive'
          }
        });
      } catch (dbErr) {
        console.warn('Prisma create department error:', dbErr.message);
      }
    }

    const newDept = {
      id: createdDept ? createdDept.id : `DEP-${String(Date.now()).slice(-6)}`,
      name: data.name,
      code: data.code.toUpperCase(),
      businessUnit: data.businessUnit || 'Corporate Operations',
      company: comp ? comp.name : (data.company || '-'),
      departmentHead: data.departmentHead || 'Unassigned',
      location: data.location || '-',
      costCenter: data.costCenter || '-',
      status: data.status || 'Active',
      createdOn: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      type: data.type || 'Operational'
    };

    memoryDepartments.unshift(newDept);
    res.status(201).json({ success: true, department: newDept, message: 'Department created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function updateDepartment(req, res) {
  try {
    const { id } = req.params;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    if (tenantCompanyId) {
      const dept = await prisma.department.findUnique({ where: { id } }).catch(() => null);
      if (dept && dept.companyId && dept.companyId !== tenantCompanyId) {
        return res.status(403).json({ success: false, error: 'Access denied: department belongs to another company.' });
      }
    }
    const data = req.body;

    try {
      await prisma.department.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code ? data.code.toUpperCase() : undefined,
          active: data.status !== 'Inactive' && data.active !== false
        }
      }).catch(() => null);
    } catch (e) {}

    const index = memoryDepartments.findIndex(d => d.id === id);
    if (index !== -1) {
      memoryDepartments[index] = { ...memoryDepartments[index], ...data };
    }

    res.json({ success: true, department: { id, ...data }, message: 'Department updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteDepartment(req, res) {
  try {
    const { id } = req.params;
    const force = req.query.force === 'true';
    const action = req.query.action;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId || null;

    const existingDept = await prisma.department.findUnique({ where: { id } }).catch(() => null);
    if (tenantCompanyId && existingDept?.companyId && existingDept.companyId !== tenantCompanyId) {
      return res.status(403).json({ success: false, message: 'Access denied: department belongs to another company.' });
    }
    const ownerCompanyId = existingDept?.companyId || tenantCompanyId || null;
    const companyFilter = ownerCompanyId ? { companyId: ownerCompanyId } : {};

    if (action === 'deactivate') {
      await prisma.department.update({ where: { id }, data: { active: false } }).catch(() => null);
      const index = memoryDepartments.findIndex(d => d.id === id);
      if (index !== -1) memoryDepartments[index].status = 'Inactive';
      return res.json({ success: true, message: 'Department marked Inactive.' });
    }

    const assetCount = await prisma.asset.count({ where: { ...companyFilter, departmentId: id } }).catch(() => 0);
    const costCenterCount = await prisma.costCenter.count({ where: { ...companyFilter, departmentId: id } }).catch(() => 0);
    const userCount = await prisma.user.count({ where: { ...companyFilter, departmentId: id } }).catch(() => 0);
    const totalLinked = assetCount + costCenterCount + userCount;

    if (totalLinked > 0 && !force) {
      const parts = [];
      if (assetCount > 0) parts.push(`${assetCount} asset(s)`);
      if (costCenterCount > 0) parts.push(`${costCenterCount} section(s)`);
      if (userCount > 0) parts.push(`${userCount} user(s)`);
      const refStr = parts.length > 0 ? parts.join(', ') : `${totalLinked} record(s)`;
      return res.status(400).json({
        success: false,
        requiresConfirmation: true,
        linkedCount: totalLinked,
        details: {
          assetsCount: assetCount,
          costCentersCount: costCenterCount,
          usersCount: userCount
        },
        message: `This department is currently referenced by ${refStr} and cannot be deleted.`
      });
    }

    if (assetCount > 0 && force) {
      await prisma.asset.updateMany({ where: { ...companyFilter, departmentId: id }, data: { departmentId: null } }).catch(() => null);
    }
    if (costCenterCount > 0 && force) {
      await prisma.costCenter.updateMany({ where: { ...companyFilter, departmentId: id }, data: { departmentId: null } }).catch(() => null);
    }

    try {
      await prisma.department.delete({ where: { id } }).catch(() => null);
    } catch (e) {}

    const index = memoryDepartments.findIndex(d => d.id === id);
    if (index !== -1) memoryDepartments.splice(index, 1);

    res.json({ success: true, message: 'Department deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createLocation(req, res) {
  try {
    const data = req.body;
    if (!data.name) return res.status(400).json({ success: false, error: 'Location Name is required' });
    if (!data.code || !data.code.trim()) {
      data.code = await generateAutoCode('site', data.name, memoryLocations, 'sites');
    }

    let comp = null;
    if (data.companyId || data.company) {
      comp = await prisma.company.findFirst({
        where: { OR: [{ id: data.companyId || '' }, { name: data.company || '' }, { code: data.company || '' }] }
      }).catch(() => null);
    }
    if (!comp) comp = await prisma.company.findFirst().catch(() => null);

    let createdLoc = null;
    if (comp) {
      try {
        createdLoc = await prisma.site.create({
          data: {
            companyId: comp.id,
            code: data.code.toUpperCase(),
            name: data.name,
            city: data.city || null,
            country: data.country || null,
            active: data.status !== 'Inactive'
          }
        });
      } catch (dbErr) {
        console.warn('Prisma create site error:', dbErr.message);
      }
    }

    const newLoc = {
      id: createdLoc ? createdLoc.id : `LOC-${String(Date.now()).slice(-6)}`,
      name: data.name,
      code: data.code.toUpperCase(),
      company: comp ? comp.name : (data.company || '-'),
      businessUnit: data.businessUnit || 'Corporate Operations',
      city: data.city || '-',
      country: data.country || '-',
      locationType: data.locationType || 'Primary Facility',
      status: data.status || 'Active',
      address: data.address || ''
    };

    memoryLocations.unshift(newLoc);
    res.status(201).json({ success: true, location: newLoc, message: 'Location created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function updateLocation(req, res) {
  try {
    const { id } = req.params;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    if (tenantCompanyId) {
      const site = await prisma.site.findUnique({ where: { id } }).catch(() => null);
      if (site && site.companyId && site.companyId !== tenantCompanyId) {
        return res.status(403).json({ success: false, error: 'Access denied: location belongs to another company.' });
      }
    }
    const data = req.body;

    try {
      await prisma.site.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code ? data.code.toUpperCase() : undefined,
          city: data.city || undefined,
          country: data.country || undefined,
          active: data.status !== 'Inactive' && data.active !== false
        }
      }).catch(() => null);
    } catch (e) {}

    const index = memoryLocations.findIndex(l => l.id === id);
    if (index !== -1) {
      memoryLocations[index] = { ...memoryLocations[index], ...data };
    }

    res.json({ success: true, location: { id, ...data }, message: 'Location updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteLocation(req, res) {
  try {
    const { id } = req.params;
    try {
      await prisma.site.delete({ where: { id } }).catch(() => null);
    } catch (e) {}

    const index = memoryLocations.findIndex(l => l.id === id);
    if (index !== -1) memoryLocations.splice(index, 1);

    res.json({ success: true, message: 'Location deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createCostCenter(req, res) {
  try {
    const data = req.body;
    if (!data.name) return res.status(400).json({ success: false, error: 'Section Name is required' });
    if (!data.code || !data.code.trim()) {
      data.code = await generateAutoCode('cost_center', data.name, memoryCostCenters, 'cost_centers');
    }

    let comp = null;
    if (data.companyId || data.company) {
      comp = await prisma.company.findFirst({
        where: { OR: [{ id: data.companyId || '' }, { name: data.company || '' }, { code: data.company || '' }] }
      }).catch(() => null);
    }
    if (!comp) comp = await prisma.company.findFirst().catch(() => null);

    let createdCC = null;
    if (comp) {
      try {
        createdCC = await prisma.costCenter.create({
          data: {
            companyId: comp.id,
            code: data.code.toUpperCase(),
            name: data.name,
            active: data.status !== 'Inactive'
          }
        });
      } catch (dbErr) {
        console.warn('Prisma create cost center error:', dbErr.message);
      }
    }

    const newCC = {
      id: createdCC ? createdCC.id : `CC-${String(Date.now()).slice(-6)}`,
      code: data.code.toUpperCase(),
      name: data.name,
      company: comp ? comp.name : (data.company || '-'),
      businessUnit: data.businessUnit || 'Corporate Operations',
      department: data.department || '-',
      location: data.location || '-',
      costCenterType: data.costCenterType || 'Operational',
      currency: comp?.currency || data.currency || 'USD',
      status: data.status || 'Active'
    };

    memoryCostCenters.unshift(newCC);
    res.status(201).json({ success: true, costCenter: newCC, message: 'Section created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function updateCostCenter(req, res) {
  try {
    const { id } = req.params;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId;
    if (tenantCompanyId) {
      const cc = await prisma.costCenter.findUnique({ where: { id } }).catch(() => null);
      if (cc && cc.companyId && cc.companyId !== tenantCompanyId) {
        return res.status(403).json({ success: false, error: 'Access denied: section belongs to another company.' });
      }
    }
    const data = req.body;

    try {
      await prisma.costCenter.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code ? data.code.toUpperCase() : undefined,
          active: data.status !== 'Inactive' && data.active !== false
        }
      }).catch(() => null);
    } catch (e) {}

    const index = memoryCostCenters.findIndex(c => c.id === id);
    if (index !== -1) {
      memoryCostCenters[index] = { ...memoryCostCenters[index], ...data };
    }

    res.json({ success: true, costCenter: { id, ...data }, message: 'Section updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteCostCenter(req, res) {
  try {
    const { id } = req.params;
    const force = req.query.force === 'true';
    const action = req.query.action;
    const tenantCompanyId = req.tenantCompanyId || req.user?.companyId || null;

    const existingCc = await prisma.costCenter.findUnique({ where: { id } }).catch(() => null);
    if (tenantCompanyId && existingCc?.companyId && existingCc.companyId !== tenantCompanyId) {
      return res.status(403).json({ success: false, message: 'Access denied: section belongs to another company.' });
    }
    const ownerCompanyId = existingCc?.companyId || tenantCompanyId || null;
    const companyFilter = ownerCompanyId ? { companyId: ownerCompanyId } : {};

    if (action === 'deactivate') {
      await prisma.costCenter.update({ where: { id }, data: { active: false } }).catch(() => null);
      const index = memoryCostCenters.findIndex(c => c.id === id);
      if (index !== -1) memoryCostCenters[index].status = 'Inactive';
      return res.json({ success: true, message: 'Section marked Inactive.' });
    }

    const assetCount = await prisma.asset.count({ where: { ...companyFilter, costCenterId: id } }).catch(() => 0);
    const userCount = await prisma.user.count({ where: { ...companyFilter, costCenterId: id } }).catch(() => 0);
    const totalLinked = assetCount + userCount;

    if (totalLinked > 0 && !force) {
      const parts = [];
      if (assetCount > 0) parts.push(`${assetCount} asset(s)`);
      if (userCount > 0) parts.push(`${userCount} user(s)`);
      const refStr = parts.length > 0 ? parts.join(', ') : `${totalLinked} record(s)`;
      return res.status(400).json({
        success: false,
        requiresConfirmation: true,
        linkedCount: totalLinked,
        details: {
          assetsCount: assetCount,
          usersCount: userCount
        },
        message: `This section is currently referenced by ${refStr} and cannot be deleted.`
      });
    }

    if (assetCount > 0 && force) {
      await prisma.asset.updateMany({ where: { ...companyFilter, costCenterId: id }, data: { costCenterId: null } }).catch(() => null);
    }

    try {
      await prisma.costCenter.delete({ where: { id } }).catch(() => null);
    } catch (e) {}

    const index = memoryCostCenters.findIndex(c => c.id === id);
    if (index !== -1) memoryCostCenters.splice(index, 1);

    res.json({ success: true, message: 'Section deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createBusinessUnit(req, res) {
  try {
    const data = req.body;
    if (!data.name) return res.status(400).json({ success: false, error: 'Business Unit Name is required' });
    if (!data.code || !data.code.trim()) {
      data.code = await generateAutoCode('business_unit', data.name, memoryBusinessUnits);
    }

    const newUnit = {
      id: `BU-${String(Date.now()).slice(-6)}`,
      name: data.name,
      code: data.code.toUpperCase(),
      company: data.company || '-',
      parentUnit: data.parentUnit || '-',
      type: data.type || 'Operations',
      status: data.status || 'Active',
      description: data.description || ''
    };

    memoryBusinessUnits.unshift(newUnit);
    res.status(201).json({ success: true, businessUnit: newUnit, message: 'Business Unit created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function updateBusinessUnit(req, res) {
  try {
    const { id } = req.params;
    const data = req.body;
    const index = memoryBusinessUnits.findIndex(b => b.id === id);
    if (index !== -1) {
      memoryBusinessUnits[index] = { ...memoryBusinessUnits[index], ...data };
    }
    res.json({ success: true, businessUnit: { id, ...data }, message: 'Business Unit updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteBusinessUnit(req, res) {
  try {
    const { id } = req.params;
    const index = memoryBusinessUnits.findIndex(b => b.id === id);
    if (index !== -1) memoryBusinessUnits.splice(index, 1);
    res.json({ success: true, message: 'Business Unit deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}