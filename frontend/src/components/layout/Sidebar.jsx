import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Asset360Logo } from '../common/Asset360Logo';
import { isMasterTabAllowedByDataRights } from '../../utils/dataRights';
import {
  LayoutDashboard,
  Package,
  Boxes,
  Inbox,
  ArrowLeftRight,
  ClipboardCheck,
  DollarSign,
  Wrench,
  FileCheck,
  MapPin,
  Cpu,
  Map,
  Trash2,
  BarChart3,
  Database,
  ShieldCheck,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Circle,
  LogOut,
  Sparkles
} from 'lucide-react';
import clsx from 'clsx';

export const NAV_STRUCTURE = [
  {
    id: 'dashboard',
    name: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'IT_MANAGER', 'FACILITIES', 'AUDITOR', 'MANAGEMENT']
  },
  {
    id: 'assets',
    name: 'Assets',
    path: '/assets',
    icon: Package,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'IT_MANAGER', 'FACILITIES', 'RECEIVING', 'CUSTODIAN', 'TECHNICIAN', 'AUDITOR', 'MANAGEMENT'],
    subItems: [
      { name: 'Asset Register', path: '/assets', roles: ['*'] },
      { name: 'New Asset Registration', path: '/assets/new', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'RECEIVING'] },
      { name: 'My Assets', path: '/assets/my-assets', roles: ['CUSTODIAN', 'SYS_ADMIN', 'ASSET_ADMIN', 'MANAGEMENT'] },
      { name: 'Asset Edit / Update', path: '/assets/edit/AST-000128', roles: ['SYS_ADMIN', 'ASSET_ADMIN'] },
      { name: 'Bulk Upload', path: '/assets/bulk-upload', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'IT_MANAGER'] },
      { name: 'Asset Hierarchy', path: '/assets/hierarchy', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'AUDITOR', 'IT_MANAGER', 'MANAGEMENT'] },
      { name: 'Asset Approvals', path: '/assets/approvals', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'MANAGEMENT', 'FINANCE'] }
    ]
  },
  {
    id: 'receiving',
    name: 'Receiving & Tagging',
    path: '/receiving',
    icon: Inbox,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'RECEIVING'],
    subItems: [
      { name: 'Receive with PO', path: '/receiving' },
      { name: 'Receive without PO', path: '/receiving/without-po' },
      { name: 'Tag Assets', path: '/tagging' },
      { name: 'Bulk Tagging', path: '/receiving/bulk-tagging' },
      { name: 'Print Tags', path: '/receiving/print-tags' },
      { name: 'Receive History', path: '/receiving/history' }
    ]
  },
  {
    id: 'tracking',
    name: 'Tracking & Location',
    path: '/rtls',
    icon: MapPin,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FACILITIES', 'IT_MANAGER', 'TECHNICIAN'],
    subItems: [
      { name: 'Asset Tracking', path: '/rtls' },
      { name: 'RTLS Map & Location', path: '/rtls/map' },
      { name: 'Geofencing', path: '/geofencing', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FACILITIES'] },
      { name: 'Location History', path: '/location-history' },
      { name: 'Proximity Search', path: '/proximity-search' }
    ]
  },
  {
    id: 'discovery',
    name: 'Auto Discovery',
    path: '/discovery',
    icon: Cpu,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'IT_MANAGER'],
    subItems: [
      { name: 'Network Discovery', path: '/discovery' },
      { name: 'Discovery Jobs', path: '/discovery/jobs' },
      { name: 'Discovered Devices', path: '/discovery/devices' },
      { name: 'Import to Asset360', path: '/discovery/import' },
      { name: 'Discovery Settings', path: '/discovery/settings' }
    ]
  },
  {
    id: 'movements',
    name: 'Assignment & Movement',
    path: '/movements',
    icon: ArrowLeftRight,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'CUSTODIAN', 'FINANCE', 'MANAGEMENT', 'FACILITIES'],
    subItems: [
      { name: 'Assign Asset', path: '/movements/assign', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FACILITIES'] },
      { name: 'Transfer / Movement', path: '/movements/transfer', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'CUSTODIAN', 'FACILITIES'] },
      { name: 'Movement Approvals', path: '/movements/approvals', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'MANAGEMENT', 'FINANCE'] },
      { name: 'Movement History', path: '/movements/history', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'CUSTODIAN', 'MANAGEMENT', 'FINANCE', 'AUDITOR'] }
    ]
  },
  {
    id: 'stocktakes',
    name: 'Verification & Audit',
    path: '/stocktakes',
    icon: ClipboardCheck,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'AUDITOR', 'FINANCE', 'MANAGEMENT'],
    subItems: [
      { name: 'Asset Verification', path: '/stocktakes/verify' },
      { name: 'Audit Management', path: '/stocktakes/management', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'AUDITOR'] },
      { name: 'Audit Execution', path: '/stocktakes/execution', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'AUDITOR'] },
      { name: 'Audit Reports', path: '/stocktakes/reports' }
    ]
  },
  {
    id: 'maintenance',
    name: 'Maintenance',
    path: '/maintenance',
    icon: Wrench,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'TECHNICIAN', 'FACILITIES'],
    subItems: [
      { name: 'Work Orders', path: '/maintenance' },
      { name: 'Maintenance Plans', path: '/maintenance/plans', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FACILITIES'] },
      { name: 'Preventive Maintenance', path: '/maintenance/preventive' },
      { name: 'Service Providers', path: '/maintenance/providers', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FACILITIES'] },
      { name: 'Spare Parts & Inventory', path: '/maintenance/spare-parts' },
      { name: 'Stock Levels', path: '/inventory/levels' },
      { name: 'Stock Ledger', path: '/inventory/ledger' }
    ]
  },
  {
    id: 'disposal',
    name: 'Disposal',
    path: '/disposals',
    icon: Trash2,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'AUDITOR', 'MANAGEMENT'],
    subItems: [
      { name: 'Disposal Workbench', path: '/disposals?tab=workbench' },
      { name: 'Disposed Assets Ledger', path: '/disposals?tab=ledger' },
      { name: 'Pending Disposal', path: '/disposals?tab=pending' }
    ]
  },
  {
    id: 'reports',
    name: 'Reports & Analytics',
    path: '/reports',
    icon: BarChart3,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'AUDITOR', 'MANAGEMENT', 'FACILITIES', 'IT_MANAGER'],
    subItems: [
      { name: 'Dashboard Reports', path: '/reports' },
      { name: 'Asset Reports', path: '/reports?category=assets' },
      { name: 'Inventory Reports', path: '/reports?category=inventory', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'TECHNICIAN', 'FACILITIES'] },
      { name: 'Maintenance Reports', path: '/reports?category=maintenance', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'TECHNICIAN', 'FACILITIES'] },
      { name: 'Financial Reports', path: '/reports?category=financial', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'MANAGEMENT'] },
      { name: 'Compliance Reports', path: '/reports?category=compliance', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'AUDITOR', 'FINANCE', 'MANAGEMENT'] },
      { name: 'Custom Reports', path: '/reports?category=custom', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'AUDITOR', 'MANAGEMENT'] },
      { name: 'Scheduled Reports', path: '/reports?category=scheduled', roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'AUDITOR', 'MANAGEMENT'] }
    ]
  },
  {
    id: 'ai-assistant',
    name: 'AI Assistant & Insights',
    path: '/ai-insights',
    icon: Sparkles,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN', 'FINANCE', 'IT_MANAGER', 'MANAGEMENT']
  },
  {
    id: 'master-data',
    name: 'Master Data',
    path: '/admin/master-data',
    icon: Database,
    roles: ['SYS_ADMIN', 'ASSET_ADMIN'],
    subItems: [
      { name: 'Item Master', path: '/admin/master-data?tab=item-master' },
      { name: 'Asset Group', path: '/admin/master-data?tab=asset-groups' },
      { name: 'Asset Sub-Group', path: '/admin/master-data?tab=sub-groups' },
      { name: 'Category', path: '/admin/master-data?tab=categories' },
      { name: 'Sub-Category', path: '/admin/master-data?tab=subcategories' },
      { name: 'Custodian', path: '/admin/master-data?tab=custodians' },
      { name: 'Location', path: '/admin/master-data?tab=locations' },
      { name: 'Location Level 1', path: '/admin/master-data?tab=location-level-1' },
      { name: 'Location Level 2', path: '/admin/master-data?tab=location-level-2' },
      { name: 'Location Level 3', path: '/admin/master-data?tab=location-level-3' },
      { name: 'Location Level 4', path: '/admin/master-data?tab=location-level-4' },
      { name: 'Department', path: '/admin/master-data?tab=departments' },
      { name: 'Section', path: '/admin/master-data?tab=cost-centers' },
      { name: 'Supplier', path: '/admin/master-data?tab=suppliers' },
      { name: 'Manufacturer', path: '/admin/master-data?tab=manufacturers' },
      { name: 'Brand', path: '/admin/master-data?tab=brands' },
      { name: 'UOM', path: '/admin/master-data?tab=uom' },
      { name: 'Status Code', path: '/admin/master-data?tab=status-codes' },
      { name: 'Condition', path: '/admin/master-data?tab=conditions' },
      { name: 'Disposal Status', path: '/admin/master-data?tab=disposal-statuses' },
      { name: 'Depreciation Policy', path: '/admin/master-data?tab=depreciation' }
    ]
  },
  {
    id: 'administration',
    name: 'Administration',
    path: '/admin/users',
    icon: Settings,
    roles: ['SYS_ADMIN'],
    subItems: [
      { name: 'Workflow Configuration', path: '/admin/workflows' },
      { name: 'User Management', path: '/admin/users' },
      { name: 'Data Rights', path: '/admin/data-rights' },
      { name: 'Roles & Permissions', path: '/admin/roles' },
      { name: 'System Configuration', path: '/admin/system-config' },
      { name: 'Code Prefix Settings', path: '/admin/master-data?tab=code-prefixes' },
      { name: 'Integrations', path: '/admin/integrations' },
      { name: 'Audit Logs', path: '/admin/audit-logs' },
      { name: 'Email Notifications', path: '/admin/notifications' },
      { name: 'Notification Templates', path: '/admin/notifications?tab=TEMPLATES' },
      { name: 'Backup & Scheduler', path: '/admin/backup-scheduler' }
    ]
  }
];

