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
  ChevronDown
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

function IndeterminateCheckbox({ checked, indeterminate, onChange, disabled = false, className = '', title = '' }) {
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
      disabled={disabled}
      onChange={onChange}
      title={title}
      className={`h-4 w-4 rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer disabled:opacity-50 ${className}`}
    />
  );
}

const ADMIN_ROLE_CODES = new Set(['SYS_ADMIN', 'SUPER_ADMIN', 'PLATFORM_SUPER_ADMIN']);

const isAdminTarget = (item, roleCodeKey = 'code', nameKey = 'name') => {
  if (!item) return false;
  const code = String(item[roleCodeKey] || '').toUpperCase();
  const name = String(item[nameKey] || '').trim().toLowerCase();
  return (
    ADMIN_ROLE_CODES.has(code) ||
    name === 'system administrator' ||
    name === 'super administrator' ||
    name === 'platform super admin'
  );
};

export function DataRightsManagement() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: currentUser, refreshProfile } = useAuth();

  const searchParams = new URLSearchParams(location.search);
  const initialUserId = searchParams.get('userId') || '';
  const initialRoleId = searchParams.get('roleId') || '';

  const [targetType, setTargetType] = useState(initialRoleId && !initialUserId ? 'role' : 'user');
  const [selectedUserId, setSelectedUserId] = useState(initialUserId);
  const [selectedRoleId, setSelectedRoleId] = useState(initialRoleId);

  const [companies, setCompanies] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [isLoadingHierarchy, setIsLoadingHierarchy] = useState(true);
  const [isLoadingRights, setIsLoadingRights] = useState(true);
  const [loadedKey, setLoadedKey] = useState('');
  const [effectiveSource, setEffectiveSource] = useState('default');
  const [isSaving, setIsSaving] = useState(false);

  const [allAccess, setAllAccess] = useState(false);
  const [selectedCompanyIds, setSelectedCompanyIds] = useState(new Set());
  const [selectedDepartmentIds, setSelectedDepartmentIds] = useState(new Set());
  const [selectedSectionIds, setSelectedSectionIds] = useState(new Set());

  const [expandedCompanies, setExpandedCompanies] = useState({});
  const [expandedDepts, setExpandedDepts] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success');

  const showToast = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 4000);
  };

  useEffect(() => {
    let isMounted = true;
    async function loadInitialData() {
      setIsLoadingHierarchy(true);
      try {
        const currentCompId = currentUser?.companyId || currentUser?.company?.id || null;
        const currentCompName =
          currentUser?.company?.name ||
          (typeof currentUser?.company === 'string' ? currentUser.company : null);
        const isPlatformSuperAdmin =
          currentUser?.role?.code === 'SUPER_ADMIN' ||
          currentUser?.role?.code === 'PLATFORM_SUPER_ADMIN';

        const [hierRes, usersRes, rolesRes] = await Promise.all([
          api.get('/admin/data-rights/hierarchy', {
            params: (!isPlatformSuperAdmin && currentCompId) ? { companyId: currentCompId } : {}
          }).catch(() => ({ success: false })),
          api.get('/admin/users', {
            params: (!isPlatformSuperAdmin && currentCompId) ? { companyId: currentCompId } : {}
          }).catch(() => ({ success: false, users: [] })),
          api.get('/admin/roles').catch(() => ({ success: false, roles: [] }))
        ]);

        if (!isMounted) return;

        let companiesData = Array.isArray(hierRes?.companies) ? hierRes.companies : [];
        if (!isPlatformSuperAdmin && (currentCompId || currentCompName)) {
          companiesData = companiesData.filter(c =>
            (currentCompId && c.id === currentCompId) ||
            (currentCompName && c.name && c.name.toLowerCase() === currentCompName.toLowerCase())
          );
        }

        const initCompExpand = {};
        const initDeptExpand = {};
        companiesData.forEach(c => {
          initCompExpand[c.id] = true;
          (c.departments || []).forEach(d => {
            initDeptExpand[d.id] = true;
          });
        });

        setCompanies(companiesData);
        setExpandedCompanies(initCompExpand);
        setExpandedDepts(initDeptExpand);

        const allRoles = Array.isArray(rolesRes?.roles) ? rolesRes.roles : [];
        const adminRoleIds = new Set(
          allRoles.filter(r => isAdminTarget(r, 'code', 'name')).map(r => r.id)
        );
        const assignableRoles = allRoles.filter(r => !isAdminTarget(r, 'code', 'name'));

        let rawUsers = Array.isArray(usersRes?.users) ? usersRes.users : [];
        if (!isPlatformSuperAdmin && (currentCompId || currentCompName)) {
          rawUsers = rawUsers.filter(u =>
            (!u.companyId && !u.company) ||
            (currentCompId && u.companyId === currentCompId) ||
            (currentCompName && u.company && String(u.company).toLowerCase() === currentCompName.toLowerCase())
          );
        }
        rawUsers = rawUsers.filter(u => {
          if (u.roleId && adminRoleIds.has(u.roleId)) return false;
          if (isAdminTarget(u, 'roleCode', 'role')) return false;
          return true;
        });

        setUsersList(rawUsers);
        setRolesList(assignableRoles);

        if (rawUsers.length > 0) {
          setSelectedUserId(prev => {
            if (initialUserId && rawUsers.some(u => u.id === initialUserId)) return initialUserId;
            if (prev && rawUsers.some(u => u.id === prev)) return prev;
            return rawUsers[0].id;
          });
        } else {
          setSelectedUserId('');
        }

        if (assignableRoles.length > 0) {
          setSelectedRoleId(prev => {
            if (initialRoleId && assignableRoles.some(r => r.id === initialRoleId)) return initialRoleId;
            if (prev && assignableRoles.some(r => r.id === prev)) return prev;
            return assignableRoles[0].id;
          });
        } else {
          setSelectedRoleId('');
        }
      } catch (err) {
        if (isMounted) showToast('Failed to load organization structure: ' + err.message, 'error');
      } finally {
        if (isMounted) setIsLoadingHierarchy(false);
      }
    }
    loadInitialData();
    return () => { isMounted = false; };
  }, [currentUser?.companyId, currentUser?.company?.id]);

  const currentTargetId = targetType === 'user' ? selectedUserId : selectedRoleId;
  const currentTargetKey = currentTargetId ? `${targetType}:${currentTargetId}` : '';

  const selectedUserObj = useMemo(
    () => usersList.find(u => u.id === selectedUserId) || null,
    [usersList, selectedUserId]
  );

  const selectedRoleObj = useMemo(() => {
    if (targetType === 'role') {
      return rolesList.find(r => r.id === selectedRoleId) || null;
    }
    if (!selectedUserObj) return null;
    return rolesList.find(r =>
      (selectedUserObj.roleId && r.id === selectedUserObj.roleId) ||
      (selectedUserObj.role && (r.code === selectedUserObj.role || r.name?.toLowerCase() === String(selectedUserObj.role).toLowerCase()))
    ) || null;
  }, [targetType, selectedRoleId, selectedUserObj, rolesList]);

  const allHierarchyIds = useMemo(() => {
    const cIds = new Set();
    const dIds = new Set();
    const sIds = new Set();
    companies.forEach(c => {
      cIds.add(c.id);
      (c.departments || []).forEach(d => {
        dIds.add(d.id);
        (d.sections || []).forEach(s => sIds.add(s.id));
      });
    });
    return { cIds, dIds, sIds };
  }, [companies]);

  const applyRightsState = (r) => {
    const isAll = Boolean(r?.allAccess);
    setAllAccess(isAll);

    if (isAll) {
      setSelectedCompanyIds(new Set(allHierarchyIds.cIds));
      setSelectedDepartmentIds(new Set(allHierarchyIds.dIds));
      setSelectedSectionIds(new Set(allHierarchyIds.sIds));
      return;
    }

    const cSet = new Set(r?.companyIds || []);
    const dSet = new Set(r?.departmentIds || []);
    const sSet = new Set(r?.sectionIds || []);

    (r?.scopes || []).forEach(sc => {
      if (sc.companyId) cSet.add(sc.companyId);
      if (sc.departmentId) dSet.add(sc.departmentId);
      if (sc.sectionId) sSet.add(sc.sectionId);

      const comp = companies.find(c => c.id === sc.companyId);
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

    setSelectedCompanyIds(new Set([...cSet].filter(id => allHierarchyIds.cIds.has(id))));
    setSelectedDepartmentIds(new Set([...dSet].filter(id => allHierarchyIds.dIds.has(id))));
    setSelectedSectionIds(new Set([...sSet].filter(id => allHierarchyIds.sIds.has(id))));
  };

  useEffect(() => {
    if (isLoadingHierarchy) return;
    if (!currentTargetId) {
      setIsLoadingRights(false);
      setLoadedKey('');
      return;
    }
    let isMounted = true;
    async function loadRights() {
      setIsLoadingRights(true);
      try {
        const queryParam = targetType === 'role'
          ? `targetType=role&targetId=${encodeURIComponent(currentTargetId)}`
          : `targetType=user&targetId=${encodeURIComponent(currentTargetId)}`;
        const res = await api.get(`/admin/data-rights?${queryParam}`);
        if (isMounted) {
          const source = res?.effectiveSource || (res?.isConfigured ? targetType : 'default');
          setEffectiveSource(source);
          applyRightsState(res?.effectiveDataRights || res?.dataRights || { allAccess: true });
          setLoadedKey(`${targetType}:${currentTargetId}`);
        }
      } catch (_) {
        if (isMounted) {
          setEffectiveSource('default');
          applyRightsState({ allAccess: true });
          setLoadedKey(`${targetType}:${currentTargetId}`);
        }
      } finally {
        if (isMounted) setIsLoadingRights(false);
      }
    }
    loadRights();
    return () => { isMounted = false; };
  }, [targetType, currentTargetId, isLoadingHierarchy]);

  const prepareGranularSets = () => {
    if (!allAccess) {
      return {
        cSet: new Set(selectedCompanyIds),
        dSet: new Set(selectedDepartmentIds),
        sSet: new Set(selectedSectionIds)
      };
    }
    setAllAccess(false);
    return {
      cSet: new Set(allHierarchyIds.cIds),
      dSet: new Set(allHierarchyIds.dIds),
      sSet: new Set(allHierarchyIds.sIds)
    };
  };

  const commitSets = ({ cSet, dSet, sSet }) => {
    setSelectedCompanyIds(cSet);
    setSelectedDepartmentIds(dSet);
    setSelectedSectionIds(sSet);
  };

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
    commitSets(state);
  };

  const handleToggleDepartment = (dept, comp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || isDepartmentChecked(dept);
    if (currentlyChecked) {
      state.dSet.delete(dept.id);
      (dept.sections || []).forEach(s => state.sSet.delete(s.id));
      const anySibling = (comp.departments || []).some(
        d => d.id !== dept.id && (state.dSet.has(d.id) || (d.sections || []).some(s => state.sSet.has(s.id)))
      );
      if (!anySibling) state.cSet.delete(comp.id);
    } else {
      state.cSet.add(comp.id);
      state.dSet.add(dept.id);
      (dept.sections || []).forEach(s => state.sSet.add(s.id));
    }
    commitSets(state);
  };

  const handleToggleSection = (sec, dept, comp) => {
    const state = prepareGranularSets();
    const currentlyChecked = allAccess || state.sSet.has(sec.id);
    if (currentlyChecked) {
      state.sSet.delete(sec.id);
      if (!(dept.sections || []).some(s => state.sSet.has(s.id))) {
        state.dSet.delete(dept.id);
      }
      const anyCompDept = (comp.departments || []).some(
        d => state.dSet.has(d.id) || (d.sections || []).some(s => state.sSet.has(s.id))
      );
      if (!anyCompDept) state.cSet.delete(comp.id);
    } else {
      state.cSet.add(comp.id);
      state.dSet.add(dept.id);
      state.sSet.add(sec.id);
    }
    commitSets(state);
  };

  const handleSelectAll = () => {
    setAllAccess(true);
    setSelectedCompanyIds(new Set(allHierarchyIds.cIds));
    setSelectedDepartmentIds(new Set(allHierarchyIds.dIds));
    setSelectedSectionIds(new Set(allHierarchyIds.sIds));
  };

  const handleClearAll = () => {
    setAllAccess(false);
    setSelectedCompanyIds(new Set());
    setSelectedDepartmentIds(new Set());
    setSelectedSectionIds(new Set());
  };

  const handleReset = async () => {
    if (!currentTargetId) return;
    try {
      const res = await api.get(`/admin/data-rights?targetType=${targetType}&targetId=${encodeURIComponent(currentTargetId)}`);
      setEffectiveSource(res?.effectiveSource || (res?.isConfigured ? targetType : 'default'));
      applyRightsState(res?.effectiveDataRights || res?.dataRights || { allAccess: true });
      showToast('Reset to saved data rights');
    } catch (err) {
      showToast(err.message || 'Failed to reset', 'error');
    }
  };

  const handleSaveDataRights = async () => {
    if (!currentTargetId) {
      showToast(`Please select a ${targetType === 'role' ? 'role' : 'user'} first`, 'error');
      return;
    }

    setIsSaving(true);
    try {
      const scopes = [];
      companies.forEach(comp => {
        const depts = comp.departments || [];
        if (isCompanyChecked(comp) && depts.length > 0) {
          scopes.push({ companyId: comp.id, departmentId: null, sectionId: null });
          return;
        }
        if (depts.length === 0 && selectedCompanyIds.has(comp.id)) {
          scopes.push({ companyId: comp.id, departmentId: null, sectionId: null });
          return;
        }
        depts.forEach(dept => {
          const secs = dept.sections || [];
          if (isDepartmentChecked(dept)) {
            scopes.push({ companyId: comp.id, departmentId: dept.id, sectionId: null });
            return;
          }
          secs.forEach(sec => {
            if (selectedSectionIds.has(sec.id)) {
              scopes.push({ companyId: comp.id, departmentId: dept.id, sectionId: sec.id });
            }
          });
        });
      });

      const payload = {
        targetType,
        targetId: currentTargetId,
        allAccess,
        scopes,
        companyIds: Array.from(selectedCompanyIds),
        departmentIds: Array.from(selectedDepartmentIds),
        sectionIds: Array.from(selectedSectionIds),
        taxonomyScopes: [],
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

      const res = await api.post('/admin/data-rights', payload);
      if (res?.success) {
        setEffectiveSource(targetType);
        if (res.dataRights) {
          applyRightsState(res.dataRights);
        }
        const currentUserMatches =
          currentUser &&
          ((targetType === 'user' && (currentTargetId === currentUser.id || currentTargetId === currentUser.username)) ||
            (targetType === 'role' && (currentTargetId === currentUser.roleId || currentTargetId === currentUser.role?.id || currentTargetId === currentUser.role?.code)));
        if (currentUserMatches && typeof refreshProfile === 'function') {
          await refreshProfile();
        }
        const targetName = targetType === 'role'
          ? (selectedRoleObj?.name || 'Role')
          : (selectedUserObj?.name || selectedUserObj?.fullName || selectedUserObj?.username || 'User');
        showToast(`Data rights saved for ${targetName}.`);
      } else {
        throw new Error(res?.message || 'Save failed');
      }
    } catch (err) {
      showToast(err.message || 'Error saving data rights', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const qLower = searchQuery.toLowerCase().trim();
  const isAllExpanded = companies.length > 0 && companies.every(c =>
    expandedCompanies[c.id] !== false &&
    (c.departments || []).every(d => expandedDepts[d.id] !== false)
  );

  const toggleAllExpanded = () => {
    const nextVal = !isAllExpanded;
    const nextComp = {};
    const nextDept = {};
    companies.forEach(c => {
      nextComp[c.id] = nextVal;
      (c.departments || []).forEach(d => {
        nextDept[d.id] = nextVal;
      });
    });
    setExpandedCompanies(nextComp);
    setExpandedDepts(nextDept);
  };

  const isMatrixReady = !isLoadingHierarchy && !isLoadingRights && (!currentTargetKey || loadedKey === currentTargetKey);

  const sourceLabel = targetType === 'user'
    ? (effectiveSource === 'user'
        ? 'Custom user scope'
        : effectiveSource === 'role'
          ? 'Inherited from role'
          : 'Default full access')
    : (effectiveSource === 'role' ? 'Custom role scope' : 'Default full access');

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
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="text-xs font-medium">{toastMessage}</span>
          <button onClick={() => setToastMessage('')} className="ml-2 hover:opacity-75 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Breadcrumb & Header (matches User Management & Roles) */}
      <div className="mb-5">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
          <span className="cursor-pointer hover:text-slate-700" onClick={() => navigate('/admin/users')}>
            &larr; Administration
          </span>
          <span>&gt;</span>
          <span className="text-[#6C2BD9] font-medium">Data Rights</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Data Rights</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Control record visibility by Company, Department, and Section for users and user groups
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
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>

      {/* Target Selection Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          {/* Assign To Switch */}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Assign To</label>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => {
                  if (targetType !== 'user') {
                    setIsLoadingRights(true);
                    setLoadedKey('');
                    setTargetType('user');
                  }
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                  targetType === 'user'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                User
              </button>
              <button
                type="button"
                onClick={() => {
                  if (targetType !== 'role') {
                    setIsLoadingRights(true);
                    setLoadedKey('');
                    setTargetType('role');
                  }
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                  targetType === 'role'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                User Group / Role
              </button>
            </div>
          </div>

          {/* Target Select */}
          <div className="flex-1 min-w-[240px] max-w-sm">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {targetType === 'user' ? 'Select User' : 'Select Role'}
            </label>
            {targetType === 'user' ? (
              <select
                value={selectedUserId}
                onChange={(e) => {
                  setIsLoadingRights(true);
                  setLoadedKey('');
                  setSelectedUserId(e.target.value);
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
              >
                <option value="">-- Select User --</option>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name || u.fullName || u.username}{u.role ? ` (${u.role})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={selectedRoleId}
                onChange={(e) => {
                  setIsLoadingRights(true);
                  setLoadedKey('');
                  setSelectedRoleId(e.target.value);
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
              >
                <option value="">-- Select Role --</option>
                {rolesList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Role / Source Readout */}
          {selectedRoleObj && (
            <div className="pb-2 text-xs text-slate-500">
              <span>Role: <strong className="text-slate-800">{selectedRoleObj.name}</strong></span>
              <span className="mx-2 text-slate-300">|</span>
              <span>{sourceLabel}</span>
            </div>
          )}

          {/* Full Access Checkbox */}
          <label className="ml-auto flex items-center gap-2 pb-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isMatrixReady && allAccess}
              disabled={!isMatrixReady || !currentTargetId}
              onChange={(e) => {
                if (e.target.checked) handleSelectAll();
                else handleClearAll();
              }}
              className="h-4 w-4 rounded border-slate-300 text-[#6C2BD9] focus:ring-[#6C2BD9] cursor-pointer disabled:opacity-50"
            />
            <span className="text-xs font-medium text-slate-700">Full Company Access</span>
          </label>
        </div>
      </div>

      {/* Organization Scope Tree-Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {/* Table Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search company, department, section..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={toggleAllExpanded}
              className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg font-medium transition cursor-pointer"
            >
              {isAllExpanded ? 'Collapse All' : 'Expand All'}
            </button>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              onClick={handleSelectAll}
              disabled={!isMatrixReady || !currentTargetId}
              className="px-2.5 py-1.5 text-[#6C2BD9] hover:bg-purple-50 rounded-lg font-medium transition cursor-pointer disabled:opacity-50"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={!isMatrixReady || !currentTargetId}
              className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg font-medium transition cursor-pointer disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Table Header */}
        <div className="grid grid-cols-12 px-4 py-2.5 bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <div className="col-span-7">Organization Unit</div>
          <div className="col-span-2">Level</div>
          <div className="col-span-3 text-right">Scope</div>
        </div>

        {/* Table Body */}
        {!isMatrixReady ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Loading organization hierarchy...
          </div>
        ) : !currentTargetId ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Select a user or role above to manage Company &rarr; Department &rarr; Section access.
          </div>
        ) : companies.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No companies, departments, or sections configured yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {companies.map(comp => {
              const compDepts = comp.departments || [];
              const compMatchesSearch =
                !qLower ||
                comp.name.toLowerCase().includes(qLower) ||
                compDepts.some(
                  d =>
                    d.name.toLowerCase().includes(qLower) ||
                    (d.sections || []).some(s => s.name.toLowerCase().includes(qLower))
                );
              if (!compMatchesSearch) return null;

              const compExpanded = qLower ? true : expandedCompanies[comp.id] !== false;
              const compChecked = isCompanyChecked(comp);
              const compIndet = isCompanyIndeterminate(comp);
              const selectedDeptsInComp = compDepts.filter(d => isDepartmentChecked(d) || isDepartmentIndeterminate(d)).length;

              return (
                <React.Fragment key={comp.id}>
                  {/* Company Row */}
                  <div className="grid grid-cols-12 items-center px-4 py-3 bg-slate-50/60 hover:bg-slate-50 transition text-xs">
                    <div className="col-span-7 flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setExpandedCompanies(prev => ({ ...prev, [comp.id]: !compExpanded }))}
                        className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {compExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                      <IndeterminateCheckbox
                        checked={compChecked}
                        indeterminate={compIndet}
                        onChange={() => handleToggleCompany(comp)}
                      />
                      <span
                        onClick={() => handleToggleCompany(comp)}
                        className="font-semibold text-slate-900 truncate cursor-pointer select-none"
                      >
                        {comp.name}
                      </span>
                    </div>
                    <div className="col-span-2 text-slate-500">Company</div>
                    <div className="col-span-3 text-right text-slate-500">
                      {compChecked
                        ? `All ${compDepts.length} dept${compDepts.length === 1 ? '' : 's'}`
                        : selectedDeptsInComp > 0
                          ? `${selectedDeptsInComp} of ${compDepts.length} dept${compDepts.length === 1 ? '' : 's'}`
                          : 'None'}
                    </div>
                  </div>

                  {/* Department & Section Rows */}
                  {compExpanded && (
                    compDepts.length === 0 ? (
                      <div className="px-14 py-3 text-xs text-slate-400">
                        No departments added under {comp.name}.
                      </div>
                    ) : (
                      compDepts.map(dept => {
                        const deptSecs = dept.sections || [];
                        const deptMatches =
                          !qLower ||
                          comp.name.toLowerCase().includes(qLower) ||
                          dept.name.toLowerCase().includes(qLower) ||
                          deptSecs.some(s => s.name.toLowerCase().includes(qLower));
                        if (!deptMatches) return null;

                        const deptExpanded = qLower ? true : expandedDepts[dept.id] !== false;
                        const deptChecked = isDepartmentChecked(dept);
                        const deptIndet = isDepartmentIndeterminate(dept);
                        const selectedSecCount = deptSecs.filter(s => allAccess || selectedSectionIds.has(s.id)).length;

                        const filteredSecs = deptSecs.filter(
                          s => !qLower || dept.name.toLowerCase().includes(qLower) || s.name.toLowerCase().includes(qLower)
                        );

                        return (
                          <React.Fragment key={dept.id}>
                            {/* Department Row */}
                            <div className="grid grid-cols-12 items-center px-4 py-2.5 pl-10 hover:bg-[#F5F3FF]/40 transition text-xs">
                              <div className="col-span-7 flex items-center gap-2.5 min-w-0">
                                {deptSecs.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedDepts(prev => ({ ...prev, [dept.id]: !deptExpanded }))}
                                    className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    {deptExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                  </button>
                                ) : (
                                  <span className="w-4" />
                                )}
                                <IndeterminateCheckbox
                                  checked={deptChecked}
                                  indeterminate={deptIndet}
                                  onChange={() => handleToggleDepartment(dept, comp)}
                                />
                                <span
                                  onClick={() => handleToggleDepartment(dept, comp)}
                                  className="font-medium text-slate-800 truncate cursor-pointer select-none"
                                >
                                  {dept.name}
                                </span>
                              </div>
                              <div className="col-span-2 text-slate-500">Department</div>
                              <div className="col-span-3 text-right text-slate-500">
                                {deptSecs.length === 0
                                  ? (deptChecked ? 'Allowed' : 'None')
                                  : deptChecked
                                    ? `All ${deptSecs.length} section${deptSecs.length === 1 ? '' : 's'}`
                                    : selectedSecCount > 0
                                      ? `${selectedSecCount} of ${deptSecs.length} section${deptSecs.length === 1 ? '' : 's'}`
                                      : 'None'}
                              </div>
                            </div>

                            {/* Section Rows */}
                            {deptExpanded && filteredSecs.map(sec => {
                              const secChecked = allAccess || selectedSectionIds.has(sec.id);
                              return (
                                <label
                                  key={sec.id}
                                  className="grid grid-cols-12 items-center px-4 py-2 pl-20 hover:bg-[#F5F3FF]/40 transition text-xs cursor-pointer select-none"
                                >
                                  <div className="col-span-7 flex items-center gap-2.5 min-w-0">
                                    <IndeterminateCheckbox
                                      checked={secChecked}
                                      onChange={() => handleToggleSection(sec, dept, comp)}
                                    />
                                    <span className={secChecked ? 'text-slate-900 font-medium truncate' : 'text-slate-600 truncate'}>
                                      {sec.name}
                                    </span>
                                  </div>
                                  <div className="col-span-2 text-slate-400">Section</div>
                                  <div className="col-span-3 text-right">
                                    <span className={secChecked ? 'text-[#6C2BD9] font-medium' : 'text-slate-400'}>
                                      {secChecked ? 'Allowed' : 'Restricted'}
                                    </span>
                                  </div>
                                </label>
                              );
                            })}
                          </React.Fragment>
                        );
                      })
                    )
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        {/* Table Footer */}
        <div className="px-4 py-3 bg-[#F8FAFC] border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {allAccess
              ? 'Full access across the entire company'
              : `${selectedDepartmentIds.size} department${selectedDepartmentIds.size === 1 ? '' : 's'}, ${selectedSectionIds.size} section${selectedSectionIds.size === 1 ? '' : 's'} selected`}
          </span>
          {!allAccess &&
            selectedCompanyIds.size === 0 &&
            selectedDepartmentIds.size === 0 &&
            selectedSectionIds.size === 0 && (
              <span className="text-amber-600 font-medium">
                No access selected — this {targetType === 'role' ? 'role' : 'user'} will see 0 records.
              </span>
            )}
        </div>
      </div>
    </div>
  );
}
