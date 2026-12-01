import React, { useState } from 'react';
import { Outlet, useLocation, Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Sidebar, NAV_STRUCTURE } from './Sidebar';
import { Topbar } from './Topbar';
import { CommandPaletteModal } from '../common/CommandPaletteModal';
import { FloatingAIAssistant } from '../common/FloatingAIAssistant';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { useAuth } from '../../context/AuthContext';
import { isRouteAllowedByDataRights, getDefaultLandingRoute } from '../../utils/dataRights';

export function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const { user } = useAuth();
  const routeAllowed = isRouteAllowedByDataRights(user, location.pathname, location.search, NAV_STRUCTURE);
  const fallbackHomePath = getDefaultLandingRoute(user, NAV_STRUCTURE);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-black relative">
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-white">
        <Topbar />
        <main className="flex-1 overflow-y-auto p-6 space-y-6 bg-white text-black">
          <ErrorBoundary>
            {routeAllowed ? (
              <Outlet />
            ) : (
              <div className="max-w-lg mx-auto mt-16 bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto mb-3" />
                <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
                <p className="text-sm text-slate-500 mt-1 mb-5">
                  Your account Data Rights do not include access to this module or view.
                </p>
                <Link
                  to={fallbackHomePath}
                  className="inline-flex items-center px-4 py-2 rounded-lg bg-[#6C2BD9] text-white text-xs font-semibold hover:bg-[#5B21B6] transition"
                >
                  {fallbackHomePath === '/' ? 'Return to Dashboard' : 'Go to Permitted View'}
                </Link>
              </div>
            )}
          </ErrorBoundary>
        </main>
      </div>
      <CommandPaletteModal />
      <FloatingAIAssistant />
    </div>
  );
}

