import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../../config/prisma.js';
import { isSqlServerConnected } from '../../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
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

  const taxonomyScopes = Array.isArray(raw.taxonomyScopes)
    ? raw.taxonomyScopes
        .filter(s => s && (s.assetGroupId || s.assetSubGroupId || s.categoryId || s.subCategoryId))
        .map(s => ({
          assetGroupId: s.assetGroupId || null,
          assetSubGroupId: s.assetSubGroupId || null,
          categoryId: s.categoryId || null,
          subCategoryId: s.subCategoryId || null
        }))
    : [];

  const moduleScopes = (raw.moduleScopes && typeof raw.moduleScopes === 'object' && !Array.isArray(raw.moduleScopes))
    ? raw.moduleScopes
    : null;

  let masterScopes = null;
  if (raw.masterScopes && typeof raw.masterScopes === 'object' && !Array.isArray(raw.masterScopes)) {
    masterScopes = {};
    Object.entries(raw.masterScopes).forEach(([k, val]) => {
      if (Array.isArray(val)) {
        masterScopes[k] = val;
      }
    });
  }

  return {
    allAccess: Boolean(raw.allAccess),
    scopes,
    taxonomyScopes,
    companyIds: Array.isArray(raw.companyIds) ? raw.companyIds : [],
    departmentIds: Array.isArray(raw.departmentIds) ? raw.departmentIds : [],
    sectionIds: Array.isArray(raw.sectionIds) ? raw.sectionIds : [],
    assetGroupIds: Array.isArray(raw.assetGroupIds) ? raw.assetGroupIds : [],
    assetSubGroupIds: Array.isArray(raw.assetSubGroupIds) ? raw.assetSubGroupIds : [],
    categoryIds: Array.isArray(raw.categoryIds) ? raw.categoryIds : [],
    subCategoryIds: Array.isArray(raw.subCategoryIds) ? raw.subCategoryIds : [],
    assetIds: Array.isArray(raw.assetIds) ? raw.assetIds : [],
    assetRestricted: Boolean(raw.assetRestricted),
    siteIds: Array.isArray(raw.siteIds) ? raw.siteIds : [],
    siteRestricted: Boolean(raw.siteRestricted),
    locationLevelIds: Array.isArray(raw.locationLevelIds) ? raw.locationLevelIds : [],
    masterScopes,
    moduleScopes,
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

function readJsonStoreSafe(filename) {
  try {
    const filePath = path.join(DATA_DIR, filename);
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (_) {}
  return [];
}

/**
 * Fetch comprehensive hierarchical & master/operational structure for Data Rights:
 * 1) Companies -> Departments -> Sections
 * 2) Asset Groups -> Sub-Groups -> Categories -> Sub-Categories
 * 3) Assets (with category, subCategory/assetClassId, department, section, site, custodian, manufacturer, parentAssetId)
 * 4) Locations (Sites + Location Levels 1-4)
 * 5) Master Data catalogs (Custodians, Item Masters, Suppliers, Manufacturers, Brands, UOM, Conditions, Disposal Statuses, Status Codes, Depreciation Policies)
 * 6) Operational items (Receipts, RTLS Readers, Stocktake Campaigns, Work Orders, Workflows)
 */
export async function getHierarchyData({ tenantCompanyId = null, isPlatformSuperAdmin = false, fallbackCompany = null } = {}) {
  let companies = [];
  let assetGroups = [];
  let assets = [];
  let locations = [];
  let subCategories = [];
  let locationLevels = { level1: [], level2: [], level3: [], level4: [] };
  let custodians = [];
  let manufacturers = [];
  let brands = [];
  let suppliers = [];
  let itemMasters = [];
  let uoms = [];
  let conditions = [];
  let disposalStatuses = [];
  const statusCodes = [];
  let depreciationPolicies = [];
  let operational = { receipts: [], rtlsReaders: [], campaigns: [], workOrders: [], workflows: [] };

  const safeComp = (!isPlatformSuperAdmin && tenantCompanyId)
    ? String(tenantCompanyId).replace(/'/g, "''")
    : null;

  if (isSqlServerConnected) {
    try {
      const companyWhere = safeComp ? { id: tenantCompanyId } : { active: true };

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

      const assetGroupWhere = safeComp ? { active: true, companyId: tenantCompanyId } : { active: true };
      const strictCompanyWhere = safeComp ? { active: true, companyId: tenantCompanyId } : { active: true };

      const rawCompanyOrNullFilter = safeComp
        ? `(companyId = '${safeComp}' OR companyId IS NULL)`
        : '1=1';
      const rawStrictCompanyFilter = safeComp
        ? `companyId = '${safeComp}'`
        : '1=1';

      const [
        dbAssetGroups,
        dbSubCategories,
        dbAssets,
        dbSites,
        dbEmployees,
        dbManufacturers,
        dbBrandsRaw,
        dbSuppliersRaw,
        dbItemMastersRaw,
        dbUomsRaw,
        dbConditionsRaw,
        dbDisposalStatusesRaw,
        dbLoc1Raw,
        dbLoc2Raw,
        dbLoc3Raw,
        dbLoc4Raw,
        dbReceipts,
        dbRtlsReaders,
        dbCampaigns,
        dbWorkOrders,
        dbWorkflows
      ] = await Promise.all([
        prisma.assetGroup.findMany({
          where: assetGroupWhere,
          include: {
            assetSubGroups: {
              where: { active: true },
              include: {
                categories: {
                  where: { active: true },
                  orderBy: { name: 'asc' }
                }
              },
              orderBy: { name: 'asc' }
            }
          },
          orderBy: { name: 'asc' }
        }).catch(() => []),
        prisma.$queryRawUnsafe(`
          SELECT id, code, name, categoryId, assetSubGroupId, assetGroupId, companyId, lifeInMonths, minCapitalizationValue, active
          FROM sub_categories
          WHERE ${rawCompanyOrNullFilter} AND (active = 1 OR active IS NULL)
          ORDER BY name ASC
        `).catch(() => prisma.subCategory.findMany({ where: safeComp ? { active: true, OR: [{ companyId: tenantCompanyId }, { companyId: null }] } : { active: true }, orderBy: { name: 'asc' } }).catch(() => [])),
        prisma.asset.findMany({
          where: safeComp ? { companyId: tenantCompanyId } : {},
          select: {
            id: true,
            assetId: true,
            description: true,
            tagNumber: true,
            companyId: true,
            categoryId: true,
            assetClassId: true,
            manufacturerId: true,
            modelId: true,
            custodianId: true,
            condition: true,
            lifecycleStatus: true,
            supplierName: true,
            departmentId: true,
            costCenterId: true,
            siteId: true,
            parentAssetId: true,
            category: {
              select: {
                id: true,
                name: true,
                assetSubGroupId: true,
                assetSubGroup: { select: { id: true, assetGroupId: true } }
              }
            }
          },
          orderBy: { assetId: 'asc' },
          take: 1000
        }).catch(err => {
          console.warn('[DataRights] Asset query skipped:', err.message);
          return [];
        }),
        prisma.site.findMany({
          where: strictCompanyWhere,
          select: {
            id: true,
            code: true,
            name: true,
            level: true,
            parentLocation: true,
            fullPath: true,
            companyId: true
          },
          orderBy: { name: 'asc' }
        }).catch(() => []),
        prisma.employee.findMany({
          where: strictCompanyWhere,
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
            departmentId: true,
            costCenterId: true,
            location: true,
            custodianType: true,
            companyId: true
          },
          orderBy: { fullName: 'asc' },
          take: 500
        }).catch(() => []),
        prisma.manufacturer.findMany({
          where: strictCompanyWhere,
          select: { id: true, name: true, supportContact: true, website: true, companyId: true },
          orderBy: { name: 'asc' }
        }).catch(() => []),
        prisma.$queryRawUnsafe(`
          SELECT id, code, name, manufacturerId, manufacturerName, description, active, companyId
          FROM brands
          WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL)
          ORDER BY name ASC
        `).catch(() => []),
        prisma.$queryRawUnsafe(`
          SELECT id, providerCode as code, providerName as name, primaryContact, email, status, companyId
          FROM service_providers
          WHERE ${rawStrictCompanyFilter} AND (status IN ('ACTIVE', 'DRAFT') OR status IS NULL)
          ORDER BY providerName ASC
        `).catch(() => []),
        prisma.$queryRawUnsafe(`
          SELECT id, itemCode, itemName, assetGroupId, assetSubGroupId, categoryId, subCategoryId, manufacturerId, brandId, model, uom, companyId, active
          FROM item_masters
          WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL)
          ORDER BY itemCode ASC
        `).catch(() => []),
        prisma.$queryRawUnsafe(`
          SELECT id, code, name, symbol, category, companyId, active
          FROM units_of_measure
          WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL)
          ORDER BY name ASC
        `).catch(() => []),
        prisma.$queryRawUnsafe(`
          SELECT id, code, name, description, companyId, active
          FROM asset_conditions
          WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL)
          ORDER BY name ASC
        `).catch(() => []),
        prisma.$queryRawUnsafe(`
          SELECT id, code, name, description, companyId, active
          FROM disposal_statuses
          WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL)
          ORDER BY name ASC
        `).catch(() => []),
        prisma.$queryRawUnsafe(`SELECT id, code, name, description, companyId FROM location_level_1 WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL) ORDER BY name ASC`).catch(() => []),
        prisma.$queryRawUnsafe(`SELECT id, code, name, description, companyId FROM location_level_2 WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL) ORDER BY name ASC`).catch(() => []),
        prisma.$queryRawUnsafe(`SELECT id, code, name, description, companyId FROM location_level_3 WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL) ORDER BY name ASC`).catch(() => []),
        prisma.$queryRawUnsafe(`SELECT id, code, name, description, companyId FROM location_level_4 WHERE ${rawStrictCompanyFilter} AND (active = 1 OR active IS NULL) ORDER BY name ASC`).catch(() => []),
        prisma.receipt.findMany({
          where: safeComp ? { companyId: tenantCompanyId } : {},
          select: { id: true, receiptNumber: true, poNumber: true, vendorName: true, siteId: true, status: true },
          orderBy: { createdAt: 'desc' },
          take: 200
        }).catch(() => []),
        prisma.rtlsReader.findMany({
          select: { id: true, readerIdentifier: true, name: true, siteId: true, status: true },
          orderBy: { name: 'asc' },
          take: 200
        }).catch(() => []),
        prisma.stocktakeCampaign.findMany({
          where: safeComp ? { companyId: tenantCompanyId } : {},
          select: { id: true, campaignNumber: true, title: true, siteId: true, categoryId: true, status: true },
          orderBy: { createdAt: 'desc' },
          take: 200
        }).catch(() => []),
        prisma.maintenanceWorkOrder.findMany({
          where: safeComp ? { asset: { companyId: tenantCompanyId } } : {},
          select: { id: true, workOrderNumber: true, description: true, workType: true, status: true, assetId: true },
          orderBy: { createdAt: 'desc' },
          take: 200
        }).catch(() => []),
        prisma.workflowDefinition.findMany({
          where: { active: true },
          select: { id: true, name: true, transactionType: true },
          orderBy: { name: 'asc' }
        }).catch(() => [])
      ]);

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

      const companyCatIds = new Set();
      (dbAssetGroups || []).forEach(g => {
        (g.assetSubGroups || []).forEach(sg => {
          (sg.categories || []).forEach(cat => {
            if (cat?.id) companyCatIds.add(cat.id);
          });
        });
      });

      // Map SubCategories cleanly (only company-owned or attached to this company's Asset Group categories)
      subCategories = (dbSubCategories || [])
        .filter(sc => !safeComp || sc.companyId === tenantCompanyId || (!sc.companyId && sc.categoryId && companyCatIds.has(sc.categoryId)))
        .map(sc => ({
          id: sc.id,
          code: sc.code,
          name: sc.name,
          categoryId: sc.categoryId || null,
          subGroupId: sc.assetSubGroupId || null,
          groupId: sc.assetGroupId || null,
          companyId: sc.companyId || (sc.categoryId && companyCatIds.has(sc.categoryId) ? (tenantCompanyId || null) : null),
          lifeInMonths: sc.lifeInMonths || 60
        }));

      const subsByCatId = new Map();
      subCategories.forEach(sc => {
        if (sc.categoryId) {
          if (!subsByCatId.has(sc.categoryId)) subsByCatId.set(sc.categoryId, []);
          subsByCatId.get(sc.categoryId).push(sc);
        }
      });

      const depPoliciesMap = new Map();

      assetGroups = dbAssetGroups.map(g => ({
        id: g.id,
        code: g.code,
        name: g.name,
        companyId: g.companyId || null,
        subGroups: (g.assetSubGroups || []).map(sg => ({
          id: sg.id,
          code: sg.code,
          name: sg.name,
          groupId: g.id,
          categories: (sg.categories || []).map(cat => {
            depPoliciesMap.set(cat.id, {
              id: cat.id,
              code: cat.code,
              name: `${cat.name} Policy`,
              categoryName: cat.name,
              companyId: cat.companyId || g.companyId || tenantCompanyId || null,
              method: cat.depreciationMethod || 'STRAIGHT_LINE',
              usefulLifeMonths: cat.defaultUsefulLifeMonths || 60
            });
            return {
              id: cat.id,
              code: cat.code,
              name: cat.name,
              subGroupId: sg.id,
              groupId: g.id,
              subCategories: (subsByCatId.get(cat.id) || []).map(sc => ({
                id: sc.id,
                code: sc.code,
                name: sc.name,
                categoryId: cat.id,
                subGroupId: sg.id,
                groupId: g.id
              }))
            };
          })
        }))
      }));

      assets = dbAssets.map(a => ({
        id: a.id,
        assetId: a.assetId,
        description: a.description,
        tagNumber: a.tagNumber || '',
        companyId: a.companyId,
        categoryId: a.categoryId,
        subCategoryId: a.assetClassId || null,
        subGroupId: a.category?.assetSubGroupId || null,
        groupId: a.category?.assetSubGroup?.assetGroupId || null,
        manufacturerId: a.manufacturerId || null,
        modelId: a.modelId || null,
        custodianId: a.custodianId || null,
        condition: a.condition || 'NEW',
        lifecycleStatus: a.lifecycleStatus || 'ACTIVE',
        supplierName: a.supplierName || null,
        departmentId: a.departmentId || null,
        sectionId: a.costCenterId || null,
        siteId: a.siteId || null,
        parentAssetId: a.parentAssetId || null
      }));

      locations = dbSites.map(s => ({
        id: s.id,
        code: s.code,
        name: s.name,
        level: s.level || 'Level 1',
        parentLocation: s.parentLocation || null,
        fullPath: s.fullPath || s.name,
        companyId: s.companyId
      }));

      const mergeWithFile = (dbArr, filename, mapper) => {
        const seen = new Set((dbArr || []).map(x => x.id));
        const fileRows = readJsonStoreSafe(filename)
          .filter(x => (!safeComp || x.companyId === tenantCompanyId) && x.active !== false)
          .map(mapper)
          .filter(x => x && x.id && !seen.has(x.id));
        return [...(dbArr || []), ...fileRows];
      };

      locationLevels = {
        level1: mergeWithFile((dbLoc1Raw || []).map(l => ({ id: l.id, code: l.code, name: l.name, level: 1, companyId: l.companyId || null })), 'location_level_1.json', l => ({ id: l.id, code: l.code, name: l.name, level: 1, companyId: l.companyId || null })),
        level2: mergeWithFile((dbLoc2Raw || []).map(l => ({ id: l.id, code: l.code, name: l.name, level: 2, companyId: l.companyId || null })), 'location_level_2.json', l => ({ id: l.id, code: l.code, name: l.name, level: 2, companyId: l.companyId || null })),
        level3: mergeWithFile((dbLoc3Raw || []).map(l => ({ id: l.id, code: l.code, name: l.name, level: 3, companyId: l.companyId || null })), 'location_level_3.json', l => ({ id: l.id, code: l.code, name: l.name, level: 3, companyId: l.companyId || null })),
        level4: mergeWithFile((dbLoc4Raw || []).map(l => ({ id: l.id, code: l.code, name: l.name, level: 4, companyId: l.companyId || null })), 'location_level_4.json', l => ({ id: l.id, code: l.code, name: l.name, level: 4, companyId: l.companyId || null }))
      };

      custodians = (dbEmployees || []).map(e => ({
        id: e.id,
        code: e.employeeCode,
        name: e.fullName || e.employeeCode,
        email: e.email || '',
        custodianType: e.custodianType || 'Internal',
        departmentId: e.departmentId || null,
        sectionId: e.costCenterId || null,
        location: e.location || '',
        companyId: e.companyId
      }));

      manufacturers = mergeWithFile(
        (dbManufacturers || []).map(m => ({
          id: m.id,
          code: `MFG-${(m.name || '').substring(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
          name: m.name,
          companyId: m.companyId || null
        })),
        'manufacturers.json',
        m => ({
          id: m.id,
          code: m.code || `MFG-${(m.name || '').substring(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
          name: m.name,
          companyId: m.companyId || null
        })
      );

      brands = mergeWithFile(
        (dbBrandsRaw || []).map(b => ({
          id: b.id,
          code: b.code,
          name: b.name,
          manufacturerId: b.manufacturerId || null,
          manufacturerName: b.manufacturerName || '',
          companyId: b.companyId || null
        })),
        'brands.json',
        b => ({
          id: b.id,
          code: b.code,
          name: b.name,
          manufacturerId: b.manufacturerId || null,
          manufacturerName: b.manufacturerName || '',
          companyId: b.companyId || null
        })
      );

      suppliers = mergeWithFile(
        (dbSuppliersRaw || []).map(s => ({
          id: s.id,
          code: s.code || s.id,
          name: s.name,
          contact: s.primaryContact || '',
          email: s.email || '',
          companyId: s.companyId || null
        })),
        'suppliers.json',
        s => ({
          id: s.id,
          code: s.code || s.id,
          name: s.providerName || s.name,
          contact: s.contact || '',
          email: s.email || '',
          companyId: s.companyId || null
        })
      );

      itemMasters = mergeWithFile(
        (dbItemMastersRaw || []).map(i => ({
          id: i.id,
          code: i.itemCode,
          name: i.itemName,
          categoryId: i.categoryId || null,
          subCategoryId: i.subCategoryId || null,
          manufacturerId: i.manufacturerId || null,
          brandId: i.brandId || null,
          uom: i.uom || 'Each',
          companyId: i.companyId || null
        })),
        'item_masters.json',
        i => ({
          id: i.id,
          code: i.itemCode || i.code,
          name: i.itemName || i.name,
          categoryId: i.categoryId || null,
          subCategoryId: i.subCategoryId || null,
          manufacturerId: i.manufacturerId || null,
          brandId: i.brandId || null,
          uom: i.uom || 'Each',
          companyId: i.companyId || null
        })
      );

      uoms = mergeWithFile(
        (dbUomsRaw || []).map(u => ({
          id: u.id,
          code: u.code,
          name: u.symbol ? `${u.name} (${u.symbol})` : u.name,
          category: u.category || 'Discrete',
          companyId: u.companyId || null
        })),
        'uoms.json',
        u => ({
          id: u.id,
          code: u.code,
          name: u.symbol ? `${u.name} (${u.symbol})` : u.name,
          category: u.category || 'Discrete',
          companyId: u.companyId || null
        })
      );

      conditions = mergeWithFile(
        (dbConditionsRaw || []).map(c => ({
          id: c.id,
          code: c.code,
          name: c.name,
          description: c.description || '',
          companyId: c.companyId || null
        })),
        'asset_conditions.json',
        c => ({
          id: c.id,
          code: c.code,
          name: c.name,
          description: c.description || '',
          companyId: c.companyId || null
        })
      );

      disposalStatuses = mergeWithFile(
        (dbDisposalStatusesRaw || []).map(d => ({
          id: d.id,
          code: d.code,
          name: d.name,
          description: d.description || '',
          companyId: d.companyId || null
        })),
        'disposal_statuses.json',
        d => ({
          id: d.id,
          code: d.code,
          name: d.name,
          description: d.description || '',
          companyId: d.companyId || null
        })
      );

      depreciationPolicies = Array.from(depPoliciesMap.values());

      const companySiteIds = new Set(locations.map(l => l.id));
      operational = {
        receipts: (dbReceipts || []).map(r => ({
          id: r.id,
          code: r.receiptNumber,
          name: `PO ${r.poNumber} - ${r.vendorName}`,
          siteId: r.siteId,
          status: r.status
        })),
        rtlsReaders: (dbRtlsReaders || [])
          .filter(rr => !safeComp || companySiteIds.has(rr.siteId))
          .map(rr => ({
            id: rr.id,
            code: rr.readerIdentifier,
            name: rr.name,
            siteId: rr.siteId,
            status: rr.status
          })),
        campaigns: (dbCampaigns || []).map(c => ({
          id: c.id,
          code: c.campaignNumber,
          name: c.title,
          siteId: c.siteId,
          status: c.status
        })),
        workOrders: (dbWorkOrders || []).map(wo => ({
          id: wo.id,
          code: wo.workOrderNumber,
          name: wo.description,
          status: wo.status,
          assetId: wo.assetId
        })),
        workflows: (dbWorkflows || []).map(wf => ({
          id: wf.id,
          code: wf.transactionType,
          name: wf.name
        }))
      };

      return {
        companies,
        assetGroups,
        subCategories,
        assets,
        locations,
        locationLevels,
        custodians,
        manufacturers,
        brands,
        suppliers,
        itemMasters,
        uoms,
        conditions,
        disposalStatuses,
        statusCodes,
        depreciationPolicies,
        operational
      };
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

  subCategories = readJsonStoreSafe('sub_categories.json').filter(s => !tenantCompanyId || !s.companyId || s.companyId === tenantCompanyId);
  if (subCategories.length === 0) {
    subCategories = [
      { id: 'scat-001', code: 'SUB-ULTRABOOK', name: 'Ultrabooks & Business Laptops', categoryId: 'cat-001', subGroupId: 'sub-001', groupId: 'grp-001', companyId: compId },
      { id: 'scat-002', code: 'SUB-WKSTN', name: 'Workstation Towers', categoryId: 'cat-002', subGroupId: 'sub-001', groupId: 'grp-001', companyId: compId },
      { id: 'scat-003', code: 'SUB-2U-SRV', name: '2U Rackmount Servers', categoryId: 'cat-003', subGroupId: 'sub-002', groupId: 'grp-001', companyId: compId },
      { id: 'scat-004', code: 'SUB-EXEC-CHR', name: 'Executive Mesh Chairs', categoryId: 'cat-004', subGroupId: 'sub-004', groupId: 'grp-002', companyId: compId }
    ];
  }

  const subsByCatId = new Map();
  subCategories.forEach(sc => {
    if (sc.categoryId) {
      if (!subsByCatId.has(sc.categoryId)) subsByCatId.set(sc.categoryId, []);
      subsByCatId.get(sc.categoryId).push(sc);
    }
  });

  assetGroups = [
    {
      id: 'grp-001',
      code: 'IT-EQUIP',
      name: 'Information Technology Equipment',
      companyId: compId,
      subGroups: [
        {
          id: 'sub-001',
          code: 'IT-LAP',
          name: 'Laptops & Workstations',
          groupId: 'grp-001',
          categories: [
            { id: 'cat-001', code: 'CAT-LAP', name: 'Laptops', subGroupId: 'sub-001', groupId: 'grp-001', subCategories: subsByCatId.get('cat-001') || [] },
            { id: 'cat-002', code: 'CAT-DSK', name: 'Desktops', subGroupId: 'sub-001', groupId: 'grp-001', subCategories: subsByCatId.get('cat-002') || [] }
          ]
        },
        {
          id: 'sub-002',
          code: 'IT-SRV',
          name: 'Servers & Storage',
          groupId: 'grp-001',
          categories: [
            { id: 'cat-003', code: 'CAT-SRV', name: 'Rack Servers', subGroupId: 'sub-002', groupId: 'grp-001', subCategories: subsByCatId.get('cat-003') || [] }
          ]
        }
      ]
    },
    {
      id: 'grp-002',
      code: 'OFF-FURN',
      name: 'Office Furniture & Fixtures',
      companyId: compId,
      subGroups: [
        {
          id: 'sub-004',
          code: 'FURN-DESK',
          name: 'Desks & Chairs',
          groupId: 'grp-002',
          categories: [
            { id: 'cat-004', code: 'CAT-CHR', name: 'Ergonomic Chairs', subGroupId: 'sub-004', groupId: 'grp-002', subCategories: subsByCatId.get('cat-004') || [] }
          ]
        }
      ]
    }
  ];

  assets = [
    { id: 'ast-001', assetId: 'AST-1001', description: 'Dell Latitude 5440', tagNumber: 'TAG-1001', companyId: compId, categoryId: 'cat-001', subCategoryId: 'scat-001', subGroupId: 'sub-001', groupId: 'grp-001', manufacturerId: 'mfg-001', custodianId: 'emp-001', condition: 'NEW', lifecycleStatus: 'ACTIVE', departmentId: 'dept-003', sectionId: 'sec-006', siteId: 'site-001', parentAssetId: null },
    { id: 'ast-002', assetId: 'AST-1002', description: 'Dell Dock WD19S', tagNumber: 'TAG-1002', companyId: compId, categoryId: 'cat-001', subCategoryId: 'scat-001', subGroupId: 'sub-001', groupId: 'grp-001', manufacturerId: 'mfg-001', custodianId: 'emp-001', condition: 'NEW', lifecycleStatus: 'ACTIVE', departmentId: 'dept-003', sectionId: 'sec-006', siteId: 'site-001', parentAssetId: 'ast-001' },
    { id: 'ast-003', assetId: 'AST-1003', description: 'Ergonomic Task Chair', tagNumber: 'TAG-1003', companyId: compId, categoryId: 'cat-004', subCategoryId: 'scat-004', subGroupId: 'sub-004', groupId: 'grp-002', manufacturerId: 'mfg-002', custodianId: 'emp-002', condition: 'GOOD', lifecycleStatus: 'ACTIVE', departmentId: 'dept-004', sectionId: 'sec-009', siteId: 'site-001', parentAssetId: null }
  ];

  locations = [
    { id: 'site-001', code: 'LOC-HQ', name: 'Global HQ Campus', level: 'Level 1', parentLocation: null, fullPath: 'Global HQ Campus', companyId: compId },
    { id: 'site-002', code: 'LOC-BLD-A', name: 'Building A', level: 'Level 2', parentLocation: 'Global HQ Campus', fullPath: 'Global HQ Campus > Building A', companyId: compId }
  ];

  locationLevels = {
    level1: readJsonStoreSafe('location_level_1.json').filter(l => !tenantCompanyId || !l.companyId || l.companyId === tenantCompanyId),
    level2: readJsonStoreSafe('location_level_2.json').filter(l => !tenantCompanyId || !l.companyId || l.companyId === tenantCompanyId),
    level3: readJsonStoreSafe('location_level_3.json').filter(l => !tenantCompanyId || !l.companyId || l.companyId === tenantCompanyId),
    level4: readJsonStoreSafe('location_level_4.json').filter(l => !tenantCompanyId || !l.companyId || l.companyId === tenantCompanyId)
  };
  if (locationLevels.level1.length === 0) locationLevels.level1 = [{ id: 'll1-001', code: 'CAMPUS-HQ', name: 'Global HQ Campus', level: 1, companyId: compId }];
  if (locationLevels.level2.length === 0) locationLevels.level2 = [{ id: 'll2-001', code: 'BLDG-A', name: 'Building A', level: 2, companyId: compId }];
  if (locationLevels.level3.length === 0) locationLevels.level3 = [{ id: 'll3-001', code: 'FLR-01', name: 'Floor 1', level: 3, companyId: compId }];
  if (locationLevels.level4.length === 0) locationLevels.level4 = [{ id: 'll4-001', code: 'RM-101', name: 'Server Room 101', level: 4, companyId: compId }];

  custodians = [
    { id: 'emp-001', code: 'EMP-1001', name: 'John Doe', email: 'john.doe@company.com', departmentId: 'dept-003', sectionId: 'sec-006', companyId: compId },
    { id: 'emp-002', code: 'EMP-1002', name: 'Jane Smith', email: 'jane.smith@company.com', departmentId: 'dept-004', sectionId: 'sec-009', companyId: compId }
  ];

  manufacturers = [
    { id: 'mfg-001', code: 'MFG-DELL', name: 'Dell Technologies', companyId: compId },
    { id: 'mfg-002', code: 'MFG-HM', name: 'Herman Miller', companyId: compId }
  ];

  brands = readJsonStoreSafe('brands.json').filter(b => !tenantCompanyId || !b.companyId || b.companyId === tenantCompanyId);
  if (brands.length === 0) {
    brands = [
      { id: 'brd-001', code: 'BRD-LAT', name: 'Latitude', manufacturerId: 'mfg-001', manufacturerName: 'Dell Technologies', companyId: compId },
      { id: 'brd-002', code: 'BRD-AER', name: 'Aeron', manufacturerId: 'mfg-002', manufacturerName: 'Herman Miller', companyId: compId }
    ];
  }

  suppliers = readJsonStoreSafe('suppliers.json').filter(s => !tenantCompanyId || !s.companyId || s.companyId === tenantCompanyId);
  if (suppliers.length === 0) {
    suppliers = [
      { id: 'sup-001', code: 'SUP-CDW', name: 'CDW Enterprise IT', companyId: compId },
      { id: 'sup-002', code: 'SUP-STAP', name: 'Corporate Office Supplies Ltd', companyId: compId }
    ];
  }

  itemMasters = readJsonStoreSafe('item_masters.json').filter(i => !tenantCompanyId || !i.companyId || i.companyId === tenantCompanyId);
  if (itemMasters.length === 0) {
    itemMasters = [
      { id: 'itm-001', code: 'ITM-LAP-5440', name: 'Dell Latitude 5440 Standard', categoryId: 'cat-001', subCategoryId: 'scat-001', manufacturerId: 'mfg-001', brandId: 'brd-001', uom: 'Each', companyId: compId },
      { id: 'itm-002', code: 'ITM-CHR-AER', name: 'Ergonomic Mesh Task Chair', categoryId: 'cat-004', subCategoryId: 'scat-004', manufacturerId: 'mfg-002', brandId: 'brd-002', uom: 'Each', companyId: compId }
    ];
  }

  uoms = [
    { id: 'uom-001', code: 'EA', name: 'Each (EA)', category: 'Discrete Count', companyId: compId },
    { id: 'uom-002', code: 'SET', name: 'Set (SET)', category: 'Discrete Count', companyId: compId },
    { id: 'uom-003', code: 'BOX', name: 'Box (BOX)', category: 'Packaging', companyId: compId }
  ];

  conditions = [
    { id: 'cond-001', code: 'NEW', name: 'New', companyId: compId },
    { id: 'cond-002', code: 'GOOD', name: 'Good', companyId: compId },
    { id: 'cond-003', code: 'FAIR', name: 'Fair', companyId: compId },
    { id: 'cond-004', code: 'DAMAGED', name: 'Damaged', companyId: compId }
  ];

  disposalStatuses = readJsonStoreSafe('disposal_statuses.json').filter(d => !tenantCompanyId || !d.companyId || d.companyId === tenantCompanyId);
  if (disposalStatuses.length === 0) {
    disposalStatuses = [
      { id: 'disp-001', code: 'SCRAPPED', name: 'Scrapped', companyId: compId },
      { id: 'disp-002', code: 'SOLD', name: 'Sold / Auctioned', companyId: compId },
      { id: 'disp-003', code: 'DONATED', name: 'Donated', companyId: compId }
    ];
  }

  depreciationPolicies = [
    { id: 'cat-001', code: 'CAT-LAP', name: 'Laptops Policy', categoryName: 'Laptops', method: 'STRAIGHT_LINE', usefulLifeMonths: 36 },
    { id: 'cat-004', code: 'CAT-CHR', name: 'Ergonomic Chairs Policy', categoryName: 'Ergonomic Chairs', method: 'STRAIGHT_LINE', usefulLifeMonths: 60 }
  ];

  operational = {
    receipts: [
      { id: 'rcp-001', code: 'GRN-2026-001', name: 'PO-9012 - CDW Enterprise IT', siteId: 'site-001', status: 'STAGED' }
    ],
    rtlsReaders: [
      { id: 'rdr-001', code: 'RDR-HQ-GATE1', name: 'Main Lobby RFID Portal', siteId: 'site-001', status: 'ONLINE' }
    ],
    campaigns: [
      { id: 'cmpg-001', code: 'AUD-2026-Q4', name: 'Annual HQ Asset Verification', siteId: 'site-001', status: 'ACTIVE' }
    ],
    workOrders: [
      { id: 'wo-001', code: 'WO-1045', name: 'Preventive Battery Check', status: 'OPEN', assetId: 'ast-001' }
    ],
    workflows: [
      { id: 'wf-001', code: 'ASSET_TRANSFER', name: 'Standard Asset Transfer Approval' },
      { id: 'wf-002', code: 'ASSET_DISPOSAL', name: 'Asset Disposal Write-Off Approval' }
    ]
  };

  return {
    companies,
    assetGroups,
    subCategories,
    assets,
    locations,
    locationLevels,
    custodians,
    manufacturers,
    brands,
    suppliers,
    itemMasters,
    uoms,
    conditions,
    disposalStatuses,
    statusCodes,
    depreciationPolicies,
    operational
  };
}

let dataScopesColumnsWidened = false;
async function ensureDataScopesColumnsMax() {
  if (dataScopesColumnsWidened || !isSqlServerConnected) return;
  try {
    await prisma.$executeRawUnsafe(`
      IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'data_scopes' AND COLUMN_NAME = 'companyIds' AND CHARACTER_MAXIMUM_LENGTH > 0)
        ALTER TABLE data_scopes ALTER COLUMN companyIds NVARCHAR(MAX) NULL;
      IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'data_scopes' AND COLUMN_NAME = 'siteIds' AND CHARACTER_MAXIMUM_LENGTH > 0)
        ALTER TABLE data_scopes ALTER COLUMN siteIds NVARCHAR(MAX) NULL;
      IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'data_scopes' AND COLUMN_NAME = 'departmentIds' AND CHARACTER_MAXIMUM_LENGTH > 0)
        ALTER TABLE data_scopes ALTER COLUMN departmentIds NVARCHAR(MAX) NULL;
      IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'data_scopes' AND COLUMN_NAME = 'costCenterIds' AND CHARACTER_MAXIMUM_LENGTH > 0)
        ALTER TABLE data_scopes ALTER COLUMN costCenterIds NVARCHAR(MAX) NULL;
    `);
    dataScopesColumnsWidened = true;
  } catch (_) {}
}

/**
 * Retrieve data rights assigned to a user or role.
 * When SQL Server is connected, reads full DB payload as primary source of truth
 * so live and local backends stay synced, falling back to data_rights_store.json
 * if DB is offline or contains a legacy _fileStored stub.
 */
export async function getDataRightsForTarget(targetType, targetId) {
  if (!targetType || !targetId) return null;

  const pool = targetType === 'user' ? inMemoryDataRights.users : inMemoryDataRights.roles;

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

          if (!extra._fileStored) {
            let companyIds = [];
            let departmentIds = [];
            let sectionIds = [];

            try { companyIds = ds.companyIds ? JSON.parse(ds.companyIds) : []; } catch (_) { companyIds = ds.companyIds ? [ds.companyIds] : []; }
            try { departmentIds = ds.departmentIds ? JSON.parse(ds.departmentIds) : []; } catch (_) { departmentIds = ds.departmentIds ? [ds.departmentIds] : []; }
            try { sectionIds = ds.costCenterIds ? JSON.parse(ds.costCenterIds) : []; } catch (_) { sectionIds = ds.costCenterIds ? [ds.costCenterIds] : []; }

            const rights = normalizeRights({
              allAccess: Boolean(extra.allAccess),
              scopes: Array.isArray(extra.scopes) ? extra.scopes : [],
              taxonomyScopes: Array.isArray(extra.taxonomyScopes) ? extra.taxonomyScopes : [],
              companyIds,
              departmentIds,
              sectionIds,
              assetGroupIds: Array.isArray(extra.assetGroupIds) ? extra.assetGroupIds : [],
              assetSubGroupIds: Array.isArray(extra.assetSubGroupIds) ? extra.assetSubGroupIds : [],
              categoryIds: Array.isArray(extra.categoryIds) ? extra.categoryIds : [],
              subCategoryIds: Array.isArray(extra.subCategoryIds) ? extra.subCategoryIds : [],
              assetIds: Array.isArray(extra.assetIds) ? extra.assetIds : [],
              assetRestricted: Boolean(extra.assetRestricted),
              siteIds: Array.isArray(extra.siteIds) ? extra.siteIds : [],
              siteRestricted: Boolean(extra.siteRestricted),
              locationLevelIds: Array.isArray(extra.locationLevelIds) ? extra.locationLevelIds : [],
              masterScopes: extra.masterScopes || null,
              moduleScopes: extra.moduleScopes || null,
              updatedAt: ds.updatedAt ? ds.updatedAt.toISOString() : new Date().toISOString()
            });

            inMemoryDataRights.users[targetId] = rights;
            return rights;
          }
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

  if (pool && pool[targetId]) {
    return normalizeRights(pool[targetId]);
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
      await ensureDataScopesColumnsMax();
      if (targetType === 'user') {
        const existingAssignment = await prisma.userDataScope.findFirst({
          where: { userId: targetId },
          include: { dataScope: true }
        });

        const extraData = JSON.stringify({
          allAccess: normalized.allAccess,
          scopes: normalized.scopes,
          taxonomyScopes: normalized.taxonomyScopes,
          assetGroupIds: normalized.assetGroupIds,
          assetSubGroupIds: normalized.assetSubGroupIds,
          categoryIds: normalized.categoryIds,
          subCategoryIds: normalized.subCategoryIds,
          assetIds: normalized.assetIds,
          assetRestricted: normalized.assetRestricted,
          siteIds: normalized.siteIds,
          siteRestricted: normalized.siteRestricted,
          locationLevelIds: normalized.locationLevelIds,
          masterScopes: normalized.masterScopes,
          moduleScopes: normalized.moduleScopes
        });
        const companyIdsJson = JSON.stringify(normalized.companyIds || []);
        const departmentIdsJson = JSON.stringify(normalized.departmentIds || []);
        const sectionIdsJson = JSON.stringify(normalized.sectionIds || []);

        if (existingAssignment && existingAssignment.dataScopeId) {
          await prisma.dataScope.update({
            where: { id: existingAssignment.dataScopeId },
            data: {
              name: `Data Rights for User ${targetId}`,
              companyIds: companyIdsJson,
              departmentIds: departmentIdsJson,
              costCenterIds: sectionIdsJson,
              siteIds: extraData
            }
          });
        } else {
          const newScope = await prisma.dataScope.create({
            data: {
              name: `Data Rights for User ${targetId}`,
              companyIds: companyIdsJson,
              departmentIds: departmentIdsJson,
              costCenterIds: sectionIdsJson,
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
 * 3. Default fallback (unconfigured defaults to full company access)
 */
export async function getEffectiveDataRightsForUser(user) {
  if (!user) {
    return {
      allAccess: false,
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
  }

  const userId = user.id || user.username;
  const roleCode = user.role?.code || (typeof user.role === 'string' ? user.role : 'STANDARD');
  const roleId = user.roleId || user.role?.id || roleCode;

  const userRights = await getDataRightsForTarget('user', userId);
  if (userRights) {
    return userRights;
  }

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

  return {
    allAccess: true,
    scopes: [],
    taxonomyScopes: [],
    companyIds: user.companyId ? [user.companyId] : [],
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
}

/**
 * Builds the Prisma WHERE condition for Asset queries from effective data rights.
 */
export function buildDataScopeWhereClause(effectiveRights, tenantCompanyId = null) {
  if (!effectiveRights || effectiveRights.allAccess) {
    return tenantCompanyId ? { companyId: tenantCompanyId } : {};
  }

  const andConditions = [];

  if (tenantCompanyId) {
    andConditions.push({ companyId: tenantCompanyId });
  }

  const scopes = Array.isArray(effectiveRights.scopes) ? effectiveRights.scopes : [];
  const taxonomyScopes = Array.isArray(effectiveRights.taxonomyScopes) ? effectiveRights.taxonomyScopes : [];
  const companyIds = Array.isArray(effectiveRights.companyIds) ? effectiveRights.companyIds : [];
  const departmentIds = Array.isArray(effectiveRights.departmentIds) ? effectiveRights.departmentIds : [];
  const sectionIds = Array.isArray(effectiveRights.sectionIds) ? effectiveRights.sectionIds : [];
  const assetGroupIds = Array.isArray(effectiveRights.assetGroupIds) ? effectiveRights.assetGroupIds : [];
  const assetSubGroupIds = Array.isArray(effectiveRights.assetSubGroupIds) ? effectiveRights.assetSubGroupIds : [];
  const categoryIds = Array.isArray(effectiveRights.categoryIds) ? effectiveRights.categoryIds : [];
  const subCategoryIds = Array.isArray(effectiveRights.subCategoryIds) ? effectiveRights.subCategoryIds : [];
  const assetIds = Array.isArray(effectiveRights.assetIds) ? effectiveRights.assetIds : [];
  const assetRestricted = Boolean(effectiveRights.assetRestricted);
  const siteIds = Array.isArray(effectiveRights.siteIds) ? effectiveRights.siteIds : [];
  const siteRestricted = Boolean(effectiveRights.siteRestricted);
  const masterScopes = (effectiveRights.masterScopes && typeof effectiveRights.masterScopes === 'object')
    ? effectiveRights.masterScopes
    : null;

  // 1. Organization Hierarchy Clauses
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

  // 2. Asset Taxonomy Hierarchy Clauses (Group -> Sub-Group -> Category -> Sub-Category)
  if (taxonomyScopes.length > 0) {
    const taxOrClauses = taxonomyScopes.map(ts => {
      if (ts.subCategoryId) {
        return { assetClassId: ts.subCategoryId };
      }
      if (ts.categoryId) {
        return { categoryId: ts.categoryId };
      }
      if (ts.assetSubGroupId) {
        return { category: { assetSubGroupId: ts.assetSubGroupId } };
      }
      if (ts.assetGroupId) {
        return { category: { assetSubGroup: { assetGroupId: ts.assetGroupId } } };
      }
      return null;
    }).filter(Boolean);

    if (taxOrClauses.length === 1) {
      andConditions.push(taxOrClauses[0]);
    } else if (taxOrClauses.length > 1) {
      andConditions.push({ OR: taxOrClauses });
    }
  } else if (subCategoryIds.length > 0) {
    andConditions.push({
      assetClassId: subCategoryIds.length === 1 ? subCategoryIds[0] : { in: subCategoryIds }
    });
  } else if (categoryIds.length > 0) {
    andConditions.push({
      categoryId: categoryIds.length === 1 ? categoryIds[0] : { in: categoryIds }
    });
  } else if (assetSubGroupIds.length > 0) {
    andConditions.push({
      category: {
        assetSubGroupId: assetSubGroupIds.length === 1 ? assetSubGroupIds[0] : { in: assetSubGroupIds }
      }
    });
  } else if (assetGroupIds.length > 0) {
    andConditions.push({
      category: {
        assetSubGroup: {
          assetGroupId: assetGroupIds.length === 1 ? assetGroupIds[0] : { in: assetGroupIds }
        }
      }
    });
  }

  // 3. Specific Asset selection (includes child assets whose parentAssetId is selected)
  if (assetRestricted && assetIds.length === 0) {
    andConditions.push({ id: '__none__' });
  } else if (assetIds.length > 0) {
    andConditions.push({
      OR: [
        { id: assetIds.length === 1 ? assetIds[0] : { in: assetIds } },
        { parentAssetId: assetIds.length === 1 ? assetIds[0] : { in: assetIds } }
      ]
    });
  }

  // 4. Location / Site restriction
  if (siteRestricted && siteIds.length === 0) {
    andConditions.push({ id: '__none__' });
  } else if (siteIds.length > 0) {
    andConditions.push({
      siteId: siteIds.length === 1 ? siteIds[0] : { in: siteIds }
    });
  }

  // 5. Explicit Master Data attribute restrictions on Asset records (when narrowed below All)
  if (masterScopes) {
    if (Array.isArray(masterScopes.custodians)) {
      andConditions.push({
        custodianId: masterScopes.custodians.length > 0 ? { in: masterScopes.custodians } : '__none__'
      });
    }
    if (Array.isArray(masterScopes.manufacturers)) {
      andConditions.push({
        manufacturerId: masterScopes.manufacturers.length > 0 ? { in: masterScopes.manufacturers } : '__none__'
      });
    }
    if (Array.isArray(masterScopes['status-codes'])) {
      andConditions.push({
        lifecycleStatus: masterScopes['status-codes'].length > 0 ? { in: masterScopes['status-codes'] } : '__none__'
      });
    }
  }

  const hasOrgSelections = scopes.length > 0 || companyIds.length > 0 || departmentIds.length > 0 || sectionIds.length > 0;
  const hasTaxSelections = taxonomyScopes.length > 0 || assetGroupIds.length > 0 || assetSubGroupIds.length > 0 || categoryIds.length > 0 || subCategoryIds.length > 0;
  const hasAssetSelections = assetIds.length > 0;
  const hasSiteSelections = siteIds.length > 0;
  const hasMasterSelections = Boolean(masterScopes && Object.values(masterScopes).some(v => Array.isArray(v) && v.length > 0));

  if (!hasOrgSelections && !hasTaxSelections && !hasAssetSelections && !hasSiteSelections && !hasMasterSelections) {
    return { id: '__no_data_access__' };
  }

  if (andConditions.length === 0) return {};
  if (andConditions.length === 1) return andConditions[0];
  return { AND: andConditions };
}

/**
 * Returns clean ID arrays & flags for filtering Master Data & Admin screens
 */
export function getScopedMasterFilters(req) {
  const rights = req?.userDataRights;
  if (!rights || rights.allAccess) {
    return {
      isRestricted: false,
      hasOrgScope: false,
      hasTaxScope: false,
      hasSiteScope: false,
      siteRestricted: false,
      hasMasterScope: false,
      companyIds: [],
      departmentIds: [],
      sectionIds: [],
      allowAllSectionsForDeptIds: [],
      allowAllDeptsForCompIds: [],
      assetGroupIds: [],
      assetSubGroupIds: [],
      categoryIds: [],
      subCategoryIds: [],
      allowAllSubGroupsForGroupIds: [],
      allowAllCategoriesForSubGroupIds: [],
      allowAllSubCategoriesForCategoryIds: [],
      siteIds: [],
      locationLevelIds: [],
      masterScopes: null
    };
  }

  const scopes = Array.isArray(rights.scopes) ? rights.scopes : [];
  const taxScopes = Array.isArray(rights.taxonomyScopes) ? rights.taxonomyScopes : [];

  const companyIds = Array.from(new Set([
    ...(rights.companyIds || []),
    ...scopes.map(s => s.companyId).filter(Boolean)
  ]));
  const departmentIds = Array.from(new Set([
    ...(rights.departmentIds || []),
    ...scopes.map(s => s.departmentId).filter(Boolean)
  ]));
  const sectionIds = Array.from(new Set([
    ...(rights.sectionIds || []),
    ...scopes.map(s => s.sectionId).filter(Boolean)
  ]));
  const allowAllSectionsForDeptIds = Array.from(new Set(
    scopes.filter(s => s.departmentId && !s.sectionId).map(s => s.departmentId)
  ));
  const allowAllDeptsForCompIds = Array.from(new Set(
    scopes.filter(s => s.companyId && !s.departmentId && !s.sectionId).map(s => s.companyId)
  ));

  const assetGroupIds = Array.from(new Set([
    ...(rights.assetGroupIds || []),
    ...taxScopes.map(s => s.assetGroupId).filter(Boolean)
  ]));
  const assetSubGroupIds = Array.from(new Set([
    ...(rights.assetSubGroupIds || []),
    ...taxScopes.map(s => s.assetSubGroupId).filter(Boolean)
  ]));
  const categoryIds = Array.from(new Set([
    ...(rights.categoryIds || []),
    ...taxScopes.map(s => s.categoryId).filter(Boolean)
  ]));
  const subCategoryIds = Array.from(new Set([
    ...(rights.subCategoryIds || []),
    ...taxScopes.map(s => s.subCategoryId).filter(Boolean)
  ]));
  const allowAllSubGroupsForGroupIds = Array.from(new Set(
    taxScopes.filter(s => s.assetGroupId && !s.assetSubGroupId && !s.categoryId && !s.subCategoryId).map(s => s.assetGroupId)
  ));
  const allowAllCategoriesForSubGroupIds = Array.from(new Set(
    taxScopes.filter(s => s.assetSubGroupId && !s.categoryId && !s.subCategoryId).map(s => s.assetSubGroupId)
  ));
  const allowAllSubCategoriesForCategoryIds = Array.from(new Set(
    taxScopes.filter(s => s.categoryId && !s.subCategoryId).map(s => s.categoryId)
  ));

  const siteIds = Array.isArray(rights.siteIds) ? rights.siteIds : [];
  const siteRestricted = Boolean(rights.siteRestricted);
  const locationLevelIds = Array.isArray(rights.locationLevelIds) ? rights.locationLevelIds : [];
  const masterScopes = (rights.masterScopes && typeof rights.masterScopes === 'object') ? rights.masterScopes : null;

  const hasOrgScope = scopes.length > 0 || companyIds.length > 0 || departmentIds.length > 0 || sectionIds.length > 0;
  const hasTaxScope = taxScopes.length > 0 || assetGroupIds.length > 0 || assetSubGroupIds.length > 0 || categoryIds.length > 0 || subCategoryIds.length > 0;
  const hasSiteScope = siteRestricted || siteIds.length > 0;
  const hasMasterScope = Boolean(masterScopes && Object.keys(masterScopes).length > 0);

  return {
    isRestricted: true,
    hasOrgScope,
    hasTaxScope,
    hasSiteScope,
    siteRestricted,
    hasMasterScope,
    companyIds,
    departmentIds,
    sectionIds,
    allowAllSectionsForDeptIds,
    allowAllDeptsForCompIds,
    assetGroupIds,
    assetSubGroupIds,
    categoryIds,
    subCategoryIds,
    allowAllSubGroupsForGroupIds,
    allowAllCategoriesForSubGroupIds,
    allowAllSubCategoriesForCategoryIds,
    siteIds,
    locationLevelIds,
    masterScopes
  };
}

/**
 * Checks in-memory whether an asset/record matches the user's Data Rights
 */
export function matchesUserDataRights(asset, effectiveRights, tenantCompanyId = null) {
  if (!asset) return false;
  if (tenantCompanyId && asset.companyId && asset.companyId !== tenantCompanyId) return false;
  if (!effectiveRights || effectiveRights.allAccess) return true;

  const scopes = Array.isArray(effectiveRights.scopes) ? effectiveRights.scopes : [];
  const taxScopes = Array.isArray(effectiveRights.taxonomyScopes) ? effectiveRights.taxonomyScopes : [];
  const deptIds = effectiveRights.departmentIds || [];
  const secIds = effectiveRights.sectionIds || [];
  const grpIds = effectiveRights.assetGroupIds || [];
  const subIds = effectiveRights.assetSubGroupIds || [];
  const catIds = effectiveRights.categoryIds || [];
  const scatIds = effectiveRights.subCategoryIds || [];
  const assetIds = effectiveRights.assetIds || [];
  const siteIds = effectiveRights.siteIds || [];
  const masterScopes = effectiveRights.masterScopes || null;

  const hasOrg = scopes.length > 0 || deptIds.length > 0 || secIds.length > 0;
  const hasTax = taxScopes.length > 0 || grpIds.length > 0 || subIds.length > 0 || catIds.length > 0 || scatIds.length > 0;
  const hasMaster = Boolean(masterScopes && Object.values(masterScopes).some(v => Array.isArray(v) && v.length > 0));

  if (!hasOrg && !hasTax && !assetIds.length && !siteIds.length && !hasMaster && !(effectiveRights.companyIds || []).length) {
    return false;
  }

  let orgOk = true;
  if (hasOrg) {
    if (scopes.length > 0) {
      orgOk = scopes.some(s => {
        if (s.companyId && asset.companyId && asset.companyId !== s.companyId) return false;
        if (s.departmentId && asset.departmentId !== s.departmentId) return false;
        if (s.sectionId && asset.costCenterId !== s.sectionId) return false;
        return true;
      });
    } else {
      const deptOk = deptIds.length === 0 || deptIds.includes(asset.departmentId);
      const secOk = secIds.length === 0 || secIds.includes(asset.costCenterId);
      orgOk = deptOk && secOk;
    }
  }

  let taxOk = true;
  if (hasTax) {
    const assetSubCatId = asset.assetClassId || asset.subCategoryId;
    const assetCatId = asset.categoryId || asset.category?.id;
    const assetSubId = asset.category?.assetSubGroupId || asset.assetSubGroupId;
    const assetGrpId = asset.category?.assetSubGroup?.assetGroupId || asset.assetGroupId;

    if (taxScopes.length > 0) {
      taxOk = taxScopes.some(ts => {
        if (ts.subCategoryId) return assetSubCatId === ts.subCategoryId;
        if (ts.categoryId) return assetCatId === ts.categoryId;
        if (ts.assetSubGroupId) return assetSubId === ts.assetSubGroupId;
        if (ts.assetGroupId) return assetGrpId === ts.assetGroupId;
        return false;
      });
    } else {
      const scatOk = scatIds.length === 0 || scatIds.includes(assetSubCatId);
      const catOk = catIds.length === 0 || catIds.includes(assetCatId);
      const subOk = subIds.length === 0 || subIds.includes(assetSubId);
      const grpOk = grpIds.length === 0 || grpIds.includes(assetGrpId);
      taxOk = scatOk && catOk && subOk && grpOk;
    }
  }

  let masterOk = true;
  if (masterScopes) {
    if (Array.isArray(masterScopes.custodians) && !masterScopes.custodians.includes(asset.custodianId)) {
      masterOk = false;
    }
    if (Array.isArray(masterScopes.manufacturers) && !masterScopes.manufacturers.includes(asset.manufacturerId)) {
      masterOk = false;
    }
    if (Array.isArray(masterScopes['status-codes']) && !masterScopes['status-codes'].includes(asset.lifecycleStatus)) {
      masterOk = false;
    }
  }

  const assetOk = effectiveRights.assetRestricted
    ? (assetIds.length > 0 && (assetIds.includes(asset.id) || (asset.parentAssetId && assetIds.includes(asset.parentAssetId))))
    : (assetIds.length === 0 || assetIds.includes(asset.id) || (asset.parentAssetId && assetIds.includes(asset.parentAssetId)));
  const siteOk = effectiveRights.siteRestricted
    ? (siteIds.length > 0 && siteIds.includes(asset.siteId))
    : (siteIds.length === 0 || siteIds.includes(asset.siteId));

  return orgOk && taxOk && masterOk && assetOk && siteOk;
}