const getBestActiveSubPath = (subItems, pathname, search) => {
  if (!subItems || subItems.length === 0) return null;
  const fullUrl = pathname + search;

  // 1. Exact match on full URL (pathname + search)
  const exactFullMatch = subItems.find(sub => sub.path === fullUrl);
  if (exactFullMatch) return exactFullMatch.path;

  // 2. If search has query parameters (e.g. ?tab=businessUnits or ?category=assets)
  if (search && search.includes('=')) {
    const searchParam = search.slice(1); // e.g. "tab=businessUnits"
    const queryMatch = subItems.find(sub => sub.path.includes('?') && sub.path.includes(searchParam));
    if (queryMatch) return queryMatch.path;
  }

  // 2b. If on /admin/master-data without specific tab or with ?tab=asset-groups, match Asset Groups
  if ((pathname === '/admin/master-data' || pathname === '/master-data') && (!search || !search.includes('tab=') || search.includes('tab=asset-groups'))) {
    const agSub = subItems.find(sub => sub.name === 'Asset Groups');
    if (agSub) return agSub.path;
  }

  // 2c. If on /disposals without tab or with ?tab=workbench, match Disposal Workbench
  if ((pathname === '/disposals' || pathname === '/disposal') && (!search || !search.includes('tab=') || search.includes('tab=workbench'))) {
    const wbSub = subItems.find(sub => sub.name === 'Disposal Workbench');
    if (wbSub) return wbSub.path;
  }

  // 3. Match sub-item without query param if search is empty or no query match
  const exactPathMatch = subItems.find(sub => {
    if (sub.path.includes('?')) return false;
    return sub.path === pathname ||
      (sub.path === '/admin/integrations' && (pathname === '/admin/integrations' || pathname === '/integrations')) ||
      (sub.path === '/admin/audit-logs' && (pathname === '/admin/audit-logs' || pathname === '/audit-logs' || pathname === '/audit-trail')) ||
      (sub.path === '/admin/notifications' && (pathname === '/admin/notifications' || pathname === '/notifications')) ||
      (sub.path === '/admin/backup-scheduler' && (pathname === '/admin/backup-scheduler' || pathname === '/backup-scheduler')) ||
      (sub.path === '/assets' && pathname === '/assets' && !search) ||
      (sub.path === '/tagging' && (pathname === '/tagging' || pathname === '/receiving/tag-assets')) ||
      (sub.path === '/receiving/without-po' && (pathname === '/receiving/without-po' || pathname === '/receive-without-po')) ||
      (sub.path === '/discovery' && (pathname === '/discovery' || pathname === '/discovery/network') && (!search || search.includes('tab=network') || (!search.includes('tab=jobs') && !search.includes('tab=devices')))) ||
      (sub.path === '/discovery/jobs' && (pathname === '/discovery/jobs' || (pathname === '/discovery' && search.includes('tab=jobs')))) ||
      (sub.path === '/discovery/devices' && (pathname === '/discovery/devices' || (pathname === '/discovery' && search.includes('tab=devices')))) ||
      (sub.path === '/discovery/import' && pathname === '/discovery/import') ||
      (sub.path === '/discovery/settings' && pathname === '/discovery/settings') ||
      (sub.path === '/movements/assign' && pathname === '/movements/assign') ||
      (sub.path === '/movements/transfer' && ((pathname === '/movements/transfer' && !search.includes('approvals') && !search.includes('history')) || (pathname === '/movements' && search.includes('transfer')))) ||
      (sub.path === '/movements/approvals' && (pathname === '/movements/approvals' || pathname === '/movement-approvals' || (pathname === '/movements/transfer' && search.includes('approvals')))) ||
      (sub.path === '/movements/history' && (pathname === '/movements/history' || pathname === '/movement-history' || (pathname === '/movements/transfer' && search.includes('history')))) ||
      (sub.path === '/stocktakes/verify' && (pathname === '/stocktakes/verify' || pathname === '/stocktakes' || pathname.startsWith('/verification'))) ||
      (sub.path === '/stocktakes/management' && pathname === '/stocktakes/management') ||
      (sub.path === '/stocktakes/execution' && pathname === '/stocktakes/execution') ||
      (sub.path === '/maintenance' && pathname === '/maintenance') ||
      (sub.path === '/maintenance/plans' && (pathname === '/maintenance/plans' || pathname === '/maintenance-plans')) ||
      (sub.path === '/maintenance/preventive' && (pathname === '/maintenance/preventive' || pathname === '/preventive-maintenance')) ||
      (sub.path === '/maintenance/providers' && (pathname === '/maintenance/providers' || pathname === '/service-providers')) ||
      (sub.path === '/maintenance/spare-parts' && (pathname === '/maintenance/spare-parts' || pathname === '/spare-parts' || pathname === '/inventory' || pathname === '/maintenance/inventory')) ||
      ((sub.path === '/inventory/levels' || sub.path === '/maintenance/inventory/levels') && (pathname === '/inventory/levels' || pathname === '/maintenance/inventory/levels')) ||
      ((sub.path === '/inventory/ledger' || sub.path === '/maintenance/inventory/ledger') && (pathname === '/inventory/ledger' || pathname === '/maintenance/inventory/ledger')) ||
      ((sub.path === '/rtls/map' || sub.path === '/location-map') && (pathname === '/rtls/map' || pathname === '/location-map')) ||
      ((sub.path === '/rtls' || sub.path === '/asset-tracking') && (pathname === '/rtls' || pathname === '/asset-tracking'));
  });

  if (exactPathMatch) return exactPathMatch.path;

  // 4. Fallback: longest prefix match if no exact match
  const matchingSubs = subItems.filter(sub => {
    if (sub.path.includes('?') || sub.path === '/') return false;
    return pathname === sub.path || pathname.startsWith(sub.path + '/');
  });
  if (matchingSubs.length > 0) {
    matchingSubs.sort((a, b) => b.path.length - a.path.length);
    return matchingSubs[0].path;
  }
  return null;
};

