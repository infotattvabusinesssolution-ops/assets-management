import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Save,
  RotateCcw,
  Search,
  X,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ShieldCheck
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { NAV_STRUCTURE } from '../../components/layout/Sidebar';

function IndeterminateCheckbox({ checked, indeterminate, onChange, className = '', title = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = Boolean(indeterminate) && !checked;
    }
  }, [indeterminate, checked]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={Boolean(checked)}
      onChange={onChange}
      title={title}
      className={`rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer ${className}`}
    />
  );
}

const MASTER_CATALOG_DEFS = [
  { key: 'item-master', label: 'Item Master', dataKey: 'itemMasters' },
  { key: 'custodians', label: 'Custodians (Employees)', dataKey: 'custodians' },
  { key: 'suppliers', label: 'Suppliers / Vendors', dataKey: 'suppliers' },
  { key: 'manufacturers', label: 'Manufacturers & Brands', dataKey: 'manufacturers' },
  { key: 'uom', label: 'UOM (Units of Measure)', dataKey: 'uoms' },
  { key: 'conditions', label: 'Asset Conditions', dataKey: 'conditions' },
  { key: 'disposal-statuses', label: 'Disposal Statuses', dataKey: 'disposalStatuses' },
  { key: 'status-codes', label: 'Status Codes', dataKey: 'statusCodes' },
  { key: 'depreciation', label: 'Depreciation Policies', dataKey: 'depreciationPolicies' }
];

const LOCATION_LEVEL_DEFS = [
  { key: 'location-level-1', levelKey: 'level1', label: 'Location Level 1' },
  { key: 'location-level-2', levelKey: 'level2', label: 'Location Level 2' },
  { key: 'location-level-3', levelKey: 'level3', label: 'Location Level 3' },
  { key: 'location-level-4', levelKey: 'level4', label: 'Location Level 4' }
];

const MODULE_OPERATIONAL_MAP = {
  receiving: { scopeKey: 'receipts', dataKey: 'receipts', label: 'POs & Receipts' },
  tracking: { scopeKey: 'rtls-readers', dataKey: 'rtlsReaders', label: 'RTLS Readers' },
  stocktakes: { scopeKey: 'campaigns', dataKey: 'campaigns', label: 'Audit Campaigns' },
  maintenance: { scopeKey: 'work-orders', dataKey: 'workOrders', label: 'Work Orders' },
  administration: { scopeKey: 'workflows', dataKey: 'workflows', label: 'Approval Workflows' }
};

function mergeCatalogLists(primaryList, secondaryList, normalizeFn, isPlatformSuperAdmin, currentCompId) {
  const seen = new Set();
  const merged = [];
  const pushItem = (raw) => {
    const item = normalizeFn(raw);
    if (!item || !item.id || seen.has(item.id)) return;
    if (!isPlatformSuperAdmin && currentCompId && item.companyId !== currentCompId) return;
    seen.add(item.id);
    merged.push(item);
  };
  (Array.isArray(primaryList) ? primaryList : []).forEach(pushItem);
  (Array.isArray(secondaryList) ? secondaryList : []).forEach(pushItem);
  return merged;
}

