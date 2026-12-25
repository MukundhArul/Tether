import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Outlet, Navigate, useNavigate } from 'react-router-dom';
import {
  Search, ChevronDown, Check, Building2, Plus, Sun, Moon, Bell,
  LogOut, Settings as SettingsIcon, Users, CheckSquare, ArrowRight,
  GitBranch, Mail, AlertTriangle, Clock, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LeadsProvider, useLeads } from './context/LeadsContext';
import { TasksProvider, useTasks } from './context/TasksContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { EmailProvider, useEmail } from './context/EmailContext';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import NavigationDock from './components/NavigationDock';
import { getDaysSinceLastActivity } from './lib/activityUtils';

// Eagerly load core routes; lazy-load secondary views for smaller initial bundle
import Dashboard from './components/Dashboard';
import LeadListing from './components/LeadListing';
import Pipeline from './components/Pipeline';
import SignIn from './components/SignIn';
import SignUp from './components/SignUp';
import Onboarding from './components/Onboarding';

const LeadDetails = lazy(() => import('./components/LeadDetails'));
const Tasks = lazy(() => import('./components/Tasks'));
const SettingsPage = lazy(() => import('./components/Settings'));
const EmailTemplates = lazy(() => import('./components/EmailTemplates'));
const EmailHistory = lazy(() => import('./components/EmailHistory'));
const ResetPassword = lazy(() => import('./components/ResetPassword'));

function RouteLoadingFallback() {
  return (
    <div className="flex h-[50vh] w-full items-center justify-center">
      <div className="tether-card px-6 py-4 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
        <span className="w-2 h-2 rounded-full bg-primary-500 animate-ping" />
        Loading workspace...
      </div>
    </div>
  );
}

function PageTransition({ children }) {
  const location = useLocation();
  return (
    <motion.div
      key={location.pathname}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="h-full"
    >
      {children}
    </motion.div>
  );
}

function RequireAuth({ children }) {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#f6f8fb] dark:bg-black">
        <RouteLoadingFallback />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/sign-in" replace />;
  }

  return children;
}

function RequireOrg({ children }) {
  const { currentOrg, authLoading } = useAuth();
  if (authLoading) return null;
  if (!currentOrg) return <Navigate to="/onboarding" replace />;
  return children;
}

