import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  QrCode,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useDeviceStore } from '../app/DeviceStoreContext';
import { TrinetraLogo } from './TrinetraLogo';

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { activeSessions } = useDeviceStore();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const firstActive = activeSessions[0];
  const viewerLink = firstActive ? `/viewer/${firstActive.deviceId}` : '/dashboard';

  const navItems = [
    { to: '/dashboard', label: 'Devices', icon: LayoutDashboard },
    { to: '/pair', label: 'Pair Device', icon: QrCode },
    { to: viewerLink, label: 'Screen Viewer', icon: MonitorSmartphone },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-navy-900/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/dashboard" aria-label="TRINETRA Dashboard Home">
              <TrinetraLogo />
            </Link>

            <nav className="hidden md:flex items-center gap-1" aria-label="Primary Navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-azure-600/15 text-azure-300 border border-azure-500/30'
                          : 'text-slate-300 hover:bg-navy-800 hover:text-white border border-transparent'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-4">
            {activeSessions.length > 0 && (
              <span className="inline-flex items-center gap-2 rounded-full bg-azure-500/10 border border-azure-500/30 px-3 py-1 text-xs font-medium text-azure-300">
                <span className="h-2 w-2 rounded-full bg-azure-400" />
                {activeSessions.length} Active Session
              </span>
            )}
            <div className="text-right">
              <div className="text-xs font-medium text-white">{user?.displayName}</div>
              <div className="text-[11px] text-slate-400">{user?.email}</div>
            </div>
            <button
              id="nav-logout-btn"
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-navy-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-navy-700 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>

          <button
            type="button"
            className="md:hidden rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-navy-800"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-navy-900 px-4 py-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-azure-600/15 text-azure-300' : 'text-slate-300 hover:bg-navy-800'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-300 hover:bg-navy-800"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