export function Sidebar({ collapsed, setCollapsed }) {
  const { user, logout, can, hasMasterPermission } = useAuth();
  const location = useLocation();
  const userRoleCode = user?.role?.code || 'SYS_ADMIN';

  const [openMenus, setOpenMenus] = useState({
    assets: location.pathname.startsWith('/assets'),
    receiving: location.pathname.startsWith('/receiving') || location.pathname.startsWith('/tagging') || location.pathname === '/receiving',
    tracking: location.pathname.startsWith('/rtls') || location.pathname.startsWith('/geofencing') || location.pathname.startsWith('/location-history') || location.pathname.startsWith('/proximity-search') || location.pathname.startsWith('/maps') || location.pathname.startsWith('/asset-tracking') || location.pathname.startsWith('/location-map'),
    discovery: location.pathname.startsWith('/discovery'),
    movements: location.pathname.startsWith('/movements') || location.pathname.startsWith('/movement-approvals') || location.pathname.startsWith('/movement-history'),
    stocktakes: location.pathname.startsWith('/stocktakes') || location.pathname.startsWith('/verification'),
    maintenance: location.pathname.startsWith('/maintenance') || location.pathname.startsWith('/service-providers') || location.pathname.startsWith('/spare-parts') || location.pathname.startsWith('/preventive-maintenance') || location.pathname.startsWith('/inventory'),
    disposal: location.pathname.startsWith('/disposals') || location.pathname.startsWith('/disposal'),
    reports: location.pathname.startsWith('/reports'),
    'master-data': false,
    administration: false
  });

  useEffect(() => {
    if (location.pathname.startsWith('/disposals') || location.pathname.startsWith('/disposal')) {
      setOpenMenus(prev => ({ ...prev, disposal: true }));
    }
  }, [location.pathname]);

  const toggleSubmenu = (menuId) => {
    setOpenMenus(prev => ({
      ...prev,
      [menuId]: !prev[menuId]
    }));
  };

  const isAllowedByDataRightsModule = (itemId, subPath = null) => {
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
  };

  const visibleNavItems = NAV_STRUCTURE.filter(item => {
    if (!isAllowedByDataRightsModule(item.id)) return false;

    // Only SYS_ADMIN has super-admin bypass
    if (userRoleCode === 'SYS_ADMIN') return true;

    let perms = user?.role?.permissions;
    if (typeof perms === 'string') {
      try { perms = JSON.parse(perms); } catch (_) { perms = null; }
    }

    // Dashboard stays visible as landing screen unless explicitly restricted by Data Rights or Role dashboard: []
    if (item.id === 'dashboard') {
      if (perms && typeof perms === 'object' && !Array.isArray(perms) && Array.isArray(perms.dashboard)) {
        return perms.dashboard.length > 0;
      }
      return true;
    }

    // Master data module visibility check
    if (item.id === 'master-data') {
      if (perms && typeof perms === 'object' && !Array.isArray(perms) && Object.keys(perms).length > 0) {
        // If parent master-data module is defined with actions OR any master_data_* key has View or any action
        const modActions = perms['master-data'] || perms['master_data'];
        if (Array.isArray(modActions) && modActions.length > 0) return true;
        const hasAnyMasterPerm = Object.keys(perms).some(k => k.startsWith('master_data_') && Array.isArray(perms[k]) && perms[k].length > 0);
        if (hasAnyMasterPerm) return true;
        return false;
      }
      if (userRoleCode === 'ASSET_ADMIN') return true;
      if (user?.dataRights && !user.dataRights.allAccess && Array.isArray(user.dataRights.moduleScopes?.['master-data'])) {
        return user.dataRights.moduleScopes['master-data'].length > 0;
      }
      return false;
    }

    // Check dynamic permissions matrix object if configured by Administrator
    if (perms && typeof perms === 'object' && !Array.isArray(perms) && Object.keys(perms).length > 0) {
      const modActions = perms[item.id] || (item.id === 'stocktakes' ? perms['audit'] : null);
      if (Array.isArray(modActions) && modActions.length > 0) return true;
      if (typeof modActions === 'boolean' && modActions) return true;
      // If Administrator defined permissions and this module has 0 actions or is omitted, HIDE IT!
      return false;
    }

    // If custom role has Data Rights moduleScopes explicitly granted even before role matrix cache syncs, allow those granted modules
    if (user?.dataRights && !user.dataRights.allAccess && Array.isArray(user.dataRights.moduleScopes?.[item.id])) {
      return user.dataRights.moduleScopes[item.id].length > 0;
    }

    // Default fallback for unconfigured legacy roles
    if (userRoleCode === 'ASSET_ADMIN') return true;
    if (item.roles.includes('*')) return true;
    return item.roles.includes(userRoleCode);
  }).map(item => {
    if (!item.subItems) return item;

    let perms = user?.role?.permissions;
    if (typeof perms === 'string') {
      try { perms = JSON.parse(perms); } catch (_) { perms = null; }
    }

    const filteredSubs = item.subItems.filter(sub => {
      if (!isAllowedByDataRightsModule(item.id, sub.path)) return false;

      // Strictly reserve 'User Management', 'Data Rights', and 'Roles & Permissions' for SYS_ADMIN only
      const subLower = sub.name.toLowerCase();
      if (subLower.includes('roles & permissions') || subLower.includes('user management') || subLower.includes('data rights')) {
        return userRoleCode === 'SYS_ADMIN';
      }

      if (userRoleCode === 'SYS_ADMIN') return true;

      const hasConfiguredPerms = Boolean(perms && typeof perms === 'object' && !Array.isArray(perms) && Object.keys(perms).length > 0);
      if (!hasConfiguredPerms && user?.dataRights && !user.dataRights.allAccess && Array.isArray(user.dataRights.moduleScopes?.[item.id])) {
        return true;
      }

      // Master data granular filter
      if (item.id === 'master-data') {
        const tabMatch = sub.path.match(/tab=([^&]+)/);
        const tab = tabMatch ? tabMatch[1] : '';
        const entityKey = tab.startsWith('location-level-') ? 'location-levels' : (tab === 'classes' ? 'sub-groups' : (tab === 'asset-conditions' ? 'conditions' : tab));
        return hasMasterPermission ? hasMasterPermission(entityKey, 'View') : true;
      }

      if (hasConfiguredPerms) {
        const modActions = perms[item.id] || (item.id === 'stocktakes' ? perms['audit'] : []);
        if (Array.isArray(modActions)) {
          const subLower = sub.name.toLowerCase();
          // Filter sub-screens by actions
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
          // Default: if module has View or any action, allow viewing this standard screen
          return modActions.length > 0;
        }
      }

      if (userRoleCode === 'ASSET_ADMIN') return true;
      if (!sub.roles || sub.roles.includes('*')) return true;
      return sub.roles.includes(userRoleCode);
    });

    return { ...item, subItems: filteredSubs };
  }).filter(item => {
    // If an item has subItems but all of them are hidden due to role permissions, hide the parent item too
    if (item.subItems && item.subItems.length === 0) return false;
    return true;
  });

  return (
    <aside
      className={clsx(
        'bg-white border-r border-slate-200 flex flex-col h-full justify-between transition-all duration-300 z-30 select-none relative shadow-xs',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      {/* Sidebar Top Header */}
      <div className="flex flex-col flex-1 min-h-0">
        <div className={clsx('h-16 flex items-center justify-between border-b border-slate-200 shrink-0 gap-2', collapsed ? 'px-2 justify-center' : 'px-4')}>
          <div className="flex items-center gap-2 overflow-hidden shrink-0">
            {collapsed ? (
              <Asset360Logo size="sm" showText={false} />
            ) : (
              <Asset360Logo size="md" showText={true} />
            )}
          </div>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-all shrink-0 cursor-pointer shadow-2xs border border-slate-200"
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4 text-brand-600" /> : <ChevronLeft className="w-4 h-4 text-slate-600" />}
          </button>
        </div>

        {/* Navigation Items List */}
        <nav className="flex-1 p-2 space-y-1 overflow-y-auto min-h-0 scrollbar-thin">
          {visibleNavItems.map((item) => {
            const hasSubmenu = Boolean(item.subItems && item.subItems.length > 0);
            const isSubOpen = Boolean(openMenus[item.id]);
            const activeSubPath = hasSubmenu ? getBestActiveSubPath(item.subItems, location.pathname, location.search) : null;
            const isExactActive = location.pathname === item.path;

            return (
              <div key={item.id} className="space-y-0.5">
                {hasSubmenu && !collapsed ? (
                  <div>
                    <button
                      onClick={() => toggleSubmenu(item.id)}
                      className={clsx(
                        'w-full flex items-center justify-between py-2 px-3 rounded-xl text-xs font-semibold transition-all group cursor-pointer',
                        isSubOpen
                          ? 'text-slate-900 bg-slate-100/70 font-bold'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-purple-50/60'
                      )}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <item.icon className="w-4 h-4 flex-shrink-0 text-[#6C2BD9]" />
                        <span className="truncate text-slate-900 font-bold">{item.name}</span>
                      </div>
                      {isSubOpen ? (
                        <ChevronUp className="w-3.5 h-3.5 transition-transform text-[#6C2BD9]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 transition-transform text-slate-400" />
                      )}
                    </button>

                    {/* Sub-menu Items List */}
                    {isSubOpen && (
                      <div className="pl-3 pt-1 pb-1 space-y-0.5">
                        {item.subItems.map((sub) => {
                          const isSubActive = sub.path === activeSubPath;
                          return (
                            <NavLink
                              key={sub.name}
                              to={sub.path}
                              className={() =>
                                clsx(
                                  'flex items-center gap-2.5 py-1.5 px-3 rounded-lg text-xs transition-all',
                                  isSubActive
                                    ? 'text-[#6C2BD9] bg-[#F5F3FF] font-extrabold border-l-4 border-[#6C2BD9] shadow-xs'
                                    : 'text-slate-700 font-medium hover:text-slate-900 hover:bg-purple-50/40'
                                )
                              }
                            >
                              <Circle className={clsx('w-1.5 h-1.5 flex-shrink-0', isSubActive ? 'fill-[#6C2BD9] text-[#6C2BD9]' : 'fill-slate-400 text-slate-400')} />
                              <span className="truncate">{sub.name}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <NavLink
                    to={item.path}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center py-2 rounded-xl text-xs font-semibold transition-all group relative',
                        collapsed ? 'justify-center px-0' : 'justify-between px-3',
                        (isActive && item.path === '/') || (isExactActive && !hasSubmenu)
                          ? 'bg-[#F5F3FF] text-[#6C2BD9] font-extrabold border-l-4 border-[#6C2BD9]'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-purple-50/60'
                      )
                    }
                    title={collapsed ? item.name : undefined}
                  >
                    {({ isActive }) => (
                      <>
                        <div className="flex items-center gap-2.5 truncate">
                          <item.icon className="w-4 h-4 flex-shrink-0 text-[#6C2BD9]" />
                          {!collapsed && <span className={clsx('truncate', (isActive && item.path === '/') || isExactActive ? 'font-extrabold text-[#6C2BD9]' : 'font-semibold text-slate-800')}>{item.name}</span>}
                        </div>
                        {!collapsed && ((isActive && item.path === '/') || isExactActive) && (
                          <ChevronRight className="w-3.5 h-3.5 text-[#6C2BD9] flex-shrink-0" />
                        )}
                      </>
                    )}
                  </NavLink>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer matching reference screenshot */}
      <div className={clsx('p-3 border-t border-slate-200 shrink-0 bg-white space-y-2', collapsed && 'flex flex-col items-center p-2')}>
        {(userRoleCode === 'SYS_ADMIN' || can('administration', 'View') || can('administration', 'Administer')) && (
          <NavLink
            to="/admin/system-config"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-2.5 py-2 px-3 rounded-xl text-xs font-semibold transition-all group cursor-pointer',
                isActive
                  ? 'bg-purple-100 text-black font-extrabold border-l-2 border-[#6C2BD9]'
                  : 'text-black hover:text-black hover:bg-purple-50'
              )
            }
            title="Settings"
          >
            <Settings className="w-4 h-4 text-[#6C2BD9] flex-shrink-0 group-hover:text-black" />
            {!collapsed && <span className="text-black">Settings</span>}
          </NavLink>
        )}

        <button
          onClick={logout}
          className={clsx(
            'w-full flex items-center justify-center gap-2 rounded-xl font-semibold text-xs transition-all cursor-pointer shadow-xs',
            'bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200 active:scale-[0.98]',
            collapsed ? 'p-2' : 'px-3 py-1.5'
          )}
          title="Logout"
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
