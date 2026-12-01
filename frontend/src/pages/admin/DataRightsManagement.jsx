import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Save,
  RotateCcw,
  Search,
  X,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

function makeScopeKey(companyId, departmentId, sectionId) {
  return `${companyId || ''}::${departmentId || ''}::${sectionId || ''}`;
}

function parseScopeKey(key) {
  const [companyId = '', departmentId = '', sectionId = ''] = String(key).split('::');
  return {
    companyId: companyId || null,
    departmentId: departmentId || null,
    sectionId: sectionId || null
  };
}

export function DataRightsManagement() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const searchParams = new URLSearchParams(location.search);
  const initialUserId = searchParams.get('userId');
  const initialRoleId = searchParams.get('roleId');

  // Target selection
  const [targetType, setTargetType] = useState(initialRoleId ? 'role' : 'user');
  const [selectedUserId, setSelectedUserId] = useState(initialUserId || '');
  const [selectedRoleId, setSelectedRoleId] = useState(initialRoleId || '');

  // Reference lists
  const [hierarchy, setHierarchy] = useState({ companies: [], assetGroups: [] });
  const [usersList, setUsersList] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [isLoadingHierarchy, setIsLoadingHierarchy] = useState(true);
  const [isLoadingRights, setIsLoadingRights] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Rights state
  const [allAccess, setAllAccess] = useState(true);
  const [selectedScopeKeys, setSelectedScopeKeys] = useState(new Set());
  const [selectedAssetGroupIds, setSelectedAssetGroupIds] = useState(new Set());

  // UI state
  const [activeTab, setActiveTab] = useState('org'); // 'org' | 'assets'
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success');

  const showToast = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 4000);
  };

  // Build flat list of (Company, Department, Section) combinations from hierarchy
  const combinationRows = useMemo(() => {
    const rows = [];
    (hierarchy.companies || []).forEach((comp) => {
      const depts = comp.departments || [];
      if (depts.length === 0) {
        rows.push({
          key: makeScopeKey(comp.id, null, null),
          companyId: comp.id,
          companyName: comp.name,
          companyCode: comp.code,
          departmentId: null,
          departmentName: '—',
          departmentCode: '',
          sectionId: null,
          sectionName: '—',
          sectionCode: ''
        });
        return;
      }

      depts.forEach((dept) => {
        const secs = dept.sections || [];
        if (secs.length === 0) {
          rows.push({
            key: makeScopeKey(comp.id, dept.id, null),
            companyId: comp.id,
            companyName: comp.name,
            companyCode: comp.code,
            departmentId: dept.id,
            departmentName: dept.name,
            departmentCode: dept.code,
            sectionId: null,
            sectionName: '—',
            sectionCode: ''
          });
          return;
        }

        secs.forEach((sec) => {
          rows.push({
            key: makeScopeKey(comp.id, dept.id, sec.id),
            companyId: comp.id,
            companyName: comp.name,
            companyCode: comp.code,
            departmentId: dept.id,
            departmentName: dept.name,
            departmentCode: dept.code,
            sectionId: sec.id,
            sectionName: sec.name,
            sectionCode: sec.code
          });
        });
      });
    });
    return rows;
  }, [hierarchy.companies]);

  const uniqueDepartments = useMemo(() => {
    const map = new Map();
    combinationRows.forEach(r => {
      if (r.departmentId && !map.has(r.departmentId)) {
        map.set(r.departmentId, r.departmentName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [combinationRows]);

  // Load hierarchy, users, and roles
  useEffect(() => {
    let isMounted = true;
    async function loadInitialData() {
      setIsLoadingHierarchy(true);
      try {
        const currentCompId = currentUser?.companyId || currentUser?.company?.id || null;
        const currentCompName = currentUser?.company?.name || (typeof currentUser?.company === 'string' ? currentUser.company : null);
        const isPlatformSuperAdmin = currentUser?.role?.code === 'SUPER_ADMIN' || currentUser?.role?.code === 'PLATFORM_SUPER_ADMIN';

        const [hierRes, usersRes, rolesRes, masterGroupsRes] = await Promise.all([
          api.get('/admin/data-rights/hierarchy', {
            params: (!isPlatformSuperAdmin && currentCompId) ? { companyId: currentCompId } : {}
          }).catch(() => ({ success: false, companies: [], assetGroups: [] })),
          api.get('/admin/users', {
            params: (!isPlatformSuperAdmin && currentCompId) ? { companyId: currentCompId } : {}
          }).catch(() => ({ success: false, users: [] })),
          api.get('/admin/roles').catch(() => ({ success: false, roles: [] })),
          api.get('/master-data/asset-groups?includeInactive=false').catch(() => null)
        ]);

        if (!isMounted) return;

        let companiesData = hierRes?.companies || [];
        if (!isPlatformSuperAdmin && (currentCompId || currentCompName)) {
          companiesData = companiesData.filter(c =>
            (currentCompId && c.id === currentCompId) ||
            (currentCompName && c.name && c.name.toLowerCase() === currentCompName.toLowerCase())
          );
        }

        let assetGroupsData = hierRes?.assetGroups || [];
        const tenantMasterGroups = masterGroupsRes?.assetGroups;
        if (!isPlatformSuperAdmin) {
          if (Array.isArray(tenantMasterGroups)) {
            const allowedGroupIds = new Set(tenantMasterGroups.map(g => g.id));
            const subGroupMap = new Map(assetGroupsData.map(g => [g.id, g.subGroups || []]));
            assetGroupsData = tenantMasterGroups.map(mg => ({
              id: mg.id,
              code: mg.code,
              name: mg.name,
              companyId: mg.companyId || currentCompId,
              subGroups: subGroupMap.get(mg.id) || []
            }));
          } else if (currentCompId) {
            assetGroupsData = assetGroupsData.filter(g => g.companyId === currentCompId);
          }
        }

        setHierarchy({
          companies: companiesData,
          assetGroups: assetGroupsData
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
        setUsersList(rawUsers);
        setRolesList(rawRoles);

        if (!initialUserId && rawUsers.length > 0) {
          setSelectedUserId(rawUsers[0].id);
        }
        if (!initialRoleId && rawRoles.length > 0) {
          setSelectedRoleId(rawRoles[0].id || rawRoles[0].code);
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
      setTargetType('user');
      setSelectedUserId(initialUserId);
    } else if (initialRoleId) {
      setTargetType('role');
      setSelectedRoleId(initialRoleId);
    }
  }, [initialUserId, initialRoleId]);

  const currentTargetId = targetType === 'user' ? selectedUserId : selectedRoleId;

  const applyRightsState = (r, rows = combinationRows) => {
    const isAll = Boolean(r?.allAccess);
    setAllAccess(isAll);

    const keys = new Set();
    if (Array.isArray(r?.scopes) && r.scopes.length > 0) {
      r.scopes.forEach(s => {
        keys.add(makeScopeKey(s.companyId, s.departmentId, s.sectionId));
      });
    } else if (!isAll) {
      const secSet = new Set(r?.sectionIds || []);
      const deptSet = new Set(r?.departmentIds || []);
      const compSet = new Set(r?.companyIds || []);
      rows.forEach(row => {
        if (row.sectionId && secSet.has(row.sectionId)) {
          keys.add(row.key);
        } else if (!row.sectionId && row.departmentId && deptSet.has(row.departmentId)) {
          keys.add(row.key);
        } else if (!row.sectionId && !row.departmentId && compSet.has(row.companyId)) {
          keys.add(row.key);
        }
      });
    }

    setSelectedScopeKeys(keys);
    setSelectedAssetGroupIds(new Set(r?.assetGroupIds || []));
  };

  // Load saved rights for selected user/role
  useEffect(() => {
    if (!currentTargetId) return;
    let isMounted = true;
    async function loadRights() {
      setIsLoadingRights(true);
      try {
        const paramKey = targetType === 'user' ? 'userId' : 'roleId';
        const res = await api.get(`/admin/data-rights?${paramKey}=${encodeURIComponent(currentTargetId)}`);
        if (isMounted && res?.success && res.dataRights) {
          applyRightsState(res.dataRights, combinationRows);
        }
      } catch (_) {
        if (isMounted) {
          applyRightsState({ allAccess: true }, combinationRows);
        }
      } finally {
        if (isMounted) setIsLoadingRights(false);
      }
    }
    loadRights();
    return () => { isMounted = false; };
  }, [targetType, currentTargetId, combinationRows.length]);

  const handleToggleRow = (key) => {
    if (allAccess) {
      // Unchecking a single row from Full Access keeps all other rows selected
      const next = new Set(combinationRows.map(r => r.key));
      next.delete(key);
      setAllAccess(false);
      setSelectedScopeKeys(next);
      setSelectedAssetGroupIds(new Set(hierarchy.assetGroups.map(g => g.id)));
      return;
    }

    setSelectedScopeKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleAssetGroup = (groupId) => {
    if (allAccess) {
      const nextG = new Set(hierarchy.assetGroups.map(g => g.id));
      nextG.delete(groupId);
      setAllAccess(false);
      setSelectedScopeKeys(new Set(combinationRows.map(r => r.key)));
      setSelectedAssetGroupIds(nextG);
      return;
    }

    setSelectedAssetGroupIds(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleSelectAll = () => {
    setAllAccess(true);
    setSelectedScopeKeys(new Set(combinationRows.map(r => r.key)));
    setSelectedAssetGroupIds(new Set(hierarchy.assetGroups.map(g => g.id)));
  };

  const handleClearAll = () => {
    setAllAccess(false);
    setSelectedScopeKeys(new Set());
    setSelectedAssetGroupIds(new Set());
  };

  const handleReset = async () => {
    if (!currentTargetId) return;
    try {
      const paramKey = targetType === 'user' ? 'userId' : 'roleId';
      const res = await api.get(`/admin/data-rights?${paramKey}=${encodeURIComponent(currentTargetId)}`);
      if (res?.dataRights) {
        applyRightsState(res.dataRights, combinationRows);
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
      const scopes = Array.from(selectedScopeKeys).map(parseScopeKey);
      const companyIds = Array.from(new Set(scopes.map(s => s.companyId).filter(Boolean)));
      const departmentIds = Array.from(new Set(scopes.map(s => s.departmentId).filter(Boolean)));
      const sectionIds = Array.from(new Set(scopes.map(s => s.sectionId).filter(Boolean)));

      const payload = {
        targetType,
        targetId: currentTargetId,
        allAccess,
        scopes,
        companyIds,
        departmentIds,
        sectionIds,
        assetGroupIds: Array.from(selectedAssetGroupIds)
      };

      const res = await api.post('/admin/data-rights', payload);
      if (res?.success) {
        showToast(`Data rights saved for ${targetType === 'user' ? 'user' : 'role'}.`);
      } else {
        throw new Error(res?.message || 'Save failed');
      }
    } catch (err) {
      showToast(err.message || 'Error saving data rights', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const filteredRows = useMemo(() => {
    return combinationRows.filter(row => {
      if (departmentFilter && row.departmentId !== departmentFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          row.companyName.toLowerCase().includes(q) ||
          row.companyCode.toLowerCase().includes(q) ||
          row.departmentName.toLowerCase().includes(q) ||
          row.departmentCode.toLowerCase().includes(q) ||
          row.sectionName.toLowerCase().includes(q) ||
          row.sectionCode.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [combinationRows, departmentFilter, searchQuery]);

  const filteredAssetGroups = useMemo(() => {
    if (!searchQuery.trim()) return hierarchy.assetGroups;
    const q = searchQuery.toLowerCase().trim();
    return hierarchy.assetGroups.filter(
      g => g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q)
    );
  }, [hierarchy.assetGroups, searchQuery]);

  const isAllFilteredSelected = filteredRows.length > 0 && (
    allAccess || filteredRows.every(r => selectedScopeKeys.has(r.key))
  );

  const handleToggleAllFiltered = () => {
    if (isAllFilteredSelected) {
      if (allAccess) {
        const next = new Set(combinationRows.map(r => r.key));
        filteredRows.forEach(r => next.delete(r.key));
        setAllAccess(false);
        setSelectedScopeKeys(next);
      } else {
        setSelectedScopeKeys(prev => {
          const next = new Set(prev);
          filteredRows.forEach(r => next.delete(r.key));
          return next;
        });
      }
    } else {
      setSelectedScopeKeys(prev => {
        const next = new Set(prev);
        filteredRows.forEach(r => next.add(r.key));
        return next;
      });
    }
  };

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
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Data Rights</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Assign accessible Company, Department, and Section combinations for users and roles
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

      {/* Target Selector Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Assign By:</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setTargetType('user')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                  targetType === 'user'
                    ? 'bg-white text-[#6C2BD9] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                User
              </button>
              <button
                type="button"
                onClick={() => setTargetType('role')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                  targetType === 'role'
                    ? 'bg-white text-[#6C2BD9] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Role / Group
              </button>
            </div>
          </div>

          <div className="flex-1 min-w-[260px] max-w-md">
            {targetType === 'user' ? (
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
              >
                <option value="">-- Select User --</option>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name || u.fullName || u.username} ({u.role || 'User'}){u.department ? ` - ${u.department}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={selectedRoleId}
                onChange={(e) => setSelectedRoleId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
              >
                <option value="">-- Select Role / Group --</option>
                {rolesList.map((r) => (
                  <option key={r.id || r.code} value={r.id || r.code}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <label className="flex items-center gap-2 ml-auto cursor-pointer select-none px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 transition">
            <input
              type="checkbox"
              checked={allAccess}
              onChange={(e) => {
                if (e.target.checked) handleSelectAll();
                else handleClearAll();
              }}
              className="rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer"
            />
            <span className="text-xs font-semibold text-slate-800">All (Full Company, Dept &amp; Section Access)</span>
          </label>
        </div>
      </div>

      {/* Main List Table Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        {/* Tabs & Filter Row */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('org')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'org'
                  ? 'bg-[#6C2BD9] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Company / Department / Section
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('assets')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'assets'
                  ? 'bg-[#6C2BD9] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Asset Groups
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeTab === 'org' && uniqueDepartments.length > 0 && (
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
              >
                <option value="">All Departments</option>
                {uniqueDepartments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}

            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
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

            <div className="flex items-center gap-2 text-xs border-l border-slate-200 pl-3">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[#6C2BD9] hover:underline font-medium cursor-pointer"
              >
                Select All
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={handleClearAll}
                className="text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        {/* Table Content */}
        {isLoadingHierarchy || isLoadingRights ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Loading...
          </div>
        ) : activeTab === 'org' ? (
          filteredRows.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No matching Company / Department / Section combinations found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="p-3 pl-4 w-12">
                      <input
                        type="checkbox"
                        checked={isAllFilteredSelected}
                        onChange={handleToggleAllFiltered}
                        className="rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer"
                        title="Select / Deselect visible rows"
                      />
                    </th>
                    <th className="p-3">Company</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Section</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row) => {
                    const isChecked = allAccess || selectedScopeKeys.has(row.key);
                    return (
                      <tr
                        key={row.key}
                        onClick={() => handleToggleRow(row.key)}
                        className={`cursor-pointer transition-colors ${
                          isChecked ? 'bg-[#F5F3FF]/50 hover:bg-[#F5F3FF]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="p-3 pl-4" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleRow(row.key)}
                            className="rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer"
                          />
                        </td>
                        <td className="p-3">
                          <span className="font-semibold text-slate-900">{row.companyName}</span>
                          {row.companyCode && (
                            <span className="ml-1.5 text-[11px] font-mono text-slate-400">({row.companyCode})</span>
                          )}
                        </td>
                        <td className="p-3">
                          <span className="font-medium text-slate-800">{row.departmentName}</span>
                          {row.departmentCode && (
                            <span className="ml-1.5 text-[11px] font-mono text-slate-400">({row.departmentCode})</span>
                          )}
                        </td>
                        <td className="p-3">
                          <span className={row.sectionId ? 'font-medium text-slate-800' : 'text-slate-400'}>
                            {row.sectionName}
                          </span>
                          {row.sectionCode && (
                            <span className="ml-1.5 text-[11px] font-mono text-slate-400">({row.sectionCode})</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          filteredAssetGroups.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No asset groups found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="p-3 pl-4 w-12"></th>
                    <th className="p-3">Asset Group</th>
                    <th className="p-3">Code</th>
                    <th className="p-3">Sub-Groups</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssetGroups.map((grp) => {
                    const isChecked = allAccess || selectedAssetGroupIds.has(grp.id);
                    return (
                      <tr
                        key={grp.id}
                        onClick={() => handleToggleAssetGroup(grp.id)}
                        className={`cursor-pointer transition-colors ${
                          isChecked ? 'bg-[#F5F3FF]/50 hover:bg-[#F5F3FF]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="p-3 pl-4" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleAssetGroup(grp.id)}
                            className="rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer"
                          />
                        </td>
                        <td className="p-3 font-semibold text-slate-900">{grp.name}</td>
                        <td className="p-3 font-mono text-slate-500">{grp.code}</td>
                        <td className="p-3 text-slate-500">
                          {(grp.subGroups || []).length > 0
                            ? grp.subGroups.map(sg => sg.name).join(', ')
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Footer Status */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>
            {allAccess
              ? `All Access enabled (${combinationRows.length} combinations)`
              : `Selected: ${selectedScopeKeys.size} of ${combinationRows.length} combinations${selectedAssetGroupIds.size > 0 ? ` • ${selectedAssetGroupIds.size} asset group(s)` : ''}`}
          </span>
          {!allAccess && selectedScopeKeys.size === 0 && selectedAssetGroupIds.size === 0 && (
            <span className="text-amber-600 font-medium">
              Warning: No selections made — user will see 0 records.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