export function DataRightsManagement() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: currentUser, refreshProfile } = useAuth();

  const searchParams = new URLSearchParams(location.search);
  const initialUserId = searchParams.get('userId');

  // Target selection (user-level data rights with automatic role permission detection)
  const [selectedUserId, setSelectedUserId] = useState(initialUserId || '');

  // Reference hierarchy & catalogs
  const [hierarchy, setHierarchy] = useState({
    companies: [],
    assetGroups: [],
    assets: [],
    locations: [],
    locationLevels: { level1: [], level2: [], level3: [], level4: [] },
    custodians: [],
    manufacturers: [],
    brands: [],
    suppliers: [],
    itemMasters: [],
    uoms: [],
    conditions: [],
    disposalStatuses: [],
    statusCodes: [],
    depreciationPolicies: [],
    operational: { receipts: [], rtlsReaders: [], campaigns: [], workOrders: [], workflows: [] }
  });
  const [usersList, setUsersList] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [isLoadingHierarchy, setIsLoadingHierarchy] = useState(true);
  const [isLoadingRights, setIsLoadingRights] = useState(true);
  const [loadedRightsForTargetId, setLoadedRightsForTargetId] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Rights state
  const [allAccess, setAllAccess] = useState(false);
  const [selectedCompanyIds, setSelectedCompanyIds] = useState(new Set());
  const [selectedDepartmentIds, setSelectedDepartmentIds] = useState(new Set());
  const [selectedSectionIds, setSelectedSectionIds] = useState(new Set());

  const [selectedGroupIds, setSelectedGroupIds] = useState(new Set());
  const [selectedSubGroupIds, setSelectedSubGroupIds] = useState(new Set());
  const [selectedCategoryIds, setSelectedCategoryIds] = useState(new Set());
  const [selectedSubCategoryIds, setSelectedSubCategoryIds] = useState(new Set());
  const [selectedAssetIds, setSelectedAssetIds] = useState(new Set());

  const [selectedSiteIds, setSelectedSiteIds] = useState(new Set());
  const [selectedMasterItems, setSelectedMasterItems] = useState({});
  const [selectedModuleScreens, setSelectedModuleScreens] = useState({});

  // Accordion UI state (mirrors Manage Permissions layout)
  const [expandedModules, setExpandedModules] = useState({
    'master-data': true,
    assets: false
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success');

  const showToast = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 4000);
  };

  // Full module screen map from NAV_STRUCTURE
  const allModuleScreenMap = useMemo(() => {
    const map = {};
    NAV_STRUCTURE.forEach(item => {
      if (item.subItems && item.subItems.length > 0) {
        map[item.id] = item.subItems.map(s => s.path);
      } else {
        map[item.id] = [item.path || '*'];
      }
    });
    return map;
  }, []);

  // Load hierarchy, users, roles, and live master data endpoints
  useEffect(() => {
    let isMounted = true;
    async function loadInitialData() {
      setIsLoadingHierarchy(true);
      try {
        const currentCompId = currentUser?.companyId || currentUser?.company?.id || null;
        const currentCompName = currentUser?.company?.name || (typeof currentUser?.company === 'string' ? currentUser.company : null);
        const isPlatformSuperAdmin = currentUser?.role?.code === 'SUPER_ADMIN' || currentUser?.role?.code === 'PLATFORM_SUPER_ADMIN';

        const [
          hierRes,
          usersRes,
          rolesRes,
          masterGroupsRes,
          masterSubGroupsRes,
          masterCatsRes,
          masterSubCatsRes,
          masterSitesRes,
          employeesRes,
          mfgsRes,
          brandsRes,
          suppliersRes,
          serviceProvidersRes,
          itemsRes,
          modelsRes,
          uomsRes,
          conditionsRes,
          disposalStatusesRes,
          depPoliciesRes,
          lvl1Res,
          lvl2Res,
          lvl3Res,
          lvl4Res,
          assetsListRes
        ] = await Promise.all([
          api.get('/admin/data-rights/hierarchy', {
            params: (!isPlatformSuperAdmin && currentCompId) ? { companyId: currentCompId } : {}
          }).catch(() => ({ success: false })),
          api.get('/admin/users', {
            params: (!isPlatformSuperAdmin && currentCompId) ? { companyId: currentCompId } : {}
          }).catch(() => ({ success: false, users: [] })),
          api.get('/admin/roles').catch(() => ({ success: false, roles: [] })),
          api.get('/master-data/asset-groups?includeInactive=false').catch(() => null),
          api.get('/master-data/asset-sub-groups?includeInactive=false').catch(() => null),
          api.get('/master-data/categories?includeInactive=false').catch(() => null),
          api.get('/master-data/sub-categories?includeInactive=false').catch(() => null),
          api.get('/master-data/sites?includeInactive=false').catch(() => null),
          api.get('/master-data/employees?includeInactive=false').catch(() => null),
          api.get('/master-data/manufacturers?includeInactive=false').catch(() => null),
          api.get('/master-data/brands?includeInactive=false').catch(() => null),
          api.get('/master-data/suppliers?includeInactive=false').catch(() => null),
          api.get('/maintenance/service-providers?includeInactive=false').catch(() => null),
          api.get('/master-data/items?includeInactive=false').catch(() => null),
          Promise.resolve(null),
          api.get('/master-data/uoms?includeInactive=false').catch(() => null),
          api.get('/master-data/asset-conditions?includeInactive=false').catch(() => null),
          api.get('/master-data/disposal-statuses?includeInactive=false').catch(() => null),
          api.get('/master-data/depreciation-policies').catch(() => null),
          api.get('/master-data/location-levels/1?includeInactive=false').catch(() => null),
          api.get('/master-data/location-levels/2?includeInactive=false').catch(() => null),
          api.get('/master-data/location-levels/3?includeInactive=false').catch(() => null),
          api.get('/master-data/location-levels/4?includeInactive=false').catch(() => null),
          api.get('/assets?limit=1000').catch(() => null)
        ]);

        if (!isMounted) return;

        let companiesData = hierRes?.companies || [];
        if (!isPlatformSuperAdmin && (currentCompId || currentCompName)) {
          companiesData = companiesData.filter(c =>
            (currentCompId && c.id === currentCompId) ||
            (currentCompName && c.name && c.name.toLowerCase() === currentCompName.toLowerCase())
          );
        }

        const fallbackSubCats = mergeCatalogLists(
          hierRes?.subCategories,
          masterSubCatsRes?.subCategories || masterSubCatsRes?.assetClasses,
          (sc) => ({
            id: sc.id,
            code: sc.code,
            name: sc.name,
            categoryId: sc.categoryId || null,
            subGroupId: sc.subGroupId || sc.assetSubGroupId || null,
            groupId: sc.groupId || sc.assetGroupId || null,
            companyId: sc.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const subsByCatId = new Map();
        fallbackSubCats.forEach(sc => {
          if (sc.categoryId) {
            if (!subsByCatId.has(sc.categoryId)) subsByCatId.set(sc.categoryId, []);
            subsByCatId.get(sc.categoryId).push(sc);
          }
        });

        let assetGroupsData = hierRes?.assetGroups || [];
        const tenantMasterGroups = masterGroupsRes?.assetGroups;
        const tenantMasterSubs = masterSubGroupsRes?.assetSubGroups || masterSubGroupsRes?.assetClasses;
        const tenantMasterCats = masterCatsRes?.categories;

        if (!isPlatformSuperAdmin && Array.isArray(tenantMasterGroups)) {
          const hierGroupMap = new Map(assetGroupsData.map(g => [g.id, g]));
          assetGroupsData = tenantMasterGroups.map(mg => {
            const existing = hierGroupMap.get(mg.id);
            let subs = existing?.subGroups || [];
            if (subs.length === 0 && Array.isArray(tenantMasterSubs)) {
              subs = tenantMasterSubs
                .filter(sg => sg.assetGroupId === mg.id)
                .map(sg => ({
                  id: sg.id,
                  code: sg.code,
                  name: sg.name,
                  groupId: mg.id,
                  categories: Array.isArray(tenantMasterCats)
                    ? tenantMasterCats
                        .filter(cat => cat.assetSubGroupId === sg.id)
                        .map(cat => ({
                          id: cat.id,
                          code: cat.code,
                          name: cat.name,
                          subGroupId: sg.id,
                          groupId: mg.id,
                          subCategories: subsByCatId.get(cat.id) || []
                        }))
                    : []
                }));
            } else {
              subs = subs.map(sg => ({
                ...sg,
                categories: (sg.categories || []).map(cat => ({
                  ...cat,
                  subCategories: (cat.subCategories && cat.subCategories.length > 0)
                    ? cat.subCategories
                    : (subsByCatId.get(cat.id) || [])
                }))
              }));
            }
            return {
              id: mg.id,
              code: mg.code,
              name: mg.name,
              companyId: mg.companyId || currentCompId,
              subGroups: subs
            };
          });
        } else {
          if (!isPlatformSuperAdmin && currentCompId) {
            assetGroupsData = assetGroupsData.filter(g => g.companyId === currentCompId);
          }
          assetGroupsData = assetGroupsData.map(g => ({
            ...g,
            subGroups: (g.subGroups || []).map(sg => ({
              ...sg,
              categories: (sg.categories || []).map(cat => ({
                ...cat,
                subCategories: (cat.subCategories && cat.subCategories.length > 0)
                  ? cat.subCategories
                  : (subsByCatId.get(cat.id) || [])
              }))
            }))
          }));
        }

        const assetsData = mergeCatalogLists(
          hierRes?.assets,
          assetsListRes?.assets,
          (a) => ({
            id: a.id,
            assetId: a.assetId,
            description: a.description || a.assetId || '',
            tagNumber: a.tagNumber || '',
            companyId: a.companyId || null,
            categoryId: a.categoryId || null,
            subCategoryId: a.subCategoryId || a.assetClassId || null,
            subGroupId: a.subGroupId || a.category?.assetSubGroupId || null,
            groupId: a.groupId || a.category?.assetSubGroup?.assetGroupId || null,
            manufacturerId: a.manufacturerId || null,
            modelId: a.modelId || null,
            custodianId: a.custodianId || null,
            departmentId: a.departmentId || null,
            sectionId: a.sectionId || a.costCenterId || null,
            siteId: a.siteId || null,
            parentAssetId: a.parentAssetId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const locationsData = mergeCatalogLists(
          hierRes?.locations,
          masterSitesRes?.sites,
          (loc) => ({
            id: loc.id,
            code: loc.code,
            name: loc.name,
            level: loc.level || 'Level 1',
            parentLocation: loc.parentLocation || null,
            fullPath: loc.fullPath || loc.name,
            companyId: loc.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const rawLevels = hierRes?.locationLevels || {};
        const normalizeLevel = (lvlNum) => (item) => ({
          id: item.id,
          code: item.code,
          name: item.name,
          level: lvlNum,
          companyId: item.companyId || null
        });
        const locationLevelsData = {
          level1: mergeCatalogLists(rawLevels.level1, lvl1Res?.locationLevels, normalizeLevel(1), isPlatformSuperAdmin, currentCompId),
          level2: mergeCatalogLists(rawLevels.level2, lvl2Res?.locationLevels, normalizeLevel(2), isPlatformSuperAdmin, currentCompId),
          level3: mergeCatalogLists(rawLevels.level3, lvl3Res?.locationLevels, normalizeLevel(3), isPlatformSuperAdmin, currentCompId),
          level4: mergeCatalogLists(rawLevels.level4, lvl4Res?.locationLevels, normalizeLevel(4), isPlatformSuperAdmin, currentCompId)
        };

        const custodiansData = mergeCatalogLists(
          hierRes?.custodians,
          employeesRes?.custodians || employeesRes?.employees,
          (e) => ({
            id: e.id,
            code: e.employeeCode || e.code || '',
            name: e.fullName || e.name || e.employeeCode || '',
            departmentId: e.departmentId || null,
            sectionId: e.costCenterId || e.sectionId || null,
            companyId: e.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const manufacturersData = mergeCatalogLists(
          hierRes?.manufacturers,
          mfgsRes?.manufacturers,
          (m) => ({
            id: m.id,
            code: m.code || `MFG-${(m.name || '').substring(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
            name: m.name,
            companyId: m.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const brandsData = mergeCatalogLists(
          hierRes?.brands,
          brandsRes?.brands,
          (b) => ({
            id: b.id,
            code: b.code,
            name: b.name,
            manufacturerId: b.manufacturerId || null,
            manufacturerName: b.manufacturerName || '',
            companyId: b.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const combinedSuppliersSecondary = [
          ...(Array.isArray(suppliersRes?.suppliers) ? suppliersRes.suppliers : []),
          ...(Array.isArray(serviceProvidersRes?.providers) ? serviceProvidersRes.providers : [])
        ];
        const suppliersData = mergeCatalogLists(
          hierRes?.suppliers,
          combinedSuppliersSecondary,
          (s) => ({
            id: s.id,
            code: s.code || s.providerCode || s.id,
            name: s.name || s.providerName || '',
            companyId: s.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const itemMastersData = mergeCatalogLists(
          hierRes?.itemMasters,
          Array.isArray(itemsRes?.items) ? itemsRes.items : [],
          (i) => ({
            id: i.id,
            code: i.code || i.itemCode || '',
            name: i.name || i.itemName || '',
            categoryId: i.categoryId || null,
            subCategoryId: i.subCategoryId || null,
            manufacturerId: i.manufacturerId || null,
            brandId: i.brandId || null,
            uom: i.uom || 'Each',
            companyId: i.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const uomsData = mergeCatalogLists(
          hierRes?.uoms,
          uomsRes?.uoms,
          (u) => ({
            id: u.id,
            code: u.code,
            name: u.symbol && !String(u.name).includes(`(${u.symbol})`) ? `${u.name} (${u.symbol})` : u.name,
            companyId: u.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const conditionsData = mergeCatalogLists(
          hierRes?.conditions,
          conditionsRes?.assetConditions || conditionsRes?.conditions,
          (c) => ({
            id: c.id,
            code: c.code,
            name: c.name,
            companyId: c.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const disposalStatusesData = mergeCatalogLists(
          hierRes?.disposalStatuses,
          disposalStatusesRes?.disposalStatuses,
          (d) => ({
            id: d.id,
            code: d.code,
            name: d.name,
            companyId: d.companyId || null
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        const depreciationPoliciesData = mergeCatalogLists(
          hierRes?.depreciationPolicies,
          depPoliciesRes?.categories,
          (dp) => ({
            id: dp.id,
            code: dp.code,
            name: dp.name?.endsWith('Policy') ? dp.name : `${dp.name} Policy`,
            companyId: dp.companyId || null,
            method: dp.method || dp.depreciationMethod || 'STRAIGHT_LINE',
            usefulLifeMonths: dp.usefulLifeMonths || dp.defaultUsefulLifeMonths || 60
          }),
          isPlatformSuperAdmin,
          currentCompId
        );

        let customStatusCodes = [];
        try {
          const statusStorageKey = currentCompId ? `fams_custom_status_codes_${currentCompId}` : 'fams_custom_status_codes';
          const parsedStatuses = JSON.parse(localStorage.getItem(statusStorageKey) || '[]');
          if (Array.isArray(parsedStatuses)) {
            customStatusCodes = parsedStatuses
              .filter(s => s && s.active !== false)
              .map(s => ({
                id: s.id || s.code,
                code: s.code || s.id,
                name: s.name || s.code
              }));
          }
        } catch (_) {}

        setHierarchy({
          companies: companiesData,
          assetGroups: assetGroupsData,
          assets: assetsData,
          locations: locationsData,
          locationLevels: locationLevelsData,
          custodians: custodiansData,
          manufacturers: manufacturersData,
          brands: brandsData,
          suppliers: suppliersData,
          itemMasters: itemMastersData,
          uoms: uomsData,
          conditions: conditionsData,
          disposalStatuses: disposalStatusesData,
          statusCodes: customStatusCodes,
          depreciationPolicies: depreciationPoliciesData,
          operational: hierRes?.operational || { receipts: [], rtlsReaders: [], campaigns: [], workOrders: [], workflows: [] }
        });

        let rawUsers = usersRes?.users || [];
        if (!isPlatformSuperAdmin && (currentCompId || currentCompName)) {
          rawUsers = rawUsers.filter(u =>
            (!u.companyId && !u.company) ||
            (currentCompId && u.companyId === currentCompId) ||
            (currentCompName && u.company && u.company.toLowerCase() === currentCompName.toLowerCase())
          );
        }
        const rawRoles = rolesRes?.roles || [];
        try {
          const storageKey = currentCompId ? `fams_saved_role_permissions_${currentCompId}` : 'fams_saved_role_permissions';
          const savedMap = JSON.parse(localStorage.getItem(storageKey) || localStorage.getItem('fams_saved_role_permissions') || '{}');
          rawRoles.forEach(r => {
            let dbPerms = r.permissions;
            if (typeof dbPerms === 'string') {
              try { dbPerms = JSON.parse(dbPerms); } catch (_) { dbPerms = {}; }
            }
            const isEmpty = !dbPerms || (typeof dbPerms === 'object' && !Array.isArray(dbPerms) && Object.keys(dbPerms).length === 0) || (Array.isArray(dbPerms) && dbPerms.length === 0);
            const cached = savedMap[r.id] || (r.code ? savedMap[r.code] : null);
            if (isEmpty && cached && typeof cached === 'object' && Object.keys(cached).length > 0 && r.id) {
              r.permissions = cached;
              api.put(`/admin/roles/${r.id}`, { permissions: cached }).catch(() => null);
            }
          });
        } catch (_) {}
        const sysAdminRoleIds = new Set(
          rawRoles
            .filter(r => ['SYS_ADMIN', 'SUPER_ADMIN', 'PLATFORM_SUPER_ADMIN'].includes(r.code) || String(r.name || '').trim().toLowerCase() === 'system administrator')
            .map(r => r.id)
        );
        rawUsers = rawUsers.filter(u => {
          const roleLabel = String(u.role || '').trim().toLowerCase();
          const roleCode = String(u.roleCode || '').toUpperCase();
          if (u.roleId && sysAdminRoleIds.has(u.roleId)) return false;
          if (['SYS_ADMIN', 'SUPER_ADMIN', 'PLATFORM_SUPER_ADMIN'].includes(roleCode)) return false;
          if (roleLabel === 'system administrator' || roleLabel === 'sys_admin' || roleLabel === 'super administrator' || roleLabel === 'platform super admin') return false;
          return true;
        });

        setUsersList(rawUsers);
        setRolesList(rawRoles);

        if (rawUsers.length > 0) {
          setSelectedUserId(prev => {
            if (initialUserId && rawUsers.some(u => u.id === initialUserId)) return initialUserId;
            if (prev && rawUsers.some(u => u.id === prev)) return prev;
            return rawUsers[0].id;
          });
        } else {
          setSelectedUserId('');
        }
      } catch (err) {
        if (isMounted) showToast('Failed to load organizational data: ' + err.message, 'error');
      } finally {
        if (isMounted) setIsLoadingHierarchy(false);
      }
    }
    loadInitialData();
    return () => { isMounted = false; };
  }, [currentUser?.companyId, currentUser?.company?.id]);

  useEffect(() => {
    if (initialUserId) {
      setSelectedUserId(initialUserId);
    }
  }, [initialUserId]);

  const currentTargetId = selectedUserId;

  // Auto-detect selected user's role and resolve granted Role Permissions
  const selectedUserObj = useMemo(
    () => usersList.find(u => u.id === selectedUserId) || null,
    [usersList, selectedUserId]
  );

  const selectedUserRole = useMemo(() => {
    if (!selectedUserObj) return null;
    return rolesList.find(r =>
      (selectedUserObj.roleId && r.id === selectedUserObj.roleId) ||
      (selectedUserObj.role && (r.code === selectedUserObj.role || r.name?.toLowerCase() === String(selectedUserObj.role).toLowerCase()))
    ) || null;
  }, [selectedUserObj, rolesList]);

  const roleScopeInfo = useMemo(() => {
    const compId = currentUser?.companyId || currentUser?.company?.id || null;
    let savedPermsMap = {};
    try {
      const storageKey = compId ? `fams_saved_role_permissions_${compId}` : 'fams_saved_role_permissions';
      const raw = localStorage.getItem(storageKey) || localStorage.getItem('fams_saved_role_permissions');
      if (raw) savedPermsMap = JSON.parse(raw);
    } catch (_) {}

    const roleCode = selectedUserRole?.code ||
      (typeof selectedUserObj?.role === 'string'
        ? selectedUserObj.role.toUpperCase().replace(/[^A-Z0-9]+/g, '_')
        : 'STANDARD');
    const roleName = selectedUserRole?.name || selectedUserObj?.role || 'Standard User';

    let perms = selectedUserRole?.permissions;
    const cached = selectedUserRole
      ? (savedPermsMap[selectedUserRole.id] || (selectedUserRole.code ? savedPermsMap[selectedUserRole.code] : null))
      : null;
    if (cached && typeof cached === 'object' && Object.keys(cached).length > 0) perms = cached;
    if (typeof perms === 'string') {
      try { perms = JSON.parse(perms); } catch (_) { perms = {}; }
    }

    // Strip internal dataRights key when inspecting functional permissions
    let matrixPerms = null;
    let isWildcard = roleCode === 'SYS_ADMIN' || roleCode === 'SUPER_ADMIN' || roleCode === 'PLATFORM_SUPER_ADMIN';

    if (Array.isArray(perms)) {
      if (perms.includes('*')) {
        isWildcard = true;
      } else if (perms.length > 0) {
        matrixPerms = {};
        perms.forEach(code => {
          const parts = String(code).toLowerCase().split('_');
          const modPrefix = parts[0];
          let modKey = modPrefix;
          if (['audit', 'verification'].includes(modPrefix)) modKey = 'stocktakes';
          if (['rtls', 'location', 'maps'].includes(modPrefix)) modKey = 'tracking';
          if (['users', 'roles', 'settings', 'admin'].includes(modPrefix)) modKey = 'administration';
          if (['work', 'orders', 'maintenance'].includes(modPrefix)) modKey = 'maintenance';
          if (['transfer', 'movement', 'movements'].includes(modPrefix)) modKey = 'movements';
          if (['tag', 'tagging', 'receive', 'receiving'].includes(modPrefix)) modKey = 'receiving';
          if (['report', 'reports'].includes(modPrefix)) modKey = 'reports';
          if (['discovery', 'auto_discovery'].includes(modPrefix)) modKey = 'discovery';
          if (['disposal', 'disposals', 'retire'].includes(modPrefix)) modKey = 'disposal';
          if (['master', 'master_data', 'master-data'].includes(modPrefix)) modKey = 'master-data';
          if (!matrixPerms[modKey]) matrixPerms[modKey] = [];
          matrixPerms[modKey].push(parts.slice(1).join('_') || 'View');
        });
      }
    } else if (perms && typeof perms === 'object') {
      const cleaned = { ...perms };
      delete cleaned.dataRights;
      matrixPerms = cleaned;
    }

    const hasConfiguredPerms = Boolean(
      matrixPerms !== null || (selectedUserRole && !selectedUserRole.isSystem)
    );
    const activeMatrix = matrixPerms || {};
    const hasGranularMaster = Boolean(Object.keys(activeMatrix).some(k => k.startsWith('master_data_')));

    const isModuleAllowedByRole = (mod) => {
      if (mod.id === 'dashboard') return false;
      if (isWildcard) return true;
      if (hasConfiguredPerms) {
        if (mod.id === 'master-data') {
          const parentActs = activeMatrix['master-data'] || activeMatrix.master_data;
          if (Array.isArray(parentActs) && parentActs.length > 0) return true;
          return Object.keys(activeMatrix).some(k => k.startsWith('master_data_') && Array.isArray(activeMatrix[k]) && activeMatrix[k].length > 0);
        }
        const acts = activeMatrix[mod.id] ||
          (mod.id === 'stocktakes' ? activeMatrix.audit : null) ||
          (mod.id === 'ai-assistant' ? (activeMatrix['ai-assistant'] || activeMatrix.reports) : null);
        if (Array.isArray(acts)) return acts.length > 0;
        return Boolean(acts);
      }
      if (roleCode === 'ASSET_ADMIN') return true;
      return !mod.roles || mod.roles.includes('*') || mod.roles.includes(roleCode);
    };

    const isMasterCatalogAllowed = (catalogKey) => {
      if (isWildcard) return true;
      if (!isModuleAllowedByRole({ id: 'master-data', roles: ['SYS_ADMIN', 'ASSET_ADMIN'] })) return false;
      if (hasConfiguredPerms && hasGranularMaster) {
        if (catalogKey === 'org') {
          return (activeMatrix.master_data_departments?.length > 0) || (activeMatrix['master_data_cost-centers']?.length > 0);
        }
        if (catalogKey === 'locations') {
          return activeMatrix.master_data_locations?.length > 0;
        }
        if (catalogKey === 'location-levels') {
          return activeMatrix['master_data_location-levels']?.length > 0;
        }
        if (catalogKey === 'taxonomy') {
          return (
            activeMatrix['master_data_asset-groups']?.length > 0 ||
            activeMatrix['master_data_sub-groups']?.length > 0 ||
            activeMatrix.master_data_categories?.length > 0 ||
            activeMatrix.master_data_subcategories?.length > 0
          );
        }
        if (catalogKey === 'manufacturers') {
          return (activeMatrix.master_data_manufacturers?.length > 0) || (activeMatrix.master_data_brands?.length > 0);
        }
        return Array.isArray(activeMatrix[`master_data_${catalogKey}`]) && activeMatrix[`master_data_${catalogKey}`].length > 0;
      }
      if (hasConfiguredPerms) {
        const parentActs = activeMatrix['master-data'] || activeMatrix.master_data;
        return Array.isArray(parentActs) && parentActs.length > 0;
      }
      return roleCode === 'ASSET_ADMIN';
    };

    const isSubScreenAllowed = (modId, sub) => {
      if (isWildcard) return true;
      const subLower = (sub.name || '').toLowerCase();
      if (subLower.includes('roles & permissions') || subLower.includes('user management') || subLower.includes('data rights')) {
        return roleCode === 'SYS_ADMIN';
      }
      if (hasConfiguredPerms) {
        const acts = activeMatrix[modId] ||
          (modId === 'stocktakes' ? activeMatrix.audit : null) ||
          (modId === 'ai-assistant' ? (activeMatrix['ai-assistant'] || activeMatrix.reports) : []);
        if (Array.isArray(acts)) {
          const lowerActs = acts.map(a => String(a).toLowerCase());
          if (lowerActs.length === 0) return false;
          if (subLower.includes('new') || subLower.includes('create') || subLower.includes('add')) {
            return lowerActs.some(a => ['create', 'receive', 'create audit'].includes(a));
          }
          if (subLower.includes('edit') || subLower.includes('update')) {
            return lowerActs.some(a => a === 'edit');
          }
          if (subLower.includes('approval') || subLower.includes('approve')) {
            return lowerActs.some(a => ['approve', 'approve disposal'].includes(a));
          }
          if (subLower.includes('bulk upload') || subLower.includes('import')) {
            return lowerActs.some(a => ['import', 'create'].includes(a));
          }
          return true;
        }
        return Boolean(acts);
      }
      if (roleCode === 'ASSET_ADMIN') return true;
      return !sub.roles || sub.roles.includes('*') || sub.roles.includes(roleCode);
    };

    const allowedMasterKeys = {
      org: isMasterCatalogAllowed('org'),
      locations: isMasterCatalogAllowed('locations'),
      'location-levels': isMasterCatalogAllowed('location-levels'),
      taxonomy: isMasterCatalogAllowed('taxonomy')
    };
    MASTER_CATALOG_DEFS.forEach(d => {
      allowedMasterKeys[d.key] = isMasterCatalogAllowed(d.key);
    });

    return {
      roleName,
      roleCode,
      isWildcard,
      isModuleAllowedByRole,
      isSubScreenAllowed,
      allowedMasterKeys
    };
  }, [selectedUserObj, selectedUserRole, currentUser?.companyId, currentUser?.company?.id]);

  const orderedModules = useMemo(
    () => NAV_STRUCTURE.filter(m => m.id !== 'dashboard'),
    []
  );

  const permittedModules = useMemo(
    () => orderedModules.filter(m => roleScopeInfo.isModuleAllowedByRole(m)),
    [orderedModules, roleScopeInfo]
  );

  const visibleMasterCardCount = useMemo(() => {
    let count = 0;
    if (roleScopeInfo.allowedMasterKeys.org) count += 1;
    if (roleScopeInfo.allowedMasterKeys.locations) count += 1;
    if (roleScopeInfo.allowedMasterKeys.taxonomy) count += 1;
    if (roleScopeInfo.allowedMasterKeys['location-levels']) count += LOCATION_LEVEL_DEFS.length;
    MASTER_CATALOG_DEFS.forEach(d => {
      if (roleScopeInfo.allowedMasterKeys[d.key]) count += 1;
    });
    return count;
  }, [roleScopeInfo]);

  const allMasterItemIdsMap = useMemo(() => {
    const map = {};
    MASTER_CATALOG_DEFS.forEach(def => {
      map[def.key] = (hierarchy[def.dataKey] || []).map(x => x.id);
    });
    map.brands = (hierarchy.brands || []).map(x => x.id);
    LOCATION_LEVEL_DEFS.forEach(def => {
      map[def.key] = (hierarchy.locationLevels?.[def.levelKey] || []).map(x => x.id);
    });
    Object.values(MODULE_OPERATIONAL_MAP).forEach(def => {
      map[def.scopeKey] = (hierarchy.operational?.[def.dataKey] || []).map(x => x.id);
    });
    return map;
  }, [hierarchy]);

  const buildFullMasterSelection = () => {
    const next = {};
    Object.entries(allMasterItemIdsMap).forEach(([k, ids]) => {
      next[k] = new Set(ids);
    });
    return next;
  };

  const allHierarchyIds = useMemo(() => {
    const cIds = new Set();
    const dIds = new Set();
    const sIds = new Set();
    (hierarchy.companies || []).forEach(c => {
      cIds.add(c.id);
      (c.departments || []).forEach(d => {
        dIds.add(d.id);
        (d.sections || []).forEach(s => sIds.add(s.id));
      });
    });

    const gIds = new Set();
    const sgIds = new Set();
    const catIds = new Set();
    const scatIds = new Set();
    (hierarchy.assetGroups || []).forEach(g => {
      gIds.add(g.id);
      (g.subGroups || []).forEach(sg => {
        sgIds.add(sg.id);
        (sg.categories || []).forEach(cat => {
          catIds.add(cat.id);
          (cat.subCategories || []).forEach(sc => scatIds.add(sc.id));
        });
      });
    });

    const aIds = new Set((hierarchy.assets || []).map(a => a.id));
    const locIds = new Set((hierarchy.locations || []).map(l => l.id));

    return { cIds, dIds, sIds, gIds, sgIds, catIds, scatIds, aIds, locIds };
  }, [hierarchy]);

  const buildFullModuleSelection = () => {
    const next = {};
    Object.entries(allModuleScreenMap).forEach(([k, paths]) => {
      next[k] = new Set(paths);
    });
    return next;
  };

  const applyRightsState = (r) => {
    const isAll = Boolean(r?.allAccess);
    setAllAccess(isAll);

    if (isAll) {
      setSelectedCompanyIds(new Set(allHierarchyIds.cIds));
      setSelectedDepartmentIds(new Set(allHierarchyIds.dIds));
      setSelectedSectionIds(new Set(allHierarchyIds.sIds));
      setSelectedGroupIds(new Set(allHierarchyIds.gIds));
      setSelectedSubGroupIds(new Set(allHierarchyIds.sgIds));
      setSelectedCategoryIds(new Set(allHierarchyIds.catIds));
      setSelectedSubCategoryIds(new Set(allHierarchyIds.scatIds));
      setSelectedAssetIds(new Set(allHierarchyIds.aIds));
      setSelectedSiteIds(new Set(allHierarchyIds.locIds));
      setSelectedMasterItems(buildFullMasterSelection());
      setSelectedModuleScreens(buildFullModuleSelection());
      return;
    }

    const cSet = new Set(r?.companyIds || []);
    const dSet = new Set(r?.departmentIds || []);
    const sSet = new Set(r?.sectionIds || []);

    (r?.scopes || []).forEach(sc => {
      if (sc.companyId) cSet.add(sc.companyId);
      if (sc.departmentId) dSet.add(sc.departmentId);
      if (sc.sectionId) sSet.add(sc.sectionId);

      const comp = hierarchy.companies.find(c => c.id === sc.companyId);
      if (comp && !sc.departmentId && !sc.sectionId) {
        (comp.departments || []).forEach(d => {
          dSet.add(d.id);
          (d.sections || []).forEach(s => sSet.add(s.id));
        });
      } else if (comp && sc.departmentId && !sc.sectionId) {
        const dept = (comp.departments || []).find(d => d.id === sc.departmentId);
        (dept?.sections || []).forEach(s => sSet.add(s.id));
      }
    });

    const gSet = new Set(r?.assetGroupIds || []);
    const sgSet = new Set(r?.assetSubGroupIds || []);
    const catSet = new Set(r?.categoryIds || []);
    const scatSet = new Set(r?.subCategoryIds || []);

    const taxScopes = Array.isArray(r?.taxonomyScopes) ? r.taxonomyScopes : [];
    if (taxScopes.length > 0) {
      taxScopes.forEach(ts => {
        if (ts.assetGroupId) gSet.add(ts.assetGroupId);
        if (ts.assetSubGroupId) sgSet.add(ts.assetSubGroupId);
        if (ts.categoryId) catSet.add(ts.categoryId);
        if (ts.subCategoryId) scatSet.add(ts.subCategoryId);

        const grp = hierarchy.assetGroups.find(g => g.id === ts.assetGroupId);
        if (grp && !ts.assetSubGroupId && !ts.categoryId && !ts.subCategoryId) {
          (grp.subGroups || []).forEach(sg => {
            sgSet.add(sg.id);
            (sg.categories || []).forEach(cat => {
              catSet.add(cat.id);
              (cat.subCategories || []).forEach(sc => scatSet.add(sc.id));
            });
          });
        } else if (grp && ts.assetSubGroupId && !ts.categoryId && !ts.subCategoryId) {
          const sg = (grp.subGroups || []).find(x => x.id === ts.assetSubGroupId);
          (sg?.categories || []).forEach(cat => {
            catSet.add(cat.id);
            (cat.subCategories || []).forEach(sc => scatSet.add(sc.id));
          });
        } else if (grp && ts.categoryId && !ts.subCategoryId) {
          const sg = (grp.subGroups || []).find(x => x.id === ts.assetSubGroupId);
          const cat = (sg?.categories || []).find(x => x.id === ts.categoryId);
          (cat?.subCategories || []).forEach(sc => scatSet.add(sc.id));
        }
      });
    } else if (gSet.size > 0 && sgSet.size === 0 && catSet.size === 0 && scatSet.size === 0) {
      gSet.forEach(gid => {
        const grp = hierarchy.assetGroups.find(g => g.id === gid);
        (grp?.subGroups || []).forEach(sg => {
          sgSet.add(sg.id);
          (sg.categories || []).forEach(cat => {
            catSet.add(cat.id);
            (cat.subCategories || []).forEach(sc => scatSet.add(sc.id));
          });
        });
      });
    }

    let aSet = new Set(r?.assetIds || []);
    if (!r?.assetRestricted && aSet.size === 0 && (gSet.size > 0 || sgSet.size > 0 || catSet.size > 0 || scatSet.size > 0)) {
      (hierarchy.assets || []).forEach(a => {
        if (
          (a.subCategoryId && scatSet.has(a.subCategoryId)) ||
          (a.categoryId && catSet.has(a.categoryId) && (!a.subCategoryId || scatSet.size === 0 || scatSet.has(a.subCategoryId))) ||
          (a.subGroupId && sgSet.has(a.subGroupId)) ||
          (a.groupId && gSet.has(a.groupId))
        ) {
          aSet.add(a.id);
        }
      });
    }

    const locSet = r?.siteRestricted
      ? new Set(r?.siteIds || [])
      : (Array.isArray(r?.siteIds) && r.siteIds.length > 0
          ? new Set(r.siteIds)
          : new Set(allHierarchyIds.locIds));

    const masterMap = buildFullMasterSelection();
    if (r?.masterScopes && typeof r.masterScopes === 'object') {
      Object.entries(r.masterScopes).forEach(([k, arr]) => {
        if (Array.isArray(arr)) {
          masterMap[k] = new Set(arr);
        }
      });
    }

    let modMap = buildFullModuleSelection();
    if (r?.moduleScopes && typeof r.moduleScopes === 'object') {
      modMap = {};
      Object.keys(allModuleScreenMap).forEach(k => {
        const arr = r.moduleScopes[k];
        modMap[k] = new Set(Array.isArray(arr) ? arr : []);
      });
    }

    setSelectedCompanyIds(cSet);
    setSelectedDepartmentIds(dSet);
    setSelectedSectionIds(sSet);
    setSelectedGroupIds(gSet);
    setSelectedSubGroupIds(sgSet);
    setSelectedCategoryIds(catSet);
    setSelectedSubCategoryIds(scatSet);
    setSelectedAssetIds(aSet);
    setSelectedSiteIds(locSet);
    setSelectedMasterItems(masterMap);
    setSelectedModuleScreens(modMap);
  };

  useEffect(() => {
    if (isLoadingHierarchy) return;
    if (!currentTargetId) {
      setIsLoadingRights(false);
      setLoadedRightsForTargetId('');
      return;
    }
    let isMounted = true;
    async function loadRights() {
      setIsLoadingRights(true);
      try {
        const res = await api.get(`/admin/data-rights?userId=${encodeURIComponent(currentTargetId)}`);
        if (isMounted) {
          if (res?.success && res.dataRights) {
            applyRightsState(res.dataRights);
          } else {
            applyRightsState({ allAccess: true });
          }
          setLoadedRightsForTargetId(currentTargetId);
        }
      } catch (_) {
        if (isMounted) {
          applyRightsState({ allAccess: true });
          setLoadedRightsForTargetId(currentTargetId);
        }
      } finally {
        if (isMounted) setIsLoadingRights(false);
      }
    }
    loadRights();
    return () => { isMounted = false; };
  }, [currentTargetId, isLoadingHierarchy]);

  const prepareGranularSets = () => {
    const cloneMap = (src) => {
      const cloned = {};
      Object.entries(src).forEach(([k, set]) => { cloned[k] = new Set(set); });
      return cloned;
    };
    if (!allAccess) {
      return {
        cSet: new Set(selectedCompanyIds),
        dSet: new Set(selectedDepartmentIds),
        sSet: new Set(selectedSectionIds),
        gSet: new Set(selectedGroupIds),
        sgSet: new Set(selectedSubGroupIds),
        catSet: new Set(selectedCategoryIds),
        scatSet: new Set(selectedSubCategoryIds),
        aSet: new Set(selectedAssetIds),
        locSet: new Set(selectedSiteIds),
        masterMap: cloneMap(selectedMasterItems),
        modMap: cloneMap(selectedModuleScreens)
      };
    }
    setAllAccess(false);
    return {
      cSet: new Set(allHierarchyIds.cIds),
      dSet: new Set(allHierarchyIds.dIds),
      sSet: new Set(allHierarchyIds.sIds),
      gSet: new Set(allHierarchyIds.gIds),
      sgSet: new Set(allHierarchyIds.sgIds),
      catSet: new Set(allHierarchyIds.catIds),
      scatSet: new Set(allHierarchyIds.scatIds),
      aSet: new Set(allHierarchyIds.aIds),
      locSet: new Set(allHierarchyIds.locIds),
      masterMap: buildFullMasterSelection(),
      modMap: buildFullModuleSelection()
    };
  };

  const commitAllSets = ({ cSet, dSet, sSet, gSet, sgSet, catSet, scatSet, aSet, locSet, masterMap, modMap }) => {
    setSelectedCompanyIds(cSet);
    setSelectedDepartmentIds(dSet);
    setSelectedSectionIds(sSet);
    setSelectedGroupIds(gSet);
    setSelectedSubGroupIds(sgSet);
    setSelectedCategoryIds(catSet);
    setSelectedSubCategoryIds(scatSet);
    setSelectedAssetIds(aSet);
    setSelectedSiteIds(locSet);
    setSelectedMasterItems(masterMap);
    setSelectedModuleScreens(modMap);
  };

  // ── Organization Parent -> Child Cascading ────────────────────────────────
  const isDepartmentChecked = (dept) => {
    if (allAccess) return true;
    const secs = dept.sections || [];
    if (secs.length === 0) return selectedDepartmentIds.has(dept.id);
    return secs.every(s => selectedSectionIds.has(s.id));
  };
  const isDepartmentIndeterminate = (dept) => {
    if (allAccess || isDepartmentChecked(dept)) return false;
    return (dept.sections || []).some(s => selectedSectionIds.has(s.id));
  };
  const isCompanyChecked = (comp) => {
    if (allAccess) return true;
    const depts = comp.departments || [];
    if (depts.length === 0) return selectedCompanyIds.has(comp.id);
    return depts.every(d => isDepartmentChecked(d));
  };
  const isCompanyIndeterminate = (comp) => {
    if (allAccess || isCompanyChecked(comp)) return false;
    const depts = comp.departments || [];
    return selectedCompanyIds.has(comp.id) || depts.some(d => isDepartmentChecked(d) || isDepartmentIndeterminate(d));
  };
  const isOrgSectionChecked = () => allAccess || (hierarchy.companies.length > 0 && hierarchy.companies.every(c => isCompanyChecked(c)));

  const handleToggleAllOrgs = () => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isOrgSectionChecked();
    if (currentlyChecked) {
      state.cSet.clear(); state.dSet.clear(); state.sSet.clear();
    } else {
      state.cSet = new Set(allHierarchyIds.cIds);
      state.dSet = new Set(allHierarchyIds.dIds);
      state.sSet = new Set(allHierarchyIds.sIds);
    }
    commitAllSets(state);
  };

  const handleToggleCompany = (comp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isCompanyChecked(comp);
    if (currentlyChecked) {
      state.cSet.delete(comp.id);
      (comp.departments || []).forEach(d => {
        state.dSet.delete(d.id);
        (d.sections || []).forEach(s => state.sSet.delete(s.id));
      });
    } else {
      state.cSet.add(comp.id);
      (comp.departments || []).forEach(d => {
        state.dSet.add(d.id);
        (d.sections || []).forEach(s => state.sSet.add(s.id));
      });
    }
    commitAllSets(state);
  };

  const handleToggleDepartment = (dept, comp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isDepartmentChecked(dept);
    if (currentlyChecked) {
      state.dSet.delete(dept.id);
      (dept.sections || []).forEach(s => state.sSet.delete(s.id));
      const anySiblingDept = (comp.departments || []).some(d => d.id !== dept.id && (state.dSet.has(d.id) || (d.sections || []).some(s => state.sSet.has(s.id))));
      if (!anySiblingDept) state.cSet.delete(comp.id);
    } else {
      state.cSet.add(comp.id);
      state.dSet.add(dept.id);
      (dept.sections || []).forEach(s => state.sSet.add(s.id));
    }
    commitAllSets(state);
  };

  const handleToggleSection = (sec, dept, comp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || state.sSet.has(sec.id);
    if (currentlyChecked) {
      state.sSet.delete(sec.id);
      if (!(dept.sections || []).some(s => state.sSet.has(s.id))) state.dSet.delete(dept.id);
      const anyCompDept = (comp.departments || []).some(d => state.dSet.has(d.id) || (d.sections || []).some(s => state.sSet.has(s.id)));
      if (!anyCompDept) state.cSet.delete(comp.id);
    } else {
      state.cSet.add(comp.id);
      state.dSet.add(dept.id);
      state.sSet.add(sec.id);
    }
    commitAllSets(state);
  };

  // ── Taxonomy & Assets Parent -> Child Cascading ───────────────────────────
  const assetsByCategory = useMemo(() => {
    const map = new Map();
    (hierarchy.assets || []).forEach(a => {
      if (a.categoryId) {
        if (!map.has(a.categoryId)) map.set(a.categoryId, []);
        map.get(a.categoryId).push(a);
      }
    });
    return map;
  }, [hierarchy.assets]);

  const assetsBySubCategory = useMemo(() => {
    const map = new Map();
    (hierarchy.assets || []).forEach(a => {
      if (a.subCategoryId) {
        if (!map.has(a.subCategoryId)) map.set(a.subCategoryId, []);
        map.get(a.subCategoryId).push(a);
      }
    });
    return map;
  }, [hierarchy.assets]);

  const getDirectAssetsOfCategory = (catId) =>
    (assetsByCategory.get(catId) || []).filter(a => !a.subCategoryId || !allHierarchyIds.scatIds.has(a.subCategoryId));

  const isSubCategoryChecked = (scat) => {
    if (allAccess) return true;
    const scatAssets = assetsBySubCategory.get(scat.id) || [];
    if (scatAssets.length === 0) return selectedSubCategoryIds.has(scat.id);
    return selectedSubCategoryIds.has(scat.id) && scatAssets.every(a => selectedAssetIds.has(a.id));
  };
  const isSubCategoryIndeterminate = (scat) => {
    if (allAccess || isSubCategoryChecked(scat)) return false;
    return (assetsBySubCategory.get(scat.id) || []).some(a => selectedAssetIds.has(a.id));
  };
  const isCategoryChecked = (cat) => {
    if (allAccess) return true;
    const subCats = cat.subCategories || [];
    const directAssets = getDirectAssetsOfCategory(cat.id);
    if (subCats.length === 0 && directAssets.length === 0) return selectedCategoryIds.has(cat.id);
    return selectedCategoryIds.has(cat.id) && subCats.every(sc => isSubCategoryChecked(sc)) && directAssets.every(a => selectedAssetIds.has(a.id));
  };
  const isCategoryIndeterminate = (cat) => {
    if (allAccess || isCategoryChecked(cat)) return false;
    return (cat.subCategories || []).some(sc => isSubCategoryChecked(sc) || isSubCategoryIndeterminate(sc) || selectedSubCategoryIds.has(sc.id)) ||
      getDirectAssetsOfCategory(cat.id).some(a => selectedAssetIds.has(a.id));
  };
  const isSubGroupChecked = (sg) => {
    if (allAccess) return true;
    const cats = sg.categories || [];
    if (cats.length === 0) return selectedSubGroupIds.has(sg.id);
    return cats.every(c => isCategoryChecked(c));
  };
  const isSubGroupIndeterminate = (sg) => {
    if (allAccess || isSubGroupChecked(sg)) return false;
    return (sg.categories || []).some(c => isCategoryChecked(c) || isCategoryIndeterminate(c));
  };
  const isGroupChecked = (grp) => {
    if (allAccess) return true;
    const sgs = grp.subGroups || [];
    if (sgs.length === 0) return selectedGroupIds.has(grp.id);
    return sgs.every(sg => isSubGroupChecked(sg));
  };
  const isGroupIndeterminate = (grp) => {
    if (allAccess || isGroupChecked(grp)) return false;
    return (grp.subGroups || []).some(sg => isSubGroupChecked(sg) || isSubGroupIndeterminate(sg));
  };
  const isTaxSectionChecked = () => allAccess || (hierarchy.assetGroups.length > 0 && hierarchy.assetGroups.every(g => isGroupChecked(g)));

  const handleToggleAllTaxonomy = () => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isTaxSectionChecked();
    if (currentlyChecked) {
      state.gSet.clear(); state.sgSet.clear(); state.catSet.clear(); state.scatSet.clear(); state.aSet.clear();
    } else {
      state.gSet = new Set(allHierarchyIds.gIds);
      state.sgSet = new Set(allHierarchyIds.sgIds);
      state.catSet = new Set(allHierarchyIds.catIds);
      state.scatSet = new Set(allHierarchyIds.scatIds);
      state.aSet = new Set(allHierarchyIds.aIds);
    }
    commitAllSets(state);
  };

  const handleToggleGroup = (grp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isGroupChecked(grp);
    if (currentlyChecked) {
      state.gSet.delete(grp.id);
      (grp.subGroups || []).forEach(sg => {
        state.sgSet.delete(sg.id);
        (sg.categories || []).forEach(c => {
          state.catSet.delete(c.id);
          (c.subCategories || []).forEach(sc => state.scatSet.delete(sc.id));
          (assetsByCategory.get(c.id) || []).forEach(a => state.aSet.delete(a.id));
        });
      });
    } else {
      state.gSet.add(grp.id);
      (grp.subGroups || []).forEach(sg => {
        state.sgSet.add(sg.id);
        (sg.categories || []).forEach(c => {
          state.catSet.add(c.id);
          (c.subCategories || []).forEach(sc => state.scatSet.add(sc.id));
          (assetsByCategory.get(c.id) || []).forEach(a => state.aSet.add(a.id));
        });
      });
    }
    commitAllSets(state);
  };

  const handleToggleSubGroup = (sg, grp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isSubGroupChecked(sg);
    if (currentlyChecked) {
      state.sgSet.delete(sg.id);
      (sg.categories || []).forEach(c => {
        state.catSet.delete(c.id);
        (c.subCategories || []).forEach(sc => state.scatSet.delete(sc.id));
        (assetsByCategory.get(c.id) || []).forEach(a => state.aSet.delete(a.id));
      });
      if (!(grp.subGroups || []).some(x => x.id !== sg.id && (state.sgSet.has(x.id) || (x.categories || []).some(c => state.catSet.has(c.id))))) {
        state.gSet.delete(grp.id);
      }
    } else {
      state.gSet.add(grp.id);
      state.sgSet.add(sg.id);
      (sg.categories || []).forEach(c => {
        state.catSet.add(c.id);
        (c.subCategories || []).forEach(sc => state.scatSet.add(sc.id));
        (assetsByCategory.get(c.id) || []).forEach(a => state.aSet.add(a.id));
      });
    }
    commitAllSets(state);
  };

  const handleToggleCategory = (cat, sg, grp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isCategoryChecked(cat);
    if (currentlyChecked) {
      state.catSet.delete(cat.id);
      (cat.subCategories || []).forEach(sc => state.scatSet.delete(sc.id));
      (assetsByCategory.get(cat.id) || []).forEach(a => state.aSet.delete(a.id));
      if (!(sg.categories || []).some(c => state.catSet.has(c.id))) state.sgSet.delete(sg.id);
      if (!(grp.subGroups || []).some(x => state.sgSet.has(x.id) || (x.categories || []).some(c => state.catSet.has(c.id)))) state.gSet.delete(grp.id);
    } else {
      state.gSet.add(grp.id);
      state.sgSet.add(sg.id);
      state.catSet.add(cat.id);
      (cat.subCategories || []).forEach(sc => state.scatSet.add(sc.id));
      (assetsByCategory.get(cat.id) || []).forEach(a => state.aSet.add(a.id));
    }
    commitAllSets(state);
  };

  const handleToggleSubCategory = (scat, cat, sg, grp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isSubCategoryChecked(scat);
    const scatAssets = assetsBySubCategory.get(scat.id) || [];
    if (currentlyChecked) {
      state.scatSet.delete(scat.id);
      scatAssets.forEach(a => state.aSet.delete(a.id));
      if (!(cat.subCategories || []).some(s => state.scatSet.has(s.id)) && !getDirectAssetsOfCategory(cat.id).some(a => state.aSet.has(a.id))) {
        state.catSet.delete(cat.id);
      }
      if (!(sg.categories || []).some(c => state.catSet.has(c.id))) state.sgSet.delete(sg.id);
      if (!(grp.subGroups || []).some(x => state.sgSet.has(x.id) || (x.categories || []).some(c => state.catSet.has(c.id)))) state.gSet.delete(grp.id);
    } else {
      state.gSet.add(grp.id);
      state.sgSet.add(sg.id);
      state.catSet.add(cat.id);
      state.scatSet.add(scat.id);
      scatAssets.forEach(a => state.aSet.add(a.id));
    }
    commitAllSets(state);
  };

  const handleToggleAsset = (asset, scat, cat, sg, grp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || state.aSet.has(asset.id);
    const childAssets = (hierarchy.assets || []).filter(x => x.parentAssetId === asset.id);

    if (currentlyChecked) {
      state.aSet.delete(asset.id);
      childAssets.forEach(ca => state.aSet.delete(ca.id));
      if (scat && !(assetsBySubCategory.get(scat.id) || []).some(a => state.aSet.has(a.id))) state.scatSet.delete(scat.id);
      if (cat) {
        const anyCatChild = (cat.subCategories || []).some(sc => state.scatSet.has(sc.id)) || getDirectAssetsOfCategory(cat.id).some(a => state.aSet.has(a.id));
        if (!anyCatChild) state.catSet.delete(cat.id);
      }
      if (sg && !(sg.categories || []).some(c => state.catSet.has(c.id))) state.sgSet.delete(sg.id);
      if (grp && !(grp.subGroups || []).some(x => state.sgSet.has(x.id) || (x.categories || []).some(c => state.catSet.has(c.id)))) state.gSet.delete(grp.id);
    } else {
      if (grp) state.gSet.add(grp.id);
      if (sg) state.sgSet.add(sg.id);
      if (cat) state.catSet.add(cat.id);
      if (scat) state.scatSet.add(scat.id);
      state.aSet.add(asset.id);
      childAssets.forEach(ca => state.aSet.add(ca.id));
    }
    commitAllSets(state);
  };

  // ── Locations & Location Levels ───────────────────────────────────────────
  const getLocationChildren = (loc) => (hierarchy.locations || []).filter(
    l => l.parentLocation && l.parentLocation !== '-' &&
      (l.parentLocation === loc.name || l.parentLocation === loc.id || l.parentLocation === loc.code)
  );
  const isSitesSectionChecked = () => allAccess || (hierarchy.locations.length > 0 && hierarchy.locations.every(l => selectedSiteIds.has(l.id)));
  const handleToggleAllSites = () => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isSitesSectionChecked();
    state.locSet = currentlyChecked ? new Set() : new Set(allHierarchyIds.locIds);
    commitAllSets(state);
  };
  const handleToggleLocation = (loc) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || state.locSet.has(loc.id);
    const collectChildren = (parentLoc, acc = []) => {
      getLocationChildren(parentLoc).forEach(k => {
        if (!acc.includes(k.id)) {
          acc.push(k.id);
          collectChildren(k, acc);
        }
      });
      return acc;
    };
    const childIds = collectChildren(loc);
    if (currentlyChecked) {
      state.locSet.delete(loc.id);
      childIds.forEach(cid => state.locSet.delete(cid));
    } else {
      state.locSet.add(loc.id);
      childIds.forEach(cid => state.locSet.add(cid));
    }
    commitAllSets(state);
  };

  // ── Catalog Cards (Master Data & Operational) ─────────────────────────────
  const isCatalogChecked = (scopeKey) => {
    if (allAccess) return true;
    const allIds = allMasterItemIdsMap[scopeKey] || [];
    if (allIds.length === 0) return false;
    const sel = selectedMasterItems[scopeKey];
    return Boolean(sel && allIds.every(id => sel.has(id)));
  };

  const handleToggleCatalogParent = (scopeKey) => {
    const state = prepareGranularSets();
    const allIds = allMasterItemIdsMap[scopeKey] || [];
    const currentlyChecked = allAccess || isCatalogChecked(scopeKey);
    state.masterMap[scopeKey] = currentlyChecked ? new Set() : new Set(allIds);
    if (scopeKey === 'manufacturers') {
      state.masterMap.brands = currentlyChecked ? new Set() : new Set(allMasterItemIdsMap.brands || []);
    }
    commitAllSets(state);
  };

  const handleToggleCatalogItem = (scopeKey, itemId) => {
    const state = prepareGranularSets();
    const sel = new Set(state.masterMap[scopeKey] || []);
    const willSelect = !sel.has(itemId);
    if (willSelect) sel.add(itemId);
    else sel.delete(itemId);
    state.masterMap[scopeKey] = sel;

    if (scopeKey === 'manufacturers') {
      const childBrandIds = (hierarchy.brands || []).filter(b => b.manufacturerId === itemId).map(b => b.id);
      const bSel = new Set(state.masterMap.brands || []);
      childBrandIds.forEach(bid => (willSelect ? bSel.add(bid) : bSel.delete(bid)));
      state.masterMap.brands = bSel;
    }
    commitAllSets(state);
  };

  // Master Data Accordion Parent Select All / Deselect All (scoped to Role's permitted catalogs)
  const isAllMasterDataSelected = useMemo(() => {
    if (allAccess) return true;
    const keys = roleScopeInfo.allowedMasterKeys;
    const orgOk = !keys.org || hierarchy.companies.length === 0 || isOrgSectionChecked();
    const taxOk = !keys.taxonomy || hierarchy.assetGroups.length === 0 || isTaxSectionChecked();
    const locOk = !keys.locations || hierarchy.locations.length === 0 || isSitesSectionChecked();
    const lvlOk = !keys['location-levels'] || LOCATION_LEVEL_DEFS.every(d => (allMasterItemIdsMap[d.key] || []).length === 0 || isCatalogChecked(d.key));
    const catOk = MASTER_CATALOG_DEFS.every(d => !keys[d.key] || (allMasterItemIdsMap[d.key] || []).length === 0 || isCatalogChecked(d.key));
    return orgOk && taxOk && locOk && lvlOk && catOk;
  }, [allAccess, hierarchy, roleScopeInfo, selectedCompanyIds, selectedDepartmentIds, selectedSectionIds, selectedGroupIds, selectedSubGroupIds, selectedCategoryIds, selectedSubCategoryIds, selectedAssetIds, selectedSiteIds, selectedMasterItems]);

  const handleToggleAllMasterData = () => {
    const state = prepareGranularSets();
    const deselect = isAllMasterDataSelected;
    const keys = roleScopeInfo.allowedMasterKeys;
    if (deselect) {
      if (keys.org) { state.cSet.clear(); state.dSet.clear(); state.sSet.clear(); }
      if (keys.taxonomy) { state.gSet.clear(); state.sgSet.clear(); state.catSet.clear(); state.scatSet.clear(); state.aSet.clear(); }
      if (keys.locations) state.locSet.clear();
      if (keys['location-levels']) {
        LOCATION_LEVEL_DEFS.forEach(d => { state.masterMap[d.key] = new Set(); });
      }
      MASTER_CATALOG_DEFS.forEach(d => {
        if (keys[d.key]) {
          state.masterMap[d.key] = new Set();
          if (d.key === 'manufacturers') state.masterMap.brands = new Set();
        }
      });
    } else {
      if (keys.org) {
        state.cSet = new Set(allHierarchyIds.cIds);
        state.dSet = new Set(allHierarchyIds.dIds);
        state.sSet = new Set(allHierarchyIds.sIds);
      }
      if (keys.taxonomy) {
        state.gSet = new Set(allHierarchyIds.gIds);
        state.sgSet = new Set(allHierarchyIds.sgIds);
        state.catSet = new Set(allHierarchyIds.catIds);
        state.scatSet = new Set(allHierarchyIds.scatIds);
        state.aSet = new Set(allHierarchyIds.aIds);
      }
      if (keys.locations) state.locSet = new Set(allHierarchyIds.locIds);
      if (keys['location-levels']) {
        LOCATION_LEVEL_DEFS.forEach(d => { state.masterMap[d.key] = new Set(allMasterItemIdsMap[d.key] || []); });
      }
      MASTER_CATALOG_DEFS.forEach(d => {
        if (keys[d.key]) {
          state.masterMap[d.key] = new Set(allMasterItemIdsMap[d.key] || []);
          if (d.key === 'manufacturers') state.masterMap.brands = new Set(allMasterItemIdsMap.brands || []);
        }
      });
    }
    commitAllSets(state);
  };

  // Module Accordion helpers
  const getAllowedPathsForModule = (mod) => {
    if (mod.subItems && mod.subItems.length > 0) {
      const allowed = mod.subItems.filter(sub => roleScopeInfo.isSubScreenAllowed(mod.id, sub));
      return allowed.map(s => s.path);
    }
    return allModuleScreenMap[mod.id] || [];
  };

  const isModuleChecked = (mod) => {
    if (mod.id === 'master-data') return isAllMasterDataSelected;
    if (allAccess) return true;
    const allPaths = getAllowedPathsForModule(mod);
    const sel = selectedModuleScreens[mod.id];
    const screensOk = allPaths.length === 0 || Boolean(sel && allPaths.every(p => sel.has(p)));
    const opDef = MODULE_OPERATIONAL_MAP[mod.id];
    const opOk = !opDef || (allMasterItemIdsMap[opDef.scopeKey] || []).length === 0 || isCatalogChecked(opDef.scopeKey);
    const assetsOk = mod.id !== 'assets' || hierarchy.assets.length === 0 || hierarchy.assets.every(a => selectedAssetIds.has(a.id));
    return screensOk && opOk && assetsOk;
  };

  const handleToggleModule = (mod) => {
    if (mod.id === 'master-data') {
      handleToggleAllMasterData();
      return;
    }
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isModuleChecked(mod);
    const allPaths = getAllowedPathsForModule(mod);
    state.modMap[mod.id] = currentlyChecked ? new Set() : new Set(allPaths);

    const opDef = MODULE_OPERATIONAL_MAP[mod.id];
    if (opDef) {
      state.masterMap[opDef.scopeKey] = currentlyChecked ? new Set() : new Set(allMasterItemIdsMap[opDef.scopeKey] || []);
    }
    if (mod.id === 'assets') {
      if (currentlyChecked) {
        state.gSet.clear(); state.sgSet.clear(); state.catSet.clear(); state.scatSet.clear(); state.aSet.clear();
      } else {
        state.gSet = new Set(allHierarchyIds.gIds);
        state.sgSet = new Set(allHierarchyIds.sgIds);
        state.catSet = new Set(allHierarchyIds.catIds);
        state.scatSet = new Set(allHierarchyIds.scatIds);
        state.aSet = new Set(allHierarchyIds.aIds);
      }
    }
    commitAllSets(state);
  };

  const handleToggleModuleScreen = (mod, screenPath) => {
    const state = prepareGranularSets();
    const sel = new Set(state.modMap[mod.id] || []);
    if (sel.has(screenPath)) sel.delete(screenPath);
    else sel.add(screenPath);
    state.modMap[mod.id] = sel;
    commitAllSets(state);
  };

  const handleSelectAll = () => {
    setAllAccess(true);
    setSelectedCompanyIds(new Set(allHierarchyIds.cIds));
    setSelectedDepartmentIds(new Set(allHierarchyIds.dIds));
    setSelectedSectionIds(new Set(allHierarchyIds.sIds));
    setSelectedGroupIds(new Set(allHierarchyIds.gIds));
    setSelectedSubGroupIds(new Set(allHierarchyIds.sgIds));
    setSelectedCategoryIds(new Set(allHierarchyIds.catIds));
    setSelectedSubCategoryIds(new Set(allHierarchyIds.scatIds));
    setSelectedAssetIds(new Set(allHierarchyIds.aIds));
    setSelectedSiteIds(new Set(allHierarchyIds.locIds));
    setSelectedMasterItems(buildFullMasterSelection());
    setSelectedModuleScreens(buildFullModuleSelection());
  };

  const handleClearAll = () => {
    setAllAccess(false);
    setSelectedCompanyIds(new Set());
    setSelectedDepartmentIds(new Set());
    setSelectedSectionIds(new Set());
    setSelectedGroupIds(new Set());
    setSelectedSubGroupIds(new Set());
    setSelectedCategoryIds(new Set());
    setSelectedSubCategoryIds(new Set());
    setSelectedAssetIds(new Set());
    setSelectedSiteIds(new Set());
    const emptyMaster = {};
    Object.keys(allMasterItemIdsMap).forEach(k => { emptyMaster[k] = new Set(); });
    setSelectedMasterItems(emptyMaster);
    const emptyMods = {};
    Object.keys(allModuleScreenMap).forEach(k => { emptyMods[k] = new Set(); });
    setSelectedModuleScreens(emptyMods);
  };

  const handleReset = async () => {
    if (!currentTargetId) return;
    try {
      const res = await api.get(`/admin/data-rights?userId=${encodeURIComponent(currentTargetId)}`);
      if (res?.dataRights) {
        applyRightsState(res.dataRights);
        showToast('Reset to saved data rights');
      }
    } catch (err) {
      showToast(err.message || 'Failed to reset', 'error');
    }
  };

  const handleSaveDataRights = async () => {
    if (!currentTargetId) {
      showToast('Please select a user or role first', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const scopes = [];
      (hierarchy.companies || []).forEach(comp => {
        if (isCompanyChecked(comp) && (comp.departments || []).length > 0) {
          scopes.push({ companyId: comp.id, departmentId: null, sectionId: null });
          return;
        }
        if ((comp.departments || []).length === 0 && selectedCompanyIds.has(comp.id)) {
          scopes.push({ companyId: comp.id, departmentId: null, sectionId: null });
          return;
        }
        (comp.departments || []).forEach(dept => {
          if (isDepartmentChecked(dept)) {
            scopes.push({ companyId: comp.id, departmentId: dept.id, sectionId: null });
            return;
          }
          (dept.sections || []).forEach(sec => {
            if (selectedSectionIds.has(sec.id)) {
              scopes.push({ companyId: comp.id, departmentId: dept.id, sectionId: sec.id });
            }
          });
        });
      });

      const taxonomyScopes = [];
      let hasPartialAssetPick = false;
      (hierarchy.assetGroups || []).forEach(grp => {
        if (isGroupChecked(grp) && (grp.subGroups || []).length > 0) {
          taxonomyScopes.push({ assetGroupId: grp.id, assetSubGroupId: null, categoryId: null, subCategoryId: null });
          return;
        }
        if ((grp.subGroups || []).length === 0 && selectedGroupIds.has(grp.id)) {
          taxonomyScopes.push({ assetGroupId: grp.id, assetSubGroupId: null, categoryId: null, subCategoryId: null });
          return;
        }
        (grp.subGroups || []).forEach(sg => {
          if (isSubGroupChecked(sg)) {
            taxonomyScopes.push({ assetGroupId: grp.id, assetSubGroupId: sg.id, categoryId: null, subCategoryId: null });
            return;
          }
          (sg.categories || []).forEach(cat => {
            if (isCategoryChecked(cat)) {
              taxonomyScopes.push({ assetGroupId: grp.id, assetSubGroupId: sg.id, categoryId: cat.id, subCategoryId: null });
              return;
            }
            const subCats = cat.subCategories || [];
            let pushedSub = false;
            subCats.forEach(sc => {
              if (isSubCategoryChecked(sc)) {
                taxonomyScopes.push({ assetGroupId: grp.id, assetSubGroupId: sg.id, categoryId: cat.id, subCategoryId: sc.id });
                pushedSub = true;
              } else if (isSubCategoryIndeterminate(sc)) {
                hasPartialAssetPick = true;
                taxonomyScopes.push({ assetGroupId: grp.id, assetSubGroupId: sg.id, categoryId: cat.id, subCategoryId: sc.id });
                pushedSub = true;
              }
            });
            if (!pushedSub && isCategoryIndeterminate(cat)) {
              hasPartialAssetPick = true;
              taxonomyScopes.push({ assetGroupId: grp.id, assetSubGroupId: sg.id, categoryId: cat.id, subCategoryId: null });
            }
          });
        });
      });

      const taxonomyMatchedAssetIds = new Set();
      (hierarchy.assets || []).forEach(a => {
        if (
          (a.subCategoryId && selectedSubCategoryIds.has(a.subCategoryId)) ||
          (a.categoryId && selectedCategoryIds.has(a.categoryId) && (!a.subCategoryId || selectedSubCategoryIds.size === 0 || selectedSubCategoryIds.has(a.subCategoryId))) ||
          (a.subGroupId && selectedSubGroupIds.has(a.subGroupId)) ||
          (a.groupId && selectedGroupIds.has(a.groupId))
        ) {
          taxonomyMatchedAssetIds.add(a.id);
        }
      });
      const assetSetsMatchTaxonomy =
        taxonomyMatchedAssetIds.size === selectedAssetIds.size &&
        Array.from(taxonomyMatchedAssetIds).every(id => selectedAssetIds.has(id));
      const assetRestricted = !allAccess && (hasPartialAssetPick || !assetSetsMatchTaxonomy);
      const explicitAssetIds = assetRestricted ? Array.from(selectedAssetIds) : [];

      const allSitesSelected = allAccess || (
        hierarchy.locations.length > 0
          ? hierarchy.locations.every(l => selectedSiteIds.has(l.id))
          : selectedSiteIds.size === 0
      );
      const siteRestricted = !allAccess && !allSitesSelected;
      const explicitSiteIds = siteRestricted ? Array.from(selectedSiteIds) : [];

      let masterScopesPayload = null;
      if (!allAccess) {
        const narrowed = {};
        Object.entries(allMasterItemIdsMap).forEach(([key, allIds]) => {
          if (allIds.length > 0) {
            const selSet = selectedMasterItems[key] || new Set();
            const isFull = allIds.every(id => selSet.has(id));
            if (!isFull) {
              narrowed[key] = Array.from(selSet);
            }
          }
        });
        if (Object.keys(narrowed).length > 0) {
          masterScopesPayload = narrowed;
        }
      }

      const locationLevelIds = [];
      LOCATION_LEVEL_DEFS.forEach(d => {
        (selectedMasterItems[d.key] || new Set()).forEach(id => locationLevelIds.push(id));
      });

      const isMasterTabEnabledBySelection = (tab) => {
        switch (tab) {
          case 'asset-groups':
            return hierarchy.assetGroups.length === 0 || selectedGroupIds.size > 0;
          case 'sub-groups':
            return allHierarchyIds.sgIds.size === 0 || selectedSubGroupIds.size > 0;
          case 'categories':
            return allHierarchyIds.catIds.size === 0 || selectedCategoryIds.size > 0;
          case 'subcategories':
            return allHierarchyIds.scatIds.size === 0 || selectedSubCategoryIds.size > 0;
          case 'departments':
            return hierarchy.companies.length === 0 || selectedDepartmentIds.size > 0 || (selectedCompanyIds.size > 0 && allHierarchyIds.dIds.size === 0);
          case 'cost-centers':
            return allHierarchyIds.sIds.size === 0 || selectedSectionIds.size > 0;
          case 'locations':
            return hierarchy.locations.length === 0 || selectedSiteIds.size > 0;
          default: {
            const ids = allMasterItemIdsMap[tab] || [];
            return ids.length === 0 || (selectedMasterItems[tab]?.size || 0) > 0;
          }
        }
      };

      const computeMasterDataAllowedPaths = (mod) => {
        const subs = (mod.subItems || []).filter(sub => roleScopeInfo.isSubScreenAllowed('master-data', sub));
        if (allAccess) return subs.map(s => s.path);
        return subs
          .filter(sub => {
            const match = sub.path.match(/tab=([^&]+)/);
            const tab = match ? match[1] : '';
            return !tab || isMasterTabEnabledBySelection(tab);
          })
          .map(s => s.path);
      };

      const allModsSelected = allAccess || permittedModules.every(m => {
        if (m.id === 'master-data') return isAllMasterDataSelected;
        const allowedSubs = m.subItems ? m.subItems.filter(sub => roleScopeInfo.isSubScreenAllowed(m.id, sub)) : [];
        const allPaths = allowedSubs.length > 0 ? allowedSubs.map(s => s.path) : (allModuleScreenMap[m.id] || []);
        const sel = selectedModuleScreens[m.id];
        return Boolean(sel && allPaths.every(p => sel.has(p)));
      });
      let moduleScopes = null;
      if (!allModsSelected) {
        moduleScopes = {};
        permittedModules.forEach(m => {
          if (m.id === 'master-data') {
            moduleScopes['master-data'] = computeMasterDataAllowedPaths(m);
          } else {
            const set = selectedModuleScreens[m.id];
            moduleScopes[m.id] = set ? Array.from(set) : [];
          }
        });
        moduleScopes.dashboard = allModuleScreenMap.dashboard || ['/'];
      }

      const payload = {
        targetType: 'user',
        targetId: currentTargetId,
        allAccess,
        scopes,
        taxonomyScopes,
        companyIds: Array.from(selectedCompanyIds),
        departmentIds: Array.from(selectedDepartmentIds),
        sectionIds: Array.from(selectedSectionIds),
        assetGroupIds: Array.from(selectedGroupIds),
        assetSubGroupIds: Array.from(selectedSubGroupIds),
        categoryIds: Array.from(selectedCategoryIds),
        subCategoryIds: Array.from(selectedSubCategoryIds),
        assetIds: explicitAssetIds,
        assetRestricted,
        siteIds: explicitSiteIds,
        siteRestricted,
        locationLevelIds,
        masterScopes: masterScopesPayload,
        moduleScopes
      };

      const res = await api.post('/admin/data-rights', payload);
      if (res?.success) {
        if (res.dataRights) {
          applyRightsState(res.dataRights);
        }
        if (currentUser && (currentTargetId === currentUser.id || currentTargetId === currentUser.username) && typeof refreshProfile === 'function') {
          await refreshProfile();
        }
        showToast(`Data rights saved for user (${roleScopeInfo.roleName}).`);
      } else {
        throw new Error(res?.message || 'Save failed');
      }
    } catch (err) {
      showToast(err.message || 'Error saving data rights', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const brandsByManufacturer = useMemo(() => {
    const map = new Map();
    (hierarchy.brands || []).forEach(b => {
      if (b.manufacturerId) {
        if (!map.has(b.manufacturerId)) map.set(b.manufacturerId, []);
        map.get(b.manufacturerId).push(b);
      }
    });
    return map;
  }, [hierarchy.brands]);

  const qLower = searchQuery.toLowerCase().trim();

  const toggleAllAccordions = () => {
    const allOpen = permittedModules.length > 0 && permittedModules.every(m => expandedModules[m.id]);
    const next = {};
    permittedModules.forEach(m => { next[m.id] = !allOpen; });
    setExpandedModules(next);
  };

  // Reusable checkbox item pill (Manage Permissions style)
  const renderSelectablePill = ({ keyId, checked, indeterminate = false, onToggle, label, subLabel }) => (
    <label
      key={keyId}
      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer select-none transition ${
        checked
          ? 'bg-purple-50 border-purple-200 text-[#6C2BD9] font-semibold'
          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
      }`}
    >
      <IndeterminateCheckbox checked={checked} indeterminate={indeterminate} onChange={onToggle} />
      <span className="truncate flex-1">{label}</span>
      {subLabel && (
        <span className="text-[10px] font-mono text-slate-400 shrink-0">{subLabel}</span>
      )}
    </label>
  );

  const isMatrixReady = !isLoadingHierarchy && !isLoadingRights && (!currentTargetId || loadedRightsForTargetId === currentTargetId);

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans antialiased text-[#0F172A] p-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg border ${
          toastType === 'success'
            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
            : 'bg-rose-50 border-rose-300 text-rose-800'
        }`}>
          {toastType === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="text-sm font-medium">{toastMessage}</span>
          <button onClick={() => setToastMessage('')} className="ml-2 hover:opacity-75 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Breadcrumb & Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
          <span className="cursor-pointer hover:text-slate-700" onClick={() => navigate('/admin/users')}>
            &larr; Administration
          </span>
          <span>&gt;</span>
          <span className="text-[#6C2BD9] font-medium">Data Rights</span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-[#6C2BD9]" />
              Data Rights
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Select the Master Data catalogs, asset hierarchy, and operational data records each user or role can access
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleReset}
              disabled={isSaving || isLoadingRights || !currentTargetId}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              Reset
            </button>
            <button
              type="button"
              onClick={handleSaveDataRights}
              disabled={isSaving || isLoadingRights || !currentTargetId}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#6C2BD9] hover:bg-[#5B21B6] text-white text-xs font-semibold rounded-lg transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? 'Saving...' : 'Save Data Rights'}
            </button>
          </div>
        </div>
      </div>

      {/* User Selector & Auto-Detected Role Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-xs font-semibold text-slate-600">Select User:</span>

          <div className="flex-1 min-w-[260px] max-w-md">
            <select
              value={selectedUserId}
              onChange={(e) => {
                setIsLoadingRights(true);
                setLoadedRightsForTargetId('');
                setSelectedUserId(e.target.value);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
            >
              <option value="">-- Select User --</option>
              {usersList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name || u.fullName || u.username} ({u.role || 'User'}){u.department ? ` - ${u.department}` : ''}
                </option>
              ))}
            </select>
          </div>

          {selectedUserObj && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-50 border border-purple-200 text-xs">
              <span className="text-slate-500 font-medium">Role:</span>
              <span className="font-bold text-[#6C2BD9]">{roleScopeInfo.roleName}</span>
              <span className="text-[11px] text-slate-500">
                ({permittedModules.length} module{permittedModules.length === 1 ? '' : 's'} allowed)
              </span>
            </div>
          )}

          <label className="flex items-center gap-2 ml-auto cursor-pointer select-none px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 transition">
            <input
              type="checkbox"
              checked={isMatrixReady && allAccess}
              disabled={!isMatrixReady || !currentTargetId}
              onChange={(e) => {
                if (e.target.checked) handleSelectAll();
                else handleClearAll();
              }}
              className="rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer disabled:opacity-50"
            />
            <span className="text-xs font-semibold text-slate-800">All (Full Access)</span>
          </label>
        </div>
      </div>

      {/* Main Matrix Accordions Card (Matches Manage Permissions Style) */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 space-y-4">
        {/* Matrix Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="text-xs text-slate-500">
            Configure granular record &amp; hierarchy access across Master Data catalogs and modules:
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search catalogs, assets, modules..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleAllAccordions}
              className="px-2.5 py-1 text-[11px] font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition cursor-pointer"
            >
              {permittedModules.length > 0 && permittedModules.every(m => expandedModules[m.id]) ? 'Collapse All' : 'Expand All'}
            </button>

            <button
              type="button"
              onClick={handleSelectAll}
              className="px-2.5 py-1 text-[11px] font-bold text-[#6C2BD9] bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition cursor-pointer"
            >
              Select All
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              className="px-2.5 py-1 text-[11px] font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition cursor-pointer"
            >
              Clear All
            </button>
          </div>
        </div>

        {!isMatrixReady ? (
          <div className="p-12 text-center text-xs text-slate-500">Loading Master Data &amp; Data Rights...</div>
        ) : permittedModules.length === 0 ? (
          <div className="p-10 text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-xl space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              No modules or Master Data catalogs are enabled for role &ldquo;{roleScopeInfo.roleName}&rdquo;.
            </div>
            <p className="text-[11px] text-slate-500">
              Enable module or catalog permissions for this role in Roles &amp; Permissions first, then configure granular data scope here.
            </p>
            <button
              type="button"
              onClick={() => navigate('/admin/roles')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#6C2BD9] bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg cursor-pointer"
            >
              Open Roles &amp; Permissions
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {permittedModules.map((mod) => {
              const isMasterModule = mod.id === 'master-data';
              const isExpanded = Boolean(qLower || expandedModules[mod.id]);
              const modChecked = isModuleChecked(mod);
              const subs = (mod.subItems || []).filter(sub => roleScopeInfo.isSubScreenAllowed(mod.id, sub));
              const opDef = MODULE_OPERATIONAL_MAP[mod.id];
              const opItems = opDef ? (hierarchy.operational?.[opDef.dataKey] || []) : [];

              return (
                <div key={mod.id} className="border border-slate-200 rounded-2xl overflow-hidden">
                  {/* Accordion Header */}
                  <div
                    onClick={() => setExpandedModules(prev => ({ ...prev, [mod.id]: !prev[mod.id] }))}
                    className="bg-slate-50/80 px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-slate-100 transition select-none"
                  >
                    <div className="flex items-center gap-2">
                      {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                      <span className="font-bold text-xs text-slate-900">{mod.name}</span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {isMasterModule
                          ? `(${visibleMasterCardCount} catalogs)`
                          : `(${subs.length || 1} areas${opItems.length > 0 ? ` • ${opItems.length} records` : ''}${mod.id === 'assets' ? ` • ${hierarchy.assets.length} assets` : ''})`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleToggleModule(mod)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          modChecked
                            ? 'text-rose-600 hover:text-rose-800 hover:bg-rose-50'
                            : 'text-[#6C2BD9] hover:text-[#5B21B6] hover:bg-purple-50'
                        }`}
                      >
                        {modChecked ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>
                  </div>

                  {/* Accordion Body */}
                  {isExpanded && (
                    isMasterModule ? (
                      /* MASTER DATA GRID (Ordered identically to Manage Permissions: Item Master first, Taxonomy, Custodians, Locations, Levels, Org, Suppliers, Mfg/Brands, UOM, Status Codes, Disposal Statuses, Conditions, Depreciation) */
                      <div className="p-4 bg-white border-t border-slate-100 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {(() => {
                            const renderMasterCard = (catalogKey) => {
                              const def = MASTER_CATALOG_DEFS.find(d => d.key === catalogKey);
                              if (!def || !roleScopeInfo.allowedMasterKeys[def.key]) return null;
                              const rawItems = hierarchy[def.dataKey] || [];
                              const items = rawItems.filter(item =>
                                !qLower ||
                                (item.name && item.name.toLowerCase().includes(qLower)) ||
                                (item.code && item.code.toLowerCase().includes(qLower)) ||
                                def.label.toLowerCase().includes(qLower)
                              );
                              if (qLower && items.length === 0) return null;
                              const displayItems = items.length > 0 ? items : (def.label.toLowerCase().includes(qLower) ? rawItems : []);

                              return (
                                <div key={def.key} className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2">
                                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                                    <span className="font-bold text-xs text-slate-900">
                                      {def.label} ({rawItems.length})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleCatalogParent(def.key)}
                                      className="text-[11px] font-bold text-[#6C2BD9] hover:underline cursor-pointer"
                                    >
                                      {isCatalogChecked(def.key) ? 'Clear' : 'Select All'}
                                    </button>
                                  </div>
                                  {def.key === 'manufacturers' ? (
                                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                                      {displayItems.length === 0 && (hierarchy.brands || []).length === 0 ? (
                                        <div className="text-[11px] text-slate-400 py-1">No records created yet.</div>
                                      ) : (
                                        <>
                                          {displayItems.map(mfg => {
                                            const childBrands = brandsByManufacturer.get(mfg.id) || [];
                                            return (
                                              <div key={mfg.id} className="space-y-1">
                                                {renderSelectablePill({
                                                  keyId: mfg.id,
                                                  checked: allAccess || Boolean(selectedMasterItems.manufacturers?.has(mfg.id)),
                                                  onToggle: () => handleToggleCatalogItem('manufacturers', mfg.id),
                                                  label: mfg.name,
                                                  subLabel: mfg.code
                                                })}
                                                {childBrands.length > 0 && (
                                                  <div className="pl-5 grid grid-cols-1 sm:grid-cols-2 gap-1">
                                                    {childBrands.map(brand => renderSelectablePill({
                                                      keyId: brand.id,
                                                      checked: allAccess || Boolean(selectedMasterItems.brands?.has(brand.id)),
                                                      onToggle: () => handleToggleCatalogItem('brands', brand.id),
                                                      label: `${brand.name} (Brand)`,
                                                      subLabel: brand.code
                                                    }))}
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          })}
                                          {(hierarchy.brands || [])
                                            .filter(b => !b.manufacturerId || !hierarchy.manufacturers.some(m => m.id === b.manufacturerId))
                                            .map(brand => renderSelectablePill({
                                              keyId: brand.id,
                                              checked: allAccess || Boolean(selectedMasterItems.brands?.has(brand.id)),
                                              onToggle: () => handleToggleCatalogItem('brands', brand.id),
                                              label: `${brand.name} (Brand)`,
                                              subLabel: brand.code
                                            }))}
                                        </>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                                      {displayItems.length === 0 ? (
                                        <div className="text-[11px] text-slate-400 col-span-2 py-1">No records created yet.</div>
                                      ) : (
                                        displayItems.map(item => renderSelectablePill({
                                          keyId: item.id,
                                          checked: allAccess || Boolean(selectedMasterItems[def.key]?.has(item.id)),
                                          onToggle: () => handleToggleCatalogItem(def.key, item.id),
                                          label: item.name,
                                          subLabel: item.code
                                        }))
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            };

                            return (
                              <>
                                {/* 1. Item Master & Custodians */}
                                {renderMasterCard('item-master')}
                                {renderMasterCard('custodians')}

                                {/* 2. Asset Groups -> Sub-Groups -> Categories -> Sub-Categories & Assets */}
                                {roleScopeInfo.allowedMasterKeys.taxonomy && (
                                  <div className="md:col-span-2 p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2">
                                    <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                                      <span className="font-bold text-xs text-slate-900">
                                        Asset Groups, Sub-Groups, Categories, Sub-Categories &amp; Assets ({allHierarchyIds.gIds.size} groups, {allHierarchyIds.scatIds.size} sub-categories, {hierarchy.assets.length} assets)
                                      </span>
                                      <button
                                        type="button"
                                        onClick={handleToggleAllTaxonomy}
                                        className="text-[11px] font-bold text-[#6C2BD9] hover:underline cursor-pointer"
                                      >
                                        {isTaxSectionChecked() ? 'Clear' : 'Select All'}
                                      </button>
                                    </div>
                                    <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                                      {hierarchy.assetGroups.length === 0 ? (
                                        <div className="text-[11px] text-slate-400 py-2">No asset groups found.</div>
                                      ) : (
                                        hierarchy.assetGroups.map(grp => (
                                          <div key={grp.id} className="space-y-1">
                                            {renderSelectablePill({
                                              keyId: grp.id,
                                              checked: isGroupChecked(grp),
                                              indeterminate: isGroupIndeterminate(grp),
                                              onToggle: () => handleToggleGroup(grp),
                                              label: grp.name,
                                              subLabel: `${grp.code} • Asset Group`
                                            })}
                                            {(grp.subGroups || []).map(sg => (
                                              <div key={sg.id} className="pl-5 space-y-1">
                                                {renderSelectablePill({
                                                  keyId: sg.id,
                                                  checked: isSubGroupChecked(sg),
                                                  indeterminate: isSubGroupIndeterminate(sg),
                                                  onToggle: () => handleToggleSubGroup(sg, grp),
                                                  label: sg.name,
                                                  subLabel: `${sg.code} • Sub-Group`
                                                })}
                                                {(sg.categories || []).map(cat => {
                                                  const subCats = cat.subCategories || [];
                                                  const directAssets = getDirectAssetsOfCategory(cat.id);
                                                  return (
                                                    <div key={cat.id} className="pl-5 space-y-1">
                                                      {renderSelectablePill({
                                                        keyId: cat.id,
                                                        checked: isCategoryChecked(cat),
                                                        indeterminate: isCategoryIndeterminate(cat),
                                                        onToggle: () => handleToggleCategory(cat, sg, grp),
                                                        label: cat.name,
                                                        subLabel: `${cat.code} • Category`
                                                      })}
                                                      {subCats.map(scat => {
                                                        const scatAssets = assetsBySubCategory.get(scat.id) || [];
                                                        return (
                                                          <div key={scat.id} className="pl-5 space-y-1">
                                                            {renderSelectablePill({
                                                              keyId: scat.id,
                                                              checked: isSubCategoryChecked(scat),
                                                              indeterminate: isSubCategoryIndeterminate(scat),
                                                              onToggle: () => handleToggleSubCategory(scat, cat, sg, grp),
                                                              label: scat.name,
                                                              subLabel: `${scat.code} • Sub-Category`
                                                            })}
                                                            {scatAssets.length > 0 && (
                                                              <div className="pl-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                                                                {scatAssets.map(asset => renderSelectablePill({
                                                                  keyId: asset.id,
                                                                  checked: allAccess || selectedAssetIds.has(asset.id),
                                                                  onToggle: () => handleToggleAsset(asset, scat, cat, sg, grp),
                                                                  label: asset.description,
                                                                  subLabel: asset.assetId
                                                                }))}
                                                              </div>
                                                            )}
                                                          </div>
                                                        );
                                                      })}
                                                      {directAssets.length > 0 && (
                                                        <div className="pl-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                                                          {directAssets.map(asset => renderSelectablePill({
                                                            keyId: asset.id,
                                                            checked: allAccess || selectedAssetIds.has(asset.id),
                                                            onToggle: () => handleToggleAsset(asset, null, cat, sg, grp),
                                                            label: asset.description,
                                                            subLabel: asset.assetId
                                                          }))}
                                                        </div>
                                                      )}
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            ))}
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* 3. Locations / Sites */}
                                {roleScopeInfo.allowedMasterKeys.locations && (
                                  <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2">
                                    <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                                      <span className="font-bold text-xs text-slate-900">
                                        Locations / Sites ({hierarchy.locations.length})
                                      </span>
                                      <button
                                        type="button"
                                        onClick={handleToggleAllSites}
                                        className="text-[11px] font-bold text-[#6C2BD9] hover:underline cursor-pointer"
                                      >
                                        {isSitesSectionChecked() ? 'Clear' : 'Select All'}
                                      </button>
                                    </div>
                                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                                      {hierarchy.locations.filter(l => !qLower || l.name.toLowerCase().includes(qLower) || (l.fullPath && l.fullPath.toLowerCase().includes(qLower))).length === 0 ? (
                                        <div className="text-[11px] text-slate-400 py-2">No locations found.</div>
                                      ) : (
                                        hierarchy.locations
                                          .filter(l => !qLower || l.name.toLowerCase().includes(qLower) || (l.fullPath && l.fullPath.toLowerCase().includes(qLower)))
                                          .map(loc => renderSelectablePill({
                                            keyId: loc.id,
                                            checked: allAccess || selectedSiteIds.has(loc.id),
                                            onToggle: () => handleToggleLocation(loc),
                                            label: loc.fullPath || loc.name,
                                            subLabel: loc.code
                                          }))
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* 4. Location Levels 1, 2, 3, 4 */}
                                {roleScopeInfo.allowedMasterKeys['location-levels'] && LOCATION_LEVEL_DEFS.map(lvlDef => {
                                  const items = (hierarchy.locationLevels?.[lvlDef.levelKey] || []).filter(item =>
                                    !qLower || item.name.toLowerCase().includes(qLower) || (item.code && item.code.toLowerCase().includes(qLower)) || lvlDef.label.toLowerCase().includes(qLower)
                                  );
                                  if (qLower && items.length === 0) return null;
                                  return (
                                    <div key={lvlDef.key} className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2">
                                      <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                                        <span className="font-bold text-xs text-slate-900">
                                          {lvlDef.label} ({(hierarchy.locationLevels?.[lvlDef.levelKey] || []).length})
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleToggleCatalogParent(lvlDef.key)}
                                          className="text-[11px] font-bold text-[#6C2BD9] hover:underline cursor-pointer"
                                        >
                                          {isCatalogChecked(lvlDef.key) ? 'Clear' : 'Select All'}
                                        </button>
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                                        {items.length === 0 ? (
                                          <div className="text-[11px] text-slate-400 col-span-2 py-1">No records created yet.</div>
                                        ) : (
                                          items.map(item => renderSelectablePill({
                                            keyId: item.id,
                                            checked: allAccess || Boolean(selectedMasterItems[lvlDef.key]?.has(item.id)),
                                            onToggle: () => handleToggleCatalogItem(lvlDef.key, item.id),
                                            label: item.name,
                                            subLabel: item.code
                                          }))
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}

                                {/* 5. Company / Department / Section */}
                                {roleScopeInfo.allowedMasterKeys.org && (
                                  <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2">
                                    <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                                      <span className="font-bold text-xs text-slate-900">
                                        Company / Department / Section ({allHierarchyIds.dIds.size} depts, {allHierarchyIds.sIds.size} sections)
                                      </span>
                                      <button
                                        type="button"
                                        onClick={handleToggleAllOrgs}
                                        className="text-[11px] font-bold text-[#6C2BD9] hover:underline cursor-pointer"
                                      >
                                        {isOrgSectionChecked() ? 'Clear' : 'Select All'}
                                      </button>
                                    </div>
                                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                                      {hierarchy.companies.length === 0 ? (
                                        <div className="text-[11px] text-slate-400 py-2">No companies available.</div>
                                      ) : (
                                        hierarchy.companies.map(comp => {
                                          const compMatch = !qLower || comp.name.toLowerCase().includes(qLower) || (comp.departments || []).some(d => d.name.toLowerCase().includes(qLower) || (d.sections || []).some(s => s.name.toLowerCase().includes(qLower)));
                                          if (!compMatch) return null;
                                          return (
                                            <div key={comp.id} className="space-y-1">
                                              {renderSelectablePill({
                                                keyId: comp.id,
                                                checked: isCompanyChecked(comp),
                                                indeterminate: isCompanyIndeterminate(comp),
                                                onToggle: () => handleToggleCompany(comp),
                                                label: comp.name,
                                                subLabel: comp.code
                                              })}
                                              {(comp.departments || []).map(dept => {
                                                const deptMatch = !qLower || dept.name.toLowerCase().includes(qLower) || (dept.sections || []).some(s => s.name.toLowerCase().includes(qLower));
                                                if (!deptMatch) return null;
                                                return (
                                                  <div key={dept.id} className="pl-5 space-y-1">
                                                    {renderSelectablePill({
                                                      keyId: dept.id,
                                                      checked: isDepartmentChecked(dept),
                                                      indeterminate: isDepartmentIndeterminate(dept),
                                                      onToggle: () => handleToggleDepartment(dept, comp),
                                                      label: dept.name,
                                                      subLabel: dept.code
                                                    })}
                                                    {(dept.sections || []).filter(s => !qLower || s.name.toLowerCase().includes(qLower)).length > 0 && (
                                                      <div className="pl-5 grid grid-cols-1 sm:grid-cols-2 gap-1">
                                                        {(dept.sections || [])
                                                          .filter(s => !qLower || s.name.toLowerCase().includes(qLower))
                                                          .map(sec => renderSelectablePill({
                                                            keyId: sec.id,
                                                            checked: allAccess || selectedSectionIds.has(sec.id),
                                                            onToggle: () => handleToggleSection(sec, dept, comp),
                                                            label: sec.name,
                                                            subLabel: sec.code
                                                          }))}
                                                      </div>
                                                    )}
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          );
                                        })
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* 6. Suppliers, Manufacturers & Brands, UOM, Status Codes, Disposal Statuses, Conditions, Depreciation Policies */}
                                {renderMasterCard('suppliers')}
                                {renderMasterCard('manufacturers')}
                                {renderMasterCard('uom')}
                                {renderMasterCard('status-codes')}
                                {renderMasterCard('disposal-statuses')}
                                {renderMasterCard('conditions')}
                                {renderMasterCard('depreciation')}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    ) : (
                      /* OPERATIONAL & ADMIN MODULE CARD (Checkboxes for functional areas + scoped records, NO raw routes!) */
                      <div className="p-4 bg-white border-t border-slate-100 space-y-3">
                        {subs.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                              Accessible Sub-Modules / Areas:
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {subs.map(sub => {
                                const subChecked = allAccess || Boolean(selectedModuleScreens[mod.id]?.has(sub.path));
                                return (
                                  <label
                                    key={sub.path + sub.name}
                                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer select-none ${
                                      subChecked
                                        ? 'bg-purple-50 border-purple-200 text-[#6C2BD9]'
                                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={subChecked}
                                      onChange={() => handleToggleModuleScreen(mod, sub.path)}
                                      className="rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer"
                                    />
                                    {sub.name}
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {mod.id === 'assets' && (
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-1.5">
                              <span>Direct Assets Access ({hierarchy.assets.length}):</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-1">
                              {hierarchy.assets.length === 0 ? (
                                <div className="text-[11px] text-slate-400 col-span-full py-1">No assets registered yet.</div>
                              ) : (
                                hierarchy.assets.map(asset => renderSelectablePill({
                                  keyId: asset.id,
                                  checked: allAccess || selectedAssetIds.has(asset.id),
                                  onToggle: () => handleToggleAsset(asset, null, null, null, null),
                                  label: asset.description,
                                  subLabel: asset.assetId
                                }))
                              )}
                            </div>
                          </div>
                        )}

                        {opDef && (
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-1.5">
                              <span>{opDef.label} ({opItems.length}):</span>
                              {opItems.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleCatalogParent(opDef.scopeKey)}
                                  className="text-[11px] font-bold text-[#6C2BD9] hover:underline cursor-pointer"
                                >
                                  {isCatalogChecked(opDef.scopeKey) ? 'Clear' : 'Select All'}
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-1">
                              {opItems.length === 0 ? (
                                <div className="text-[11px] text-slate-400 col-span-full py-1">No {opDef.label.toLowerCase()} records available.</div>
                              ) : (
                                opItems.map(item => renderSelectablePill({
                                  keyId: item.id,
                                  checked: allAccess || Boolean(selectedMasterItems[opDef.scopeKey]?.has(item.id)),
                                  onToggle: () => handleToggleCatalogItem(opDef.scopeKey, item.id),
                                  label: item.name,
                                  subLabel: item.code
                                }))
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Status */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <span>
            {allAccess
              ? 'All Access enabled'
              : `Selected: ${selectedDepartmentIds.size} dept(s), ${selectedSectionIds.size} section(s), ${selectedGroupIds.size} group(s), ${selectedSubCategoryIds.size} sub-cat(s), ${selectedAssetIds.size} asset(s), ${selectedSiteIds.size} location(s)`}
          </span>
          {!allAccess &&
            selectedCompanyIds.size === 0 &&
            selectedDepartmentIds.size === 0 &&
            selectedSectionIds.size === 0 &&
            selectedGroupIds.size === 0 &&
            selectedSubGroupIds.size === 0 &&
            selectedCategoryIds.size === 0 &&
            selectedSubCategoryIds.size === 0 &&
            selectedAssetIds.size === 0 &&
            selectedSiteIds.size === 0 && (
              <span className="text-amber-600 font-medium">
                Warning: No selections made — user will see 0 records.
              </span>
            )}
        </div>
      </div>
    </div>
  );
}
