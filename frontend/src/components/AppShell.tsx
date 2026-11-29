import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  CheckSquare,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCircle,
  Users,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { financeApi, notificationsApi } from '../api/client';
import { Avatar } from './Avatar';
import { ThemeToggle } from './ThemeToggle';
import {
  NotificationItem,
  PERMISSIONS,
  PendingPayrollPopupItem,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  isUncompleted?: boolean;
  requiredAnyPermissions?: string[];
  alwaysVisible?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Overview',
    to: '/overview',
    icon: LayoutDashboard,
    isUncompleted: true,
  },
  {
    label: 'People',
    to: '/people',
    icon: Users,
    requiredAnyPermissions: [PERMISSIONS.PEOPLE_VIEW],
  },
  {
    label: 'Teams',
    to: '/teams',
    icon: UsersRound,
    requiredAnyPermissions: [PERMISSIONS.TEAMS_VIEW],
  },
  {
    label: 'Projects',
    to: '/projects',
    icon: Briefcase,
    requiredAnyPermissions: [PERMISSIONS.PROJECTS_VIEW],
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
    label: 'Task Management',
    to: '/tasks',
    icon: CheckSquare,
    requiredAnyPermissions: [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_CREATE,
      PERMISSIONS.TASKS_ASSIGN_GENERAL,
      PERMISSIONS.TASKS_REVIEW_GENERAL,
      PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
      PERMISSIONS.TASKS_DELEGATE,
      PERMISSIONS.TASKS_VIEW_ALL,
    ],
  },
  {
    label: 'Performance',
    to: '/performance',
    icon: TrendingUp,
    requiredAnyPermissions: [
      PERMISSIONS.PERFORMANCE_VIEW_OWN,
      PERMISSIONS.PERFORMANCE_VIEW_TEAM,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
      PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
      PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
      PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION,
      PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS,
    ],
  },
  {
    label: 'Finance',
    to: '/finance',
    icon: Wallet,
    requiredAnyPermissions: [
      PERMISSIONS.FINANCE_VIEW_WALLET,
      PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
      PERMISSIONS.FINANCE_MANAGE_PAYROLL,
      PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
      PERMISSIONS.FINANCE_MANAGE_BUDGETS,
      PERMISSIONS.FINANCE_APPROVE_CAPITAL,
      PERMISSIONS.FINANCE_MANAGE_SETTINGS,
      PERMISSIONS.FINANCE_VIEW_REPORTS,
    ],
  },
  {
    label: 'Reports',
    to: '/reports',
    icon: BarChart3,
    isUncompleted: true,
  },
  {
    label: 'Audit Logs',
    to: '/audit-logs',
    icon: ClipboardList,
    requiredAnyPermissions: [PERMISSIONS.AUDIT_LOGS_VIEW],
  },
  {
    label: 'Profile & Settings',
    to: '/settings',
    icon: Settings,
    alwaysVisible: true,
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/overview': 'Overview',
  '/people': 'People',
  '/roles-permissions': 'Roles & Permissions',
  '/audit-logs': 'Audit Logs',
  '/teams': 'Teams',
  '/projects': 'Projects',
  '/tasks': 'Task Management',
  '/performance': 'Performance & HR',
  '/finance': 'Finance',
  '/reports': 'Reports',
  '/settings': 'Profile & Settings',
};

