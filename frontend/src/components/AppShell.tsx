import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './Avatar';
import { ThemeToggle } from './ThemeToggle';
import { PERMISSIONS } from '../types';
import { hasAnyPermission } from '../utils/permissions';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  requiredAnyPermissions?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', to: '/overview', icon: LayoutDashboard, badge: 'Soon' },
  {
    label: 'People',
    to: '/people',
    icon: Users,
    requiredAnyPermissions: [PERMISSIONS.PEOPLE_VIEW],
  },
  {
    label: 'Roles & Permissions',
    to: '/roles-permissions',
    icon: KeyRound,
    requiredAnyPermissions: [
      PERMISSIONS.ROLES_VIEW,
      PERMISSIONS.PERMISSIONS_VIEW,
    ],
  },
  {
    label: 'Audit Logs',
    to: '/audit-logs',
    icon: ClipboardList,
    requiredAnyPermissions: [PERMISSIONS.AUDIT_LOGS_VIEW],
  },
  { label: 'Teams', to: '/teams', icon: UsersRound, badge: 'Soon' },
  { label: 'Projects', to: '/projects', icon: Briefcase, badge: 'Soon' },
  { label: 'Tasks', to: '/tasks', icon: CheckSquare, badge: 'Soon' },
  { label: 'Finance', to: '/finance', icon: Wallet, badge: 'Soon' },
  { label: 'Reports', to: '/reports', icon: BarChart3, badge: 'Soon' },
  { label: 'Settings', to: '/settings', icon: Settings, badge: 'Soon' },
];

const ROUTE_TITLES: Record<string, string> = {
  '/overview': 'Overview',
  '/people': 'People',
  '/roles-permissions': 'Roles & Permissions',
  '/audit-logs': 'Audit Logs',
  '/teams': 'Teams',
  '/projects': 'Projects',
  '/tasks': 'Tasks',
  '/finance': 'Finance',
  '/reports': 'Reports',
  '/settings': 'Settings',
};

function formatDesignation(roleName: string): string {
  if (roleName.toUpperCase() === 'CEO') return 'Chief Executive Officer';
  if (roleName.toUpperCase() === 'CTO') return 'Chief Technology Officer';
  if (roleName.toUpperCase() === 'CFO') return 'Chief Financial Officer';
  if (roleName.toUpperCase() === 'CHRO') return 'Chief Human Resources Officer';
  return roleName;
}

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'Pointfex ERP';

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setDropdownOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!item.requiredAnyPermissions) return true;
    return hasAnyPermission(user, item.requiredAnyPermissions);
  });

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-white/5 bg-[#111317] text-gray-300 dark:border-[#1E232E] dark:bg-[#0D0F14]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-[#111317] shadow-sm shadow-amber-500/20">
            <span className="text-base font-bold tracking-tight">P</span>
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-white">
              Pointfex
            </span>
            <span className="block text-[11px] font-medium text-gray-400">
              Internal ERP
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-gray-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-2">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-amber-400/15 text-amber-400 shadow-sm ring-1 ring-amber-400/25'
                    : 'text-gray-400 hover:bg-white/5 hover:text-gray-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-[18px] w-[18px] transition-colors ${
                        isActive
                          ? 'text-amber-400'
                          : 'text-gray-400 group-hover:text-gray-200'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-gray-400">
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Phase footer */}
      <div className="p-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
          <p className="text-xs font-semibold text-white">Hybrid RBAC &amp; Audit</p>
          <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
            Role-based and temporary individual access controls active across Pointfex ERP.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F5F7] dark:bg-[#0B0D11]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-gray-200/80 bg-white/95 px-4 py-3.5 backdrop-blur dark:border-[#1E232E] dark:bg-[#13161C]/95 sm:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-gray-200 p-2 text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300 dark:hover:bg-white/5 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-gray-400 dark:text-gray-500">
                  <span>Pointfex ERP</span>
                  <span>/</span>
                  <span className="text-gray-600 dark:text-gray-300">
                    {pageTitle}
                  </span>
                </div>
                <h1 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100 sm:text-xl">
                  {pageTitle}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <ThemeToggle />

              {/* User Profile & Account Dropdown */}
              {user && (
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    className="flex items-center gap-3 rounded-full border border-gray-200/90 bg-white py-1.5 pl-1.5 pr-3 text-left transition hover:border-gray-300 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:hover:border-[#323846] dark:hover:bg-[#222733]"
                  >
                    <Avatar
                      name={user.fullName}
                      src={user.profilePicture}
                      size="sm"
                    />
                    <div className="hidden text-left sm:block">
                      <p className="text-sm font-semibold leading-tight text-gray-900 dark:text-gray-100">
                        {user.fullName}
                      </p>
                      <p className="text-xs leading-tight text-gray-500 dark:text-gray-400">
                        {formatDesignation(user.role.name)}
                      </p>
                    </div>
                    <ChevronDown className="h-4 w-4 text-gray-400" />
                  </button>

                  {dropdownOpen && (
                    <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xl dark:border-[#242934] dark:bg-[#13161C]">
                      <div className="border-b border-gray-100 px-3 py-2.5 dark:border-[#242934]">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                          {user.fullName}
                        </p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          {user.email}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                            {formatDesignation(user.role.name)}
                          </span>
                          {user.isProtected && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              <ShieldCheck className="h-3 w-3" />
                              Protected
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