function CommandPalette({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { leads } = useLeads();
  const { tasks } = useTasks();
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  const searchResults = useRef(null);
  function handleSearchKeys(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    const results = [...searchResults.current.querySelectorAll('button')];
    if (!results.length || event.nativeEvent.isComposing) return;
    const index = results.indexOf(event.target);
    if (event.key === 'Enter' && event.target === inputRef.current) {
      event.preventDefault();
      results[0].click();
    }
    if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.stopPropagation();
      event.preventDefault();
      const next = index + (event.key === 'ArrowUp' ? -1 : 1);
      (results[next] || (next < -1 ? results.at(-1) : inputRef.current)).focus();
    }
  }

  const q = query.trim().toLowerCase();

  const matchingLeads = useMemo(() => {
    const active = leads.filter((l) => !l.archived);
    if (!q) return active.slice(0, 4);
    return active
      .filter((l) =>
        [l.name, l.companyName, l.email, l.phone, l.serviceType]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [leads, q]);

  const matchingTasks = useMemo(() => {
    if (!q) return [];
    return tasks
      .filter((t) =>
        [t.title, t.description].filter(Boolean).some((v) => v.toLowerCase().includes(q))
      )
      .slice(0, 4);
  }, [tasks, q]);

  const quickNav = [
    { label: 'Dashboard Overview', path: '/', icon: Building2 },
    { label: 'All Leads', path: '/leads', icon: Users },
    { label: 'Sales Pipeline', path: '/pipeline', icon: GitBranch },
    { label: 'Team Tasks', path: '/tasks', icon: CheckSquare },
    { label: 'Email Templates', path: '/email/templates', icon: Mail },
    { label: 'Email History', path: '/email/history', icon: Mail },
    { label: 'Workspace Settings', path: '/settings', icon: SettingsIcon },
  ].filter((item) => !q || item.label.toLowerCase().includes(q));

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.15 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Workspace search"
            onKeyDown={handleSearchKeys}
            className="w-full max-w-xl bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-white/10">
              <Search size={18} className="text-slate-400 flex-shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search workspace"
                placeholder="Search leads, companies, tasks, or jump to a page..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                onClick={onClose} aria-label="Close search"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <X size={16} />
              </button>
            </div>

            <div ref={searchResults} className="search-results max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {matchingLeads.length > 0 && (
                <div>
                  <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Leads
                  </p>
                  <div className="space-y-0.5">
                    {matchingLeads.map((lead) => (
                      <button
                        key={lead.id}
                        onClick={() => go(`/leads/${lead.id}`)}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-white/5 text-left transition-colors group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 flex items-center justify-center text-xs font-bold flex-shrink-0">
                            {lead.name?.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {lead.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {lead.companyName || lead.email || lead.phone}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex-shrink-0">
                          {lead.status}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingTasks.length > 0 && (
                <div>
                  <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Tasks
                  </p>
                  <div className="space-y-0.5">
                    {matchingTasks.map((task) => (
                      <button
                        key={task.id}
                        onClick={() => go('/tasks?task=' + task.id)}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-white/5 text-left transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CheckSquare size={16} className="text-primary-500 flex-shrink-0" />
                          <span className="text-sm text-slate-900 dark:text-slate-100 truncate">
                            {task.title}
                          </span>
                        </div>
                        <span className="text-[11px] capitalize text-slate-500 dark:text-slate-400">
                          {task.status.replace('_', ' ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {quickNav.length > 0 && (
                <div>
                  <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Quick Navigation
                  </p>
                  <div className="space-y-0.5">
                    {quickNav.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.path}
                          onClick={() => go(item.path)}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-white/5 text-left transition-colors group"
                        >
                          <div className="flex items-center gap-3">
                            <Icon size={16} className="text-slate-400 group-hover:text-primary-500 transition-colors" />
                            <span className="text-sm text-slate-700 dark:text-slate-200">{item.label}</span>
                          </div>
                          <ArrowRight size={14} className="text-slate-300 dark:text-slate-600 group-hover:text-primary-500 transition-colors" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchingLeads.length === 0 && matchingTasks.length === 0 && quickNav.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-400">
                  No results found for &ldquo;{query}&rdquo;
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function MinimalHeader() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, currentOrg, orgRole, myOrgs, switchOrg, signOut } = useAuth();
  const { themeMode, toggleThemeMode } = useTheme();
  const { leads } = useLeads();
  const { tasks } = useTasks();
  const {
    notifications = [],
    unreadCount = 0,
    markAsRead,
    markAllAsRead,
  } = useNotifications() || {};

  const routeLabel = useMemo(() => {
    const p = location.pathname;
    if (p === '/') return 'Overview';
    if (p === '/leads') return 'Leads';
    if (p.startsWith('/leads/')) return 'Lead Record';
    if (p === '/pipeline') return 'Pipeline';
    if (p === '/tasks') return 'Tasks';
    if (p === '/email/templates') return 'Email Templates';
    if (p === '/email/history') return 'Email Activity';
    if (p === '/settings') return 'Settings';
    return 'Workspace';
  }, [location.pathname]);

  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  const headerRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setOrgMenuOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const alerts = useMemo(() => {
    const items = [];
    leads
      .filter((l) => !l.archived && !['Bought', 'Lost'].includes(l.status))
      .forEach((lead) => {
        const days = getDaysSinceLastActivity(lead.timeline);
        if (days > 14) {
          items.push({
            id: `lead-${lead.id}`,
            type: 'lead',
            title: `Follow up with ${lead.name}`,
            subtitle: `${days} days since last activity`,
            path: `/leads/${lead.id}`,
          });
        }
      });

    tasks
      .filter((t) => t.status !== 'completed' && (t.priority === 'high' || (t.dueDate && new Date(t.dueDate) < new Date())))
      .forEach((task) => {
        items.push({
          id: `task-${task.id}`,
          type: 'task',
          title: task.title,
          subtitle: task.dueDate ? `Due ${new Date(task.dueDate).toLocaleDateString()}` : 'High priority task',
          path: '/tasks',
        });
      });

    return items.slice(0, 6);
  }, [leads, tasks]);

  const userInitial = (user?.user_metadata?.username || user?.email || 'U').charAt(0).toUpperCase();
  const displayName = user?.user_metadata?.username || user?.email?.split('@')[0] || 'User';

  return (
    <>
      <header
        ref={headerRef}
        className="app-bar sticky top-0 z-40 bg-[#f6f8fb]/90 dark:bg-black/90 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/[0.08]"
      >
        <div className="mx-auto px-4 sm:px-6 lg:px-6">
          <div className="flex items-center justify-between h-16 gap-2">
            {/* Brand + Org Switcher + Route Breadcrumb */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={() => navigate('/')}
                className="lg:hidden flex items-center gap-2 group focus:outline-none"
              >
                <div className="w-8 h-8">
                  <img src="/logo.svg" alt="Tether" className="w-full h-full object-contain" />
                </div>
                <span className="font-bold text-slate-900 dark:text-white tracking-tight text-sm hidden sm:inline">
                  Tether
                </span>
              </button>

              {currentOrg && (
                <>

                  <div className="relative">
                    <button
                      onClick={() => {
                        setOrgMenuOpen((prev) => !prev);
                        setNotifOpen(false);
                        setUserMenuOpen(false);
                      }}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/[0.07] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors max-w-[calc(100vw-226px)] sm:max-w-[170px]"
                    >
                      <Building2 size={14} className="hidden sm:block text-primary-500 flex-shrink-0" />
                      <span className="truncate">{currentOrg.name}</span>
                      <ChevronDown size={12} className="text-slate-400 flex-shrink-0" />
                    </button>

                    <AnimatePresence>
                      {orgMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.97 }}
                          transition={{ duration: 0.14 }}
                          className="absolute left-0 mt-2 w-64 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl p-1.5 z-50"
                        >
                          <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Workspaces
                          </div>
                          <div className="space-y-0.5 max-h-56 overflow-y-auto">
                            {myOrgs.map((m) => {
                              const active = m.org_id === currentOrg.id;
                              return (
                                <button
                                  key={m.org_id}
                                  onClick={() => {
                                    switchOrg(m.org_id);
                                    setOrgMenuOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors ${
                                    active
                                      ? 'bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 font-semibold'
                                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                                  }`}
                                >
                                  <div className="flex flex-col items-start min-w-0">
                                    <span className="truncate">{m.organizations?.name}</span>
                                    <span className="text-[10px] text-slate-400 capitalize">{m.role}</span>
                                  </div>
                                  {active && <Check size={14} className="text-primary-500 flex-shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-1 pt-1 border-t border-slate-100 dark:border-white/10">
                            <button
                              onClick={() => {
                                setOrgMenuOpen(false);
                                navigate('/onboarding');
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-500/10 transition-colors"
                            >
                              <Plus size={14} />
                              Create or Join Workspace
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <span className="text-slate-300 dark:text-white/20 text-xs hidden md:inline">/</span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white hidden md:inline truncate">
                    {routeLabel}
                  </span>
                </>
              )}
            </div>

            {/* Right Controls: Search, Theme, Alerts, Profile */}
            <div className="header-tools flex items-center gap-2">
              <button
                aria-label="Search leads and tasks"
                onClick={() => setCmdOpen(true)}
                className="global-search flex items-center gap-2 h-8 px-3 rounded-lg bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs text-slate-400 transition-all sm:w-52"
              >
                <Search size={13} className="flex-shrink-0" />
                <span className="hidden sm:inline truncate">Search workspace</span><kbd className="hidden sm:inline ml-auto">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
              </button>

              {/* Theme Toggle */}
              <button
                onClick={toggleThemeMode}
                title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 transition-all shadow-sm"
              >
                {themeMode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>

              {/* Notifications Popover */}
              <div className="relative">
                <button
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    setOrgMenuOpen(false);
                    setUserMenuOpen(false);
                  }}
                  className="relative w-9 h-9 rounded-xl flex items-center justify-center bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 transition-all shadow-sm"
                  title="Follow-ups & Alerts"
                >
                  <Bell size={16} />
                  {(unreadCount > 0 || alerts.length > 0) && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-black" />
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl overflow-hidden z-50"
                    >
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          Notifications &amp; Alerts
                        </span>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && markAllAsRead && (
                            <button
                              type="button"
                              onClick={markAllAsRead}
                              className="text-[11px] font-medium text-primary-600 dark:text-primary-400 hover:underline"
                            >
                              Mark all read
                            </button>
                          )}
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                            {unreadCount + alerts.length}
                          </span>
                        </div>
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
                        {notifications.slice(0, 8).map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              markAsRead?.(n.id);
                              setNotifOpen(false);
                              navigate(n.linkPath || '/');
                            }}
                            className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition-colors ${
                              !n.readAt ? 'bg-primary-50/35 dark:bg-primary-500/[0.06]' : ''
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ${
                                !n.readAt ? 'bg-primary-500' : 'bg-slate-300 dark:bg-white/15'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                {n.title}
                              </p>
                              {n.body && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {n.body}
                                </p>
                              )}
                            </div>
                          </button>
                        ))}
                        {notifications.length === 0 && alerts.length === 0 ? (
                          <div className="py-8 px-4 text-center text-xs text-slate-400">
                            You&apos;re all caught up! No new notifications or urgent tasks.
                          </div>
                        ) : (
                          alerts.map((item) => (
                            <button
                              key={item.id}
                              onClick={() => {
                                setNotifOpen(false);
                                navigate(item.path);
                              }}
                              className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                            >
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${
                                  item.type === 'lead'
                                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {item.type === 'lead' ? <AlertTriangle size={14} /> : <Clock size={14} />}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {item.subtitle}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* User Menu */}
              {user && (
                <div className="relative">
                  <button
                    onClick={() => {
                      setUserMenuOpen((prev) => !prev);
                      setOrgMenuOpen(false);
                      setNotifOpen(false);
                    }}
                    className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 transition-all shadow-sm"
                  >
                    <div className="w-7 h-7 rounded-lg bg-primary-600 text-white flex items-center justify-center text-xs font-bold">
                      {userInitial}
                    </div>
                    <span className="hidden md:inline text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[100px] truncate">
                      {displayName}
                    </span>
                  </button>

                  <AnimatePresence>
                    {userMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className="absolute right-0 mt-2 w-60 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl p-1.5 z-50"
                      >
                        <div className="px-3 py-2.5 border-b border-slate-100 dark:border-white/10 mb-1">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{displayName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                          {orgRole && (
                            <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-medium capitalize rounded-full bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300">
                              {orgRole}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            navigate('/settings');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                        >
                          <SettingsIcon size={14} className="text-slate-400" />
                          Settings &amp; Team
                        </button>
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            navigate('/onboarding');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                        >
                          <Building2 size={14} className="text-slate-400" />
                          Switch Organization
                        </button>
                        <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            signOut();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        >
                          <LogOut size={14} />
                          Sign Out
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} />
    </>
  );
}

function SyncErrorBanner() {
  const sources = [useLeads(),useTasks(),useNotifications(),useEmail()];
  const {syncError,clearSyncError} = sources.find(item => item.syncError) || {};
  if (!syncError) return null;

  return (
    <div role="alert" className="fixed z-[999] bottom-20 left-1/2 -translate-x-1/2 w-[min(92vw,36rem)] shadow-xl rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle size={15} className="flex-shrink-0" />
        <span>{syncError}</span>
      </div>
      <button
        onClick={clearSyncError}
        className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 flex-shrink-0"
        aria-label="Dismiss sync error"
      >
        <X size={14} />
      </button>
    </div>
  );
}

function AppLayout() {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('tether-rail') === 'compact'; } catch { return false; }
  });
  function toggleRail() {
    setCollapsed(!collapsed);
    try { localStorage.setItem('tether-rail', collapsed ? 'full' : 'compact'); } catch { /* optional preference */ }
  }
  const {user,currentOrg} = useAuth();
  return (
    <EmailProvider key={user.id + currentOrg.id}>
    <NotificationProvider>
      <LeadsProvider>
        <TasksProvider>
          <div data-compact={collapsed} className="workspace relative min-h-screen bg-[#f6f8fb] dark:bg-black text-slate-900 dark:text-slate-100 transition-colors duration-300 font-sans flex flex-col">
            <MinimalHeader />
            <SyncErrorBanner />

            <main className="relative z-10 flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:pb-10">
              <div className="max-w-[1500px] mx-auto">

              <PageTransition>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <Outlet />
                </Suspense>
              </PageTransition>
              </div>
            </main>

            <NavigationDock collapsed={collapsed} onToggle={toggleRail} />
          </div>
        </TasksProvider>
      </LeadsProvider>
    </NotificationProvider>
    </EmailProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
          <ErrorBoundary>
            <Router>
              <Routes>
                {/* Auth Routes */}
                <Route path="/sign-in/*" element={<SignIn />} />
                <Route path="/sign-up/*" element={<SignUp />} />
                <Route
                  path="/reset-password"
                  element={
                    <Suspense fallback={<RouteLoadingFallback />}>
                      <ResetPassword />
                    </Suspense>
                  }
                />

                {/* App Routes (with layout) */}
                <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />
                <Route element={<RequireAuth><RequireOrg><AppLayout /></RequireOrg></RequireAuth>}>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/leads" element={<LeadListing />} />
                  <Route path="/leads/:id" element={<LeadDetails />} />
                  <Route path="/pipeline" element={<Pipeline />} />
                  <Route path="/tasks" element={<Tasks />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/email/templates" element={<EmailTemplates />} />
                  <Route path="/email/history" element={<EmailHistory />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Router>
          </ErrorBoundary>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