function formatDesignation(roleName: string): string {
  if (roleName.toUpperCase() === 'CEO') return 'Chief Executive Officer';
  if (roleName.toUpperCase() === 'CTO') return 'Chief Technology Officer';
  if (roleName.toUpperCase() === 'CFO') return 'Chief Financial Officer';
  if (roleName.toUpperCase() === 'CHRO') return 'Chief Human Resources Officer';
  if (roleName.toUpperCase() === 'CPO') return 'Chief Product Officer';
  return roleName;
}

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [sidebarMinimized, setSidebarMinimized] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [payrollPopups, setPayrollPopups] = useState<PendingPayrollPopupItem[]>(
    [],
  );
  const [payrollPopupOpen, setPayrollPopupOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const pageTitle = location.pathname.startsWith('/teams/')
    ? 'Team Details'
    : location.pathname.startsWith('/projects/')
      ? 'Project Details'
      : location.pathname.startsWith('/tasks/')
        ? 'Task Details'
        : location.pathname.startsWith('/performance/details')
          ? 'Performance Details & Ledgers'
          : ROUTE_TITLES[location.pathname] || 'Pointfex ERP';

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
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const loadNotifications = () => {
      notificationsApi
        .list(25)
        .then((res) => {
          if (!active) return;
          setNotifications(res.items);
          setUnreadCount(res.unreadCount);
        })
        .catch(() => {});
    };
    loadNotifications();
    const timer = setInterval(loadNotifications, 30000);

    if (hasPermission(user, PERMISSIONS.FINANCE_MANAGE_PAYROLL)) {
      financeApi
        .getPendingPayrollPopups()
        .then((items) => {
          if (!active || items.length === 0) return;
          const periodKey = items[0].periodId;
          const dismissKey = `pointfex_payroll_popup_dismissed_${user.id}_${periodKey}`;
          setPayrollPopups(items);
          if (!sessionStorage.getItem(dismissKey)) {
            setPayrollPopupOpen(true);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user]);

  const handleLogout = async () => {
    setDropdownOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  // Show active panels only when user has view permission; show uncompleted panels (faded) only for protected CEO
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.alwaysVisible) return true;
    if (item.isUncompleted) return Boolean(user?.isProtected);
    if (!item.requiredAnyPermissions) return true;
    return hasAnyPermission(user, item.requiredAnyPermissions);
  });

  const renderSidebar = (isMobileDrawer = false) => {
    const mini = !isMobileDrawer && sidebarMinimized;

    return (
      <div className="flex h-full flex-col border-r border-white/5 bg-[#111317] text-gray-300 dark:border-[#1E232E] dark:bg-[#0D0F14]">
        {/* Brand header */}
        <div
          className={`flex items-center ${
            mini ? 'justify-center px-2' : 'justify-between px-4'
          } py-5`}
        >
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-[#111317] shadow-sm shadow-amber-500/20">
              <span className="text-base font-bold tracking-tight">P</span>
            </div>
            {!mini && (
              <div className="min-w-0">
                <span className="block truncate text-base font-bold tracking-tight text-white">
                  Pointfex
                </span>
              </div>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-gray-400 hover:bg-white/10 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            !mini && (
              <button
                type="button"
                onClick={() => setSidebarMinimized(true)}
                title="Minimize navigation"
                aria-label="Minimize navigation"
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-white/10 hover:text-white"
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {mini && (
          <div className="mb-2 flex justify-center">
            <button
              type="button"
              onClick={() => setSidebarMinimized(false)}
              title="Expand navigation"
              aria-label="Expand navigation"
              className="rounded-lg p-1.5 text-gray-400 transition hover:bg-white/10 hover:text-white"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={mini ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center ${
                    mini ? 'justify-center px-2' : 'justify-between px-3'
                  } rounded-xl py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-amber-400/15 text-amber-400 shadow-sm ring-1 ring-amber-400/25'
                      : item.isUncompleted
                        ? 'text-gray-500 opacity-45 hover:bg-white/5 hover:opacity-75'
                        : 'text-gray-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 overflow-hidden">
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                          isActive
                            ? 'text-amber-400'
                            : item.isUncompleted
                              ? 'text-gray-500'
                              : 'text-gray-400 group-hover:text-gray-200'
                        }`}
                      />
                      {!mini && <span className="truncate">{item.label}</span>}
                    </span>
                    {!mini && item.isUncompleted && (
                      <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-gray-500">
                        Soon
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F4F5F7] dark:bg-[#0B0D11]">
      {/* Fixed/Sticky Desktop Sidebar */}
      {!sidebarHidden && (
        <aside
          className={`hidden shrink-0 transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen ${
            sidebarMinimized ? 'w-[72px]' : 'w-60'
          }`}
        >
          {renderSidebar(false)}
        </aside>
      )}

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 h-full w-64 max-w-[80vw]">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 border-b border-gray-200/80 bg-white/95 px-4 py-3 backdrop-blur dark:border-[#1E232E] dark:bg-[#13161C]/95 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {/* Mobile menu button */}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-gray-200 p-2 text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300 dark:hover:bg-white/5 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>

              {/* Desktop hide/show sidebar button */}
              <button
                type="button"
                onClick={() => setSidebarHidden((prev) => !prev)}
                title={sidebarHidden ? 'Show navigation' : 'Hide navigation'}
                aria-label={sidebarHidden ? 'Show navigation' : 'Hide navigation'}
                className="hidden rounded-xl border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300 dark:hover:bg-white/5 lg:inline-flex"
              >
                {sidebarHidden ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              <h1 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100 sm:text-xl">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <ThemeToggle />

              {/* Notifications Bell */}
              {user && (
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    aria-label="Notifications"
                    className="relative rounded-full border border-gray-200/90 bg-white p-2 text-gray-600 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-300 dark:hover:bg-[#222733]"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-[#111317]">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-[#242934] dark:bg-[#13161C]">
                      <div className="flex items-center justify-between border-b border-gray-100 px-3.5 py-2.5 dark:border-[#242934]">
                        <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                          Notifications ({unreadCount} unread)
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              notificationsApi
                                .markAllRead()
                                .then(() => {
                                  setUnreadCount(0);
                                  setNotifications((prev) =>
                                    prev.map((n) => ({ ...n, isRead: true })),
                                  );
                                })
                                .catch(() => {});
                            }}
                            className="text-[11px] font-semibold text-amber-600 hover:underline dark:text-amber-400"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>

                      <div className="max-h-80 divide-y divide-gray-100 overflow-y-auto dark:divide-[#242934]">
                        {notifications.length === 0 ? (
                          <div className="px-4 py-8 text-center text-xs text-gray-500">
                            No notifications yet.
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                if (!n.isRead) {
                                  notificationsApi
                                    .markRead(n.id)
                                    .then(() => {
                                      setUnreadCount((c) => Math.max(0, c - 1));
                                      setNotifications((prev) =>
                                        prev.map((item) =>
                                          item.id === n.id
                                            ? { ...item, isRead: true }
                                            : item,
                                        ),
                                      );
                                    })
                                    .catch(() => {});
                                }
                                if (n.link) {
                                  navigate(n.link);
                                }
                              }}
                              className={`block w-full px-3.5 py-2.5 text-left transition hover:bg-gray-50 dark:hover:bg-white/5 ${
                                !n.isRead
                                  ? 'bg-amber-50/40 dark:bg-amber-500/5'
                                  : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                                  {n.title}
                                </p>
                                {!n.isRead && (
                                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-gray-600 dark:text-gray-300">
                                {n.message}
                              </p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* User Profile & Account Dropdown */}
              {user && (
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    className="flex items-center gap-2.5 rounded-full border border-gray-200/90 bg-white py-1 pl-1.5 pr-3 text-left transition hover:border-gray-300 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:hover:border-[#323846] dark:hover:bg-[#222733]"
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
                    <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xl dark:border-[#242934] dark:bg-[#13161C]">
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

                      <Link
                        to="/settings"
                        onClick={() => setDropdownOpen(false)}
                        className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-[#1A1E26]"
                      >
                        <UserCircle className="h-4 w-4" />
                        <span>Profile &amp; Settings</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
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
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      {/* PM Weekly Payroll Approval Popup */}
      {payrollPopupOpen && payrollPopups.length > 0 && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-[#242934] dark:bg-[#13161C]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  Weekly Payroll Ready
                </span>
                <h2 className="mt-2 text-base font-bold text-gray-900 dark:text-gray-100">
                  Team Payroll Action Required
                </h2>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Review individual salary breakdowns and approve payroll for your team(s).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sessionStorage.setItem(
                    `pointfex_payroll_popup_dismissed_${user.id}_${payrollPopups[0].periodId}`,
                    '1',
                  );
                  setPayrollPopupOpen(false);
                }}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {payrollPopups.map((item) => (
                <div
                  key={item.teamId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
                >
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-gray-100">
                      {item.teamName}
                      {item.projectName ? ` — ${item.projectName}` : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500">
                      {item.periodLabel} · {item.employeeCount} employee(s) · Est.{' '}
                      <strong className="text-amber-600 dark:text-amber-400">
                        ৳{item.estimatedTotalPayout.toLocaleString()}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sessionStorage.setItem(
                        `pointfex_payroll_popup_dismissed_${user.id}_${item.periodId}`,
                        '1',
                      );
                      setPayrollPopupOpen(false);
                      navigate(`/finance?tab=salary&teamId=${item.teamId}`);
                    }}
                    className="rounded-lg bg-[#111317] px-3 py-1.5 text-xs font-semibold text-white hover:bg-black dark:bg-amber-500 dark:text-[#111317]"
                  >
                    Review Payroll
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  sessionStorage.setItem(
                    `pointfex_payroll_popup_dismissed_${user.id}_${payrollPopups[0].periodId}`,
                    '1',
                  );
                  setPayrollPopupOpen(false);
                }}
                className="rounded-xl border border-gray-200 px-3.5 py-1.5 text-xs font-semibold text-gray-600 dark:border-[#242934] dark:text-gray-300"
              >
                Remind Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
