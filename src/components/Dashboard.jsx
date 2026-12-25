import { workspaceDisplay } from '../lib/workspaceDisplay';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, AreaChart, Area, CartesianGrid
} from 'recharts';
import {
  Users, TrendingUp, Wallet, GitBranch, Plus, Download, ArrowUpRight, AlertTriangle, Clock,
  Activity, CheckCircle2, ArrowRight, Target, XCircle
} from 'lucide-react';
import { useLeads } from '../context/LeadsContext';
import { useTasks } from '../context/TasksContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { CalendarDays } from 'lucide-react';
import AddLeadModal from './AddLeadModal';
import { sanitizeCsvCell } from '../lib/securityUtils';
import { getDaysSinceLastActivity } from '../lib/activityUtils';
import { getClosedTime, STAGE_PROBABILITIES, computeWeightedForecast, computeLostReasonBreakdown } from '../lib/forecastUtils';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white dark:bg-[#0d0d0d] rounded-lg shadow-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs">
        <p className="font-semibold text-slate-900 dark:text-white mb-1">{label}</p>
        {payload.map((entry, i) => (
          <p key={i} className="text-slate-600 dark:text-slate-300 flex items-center gap-2 tabular-nums">
            <span className="w-2 h-2 rounded-full" style={{ background: entry.color }} />
            <span>{entry.name}:</span>
            <span className="font-semibold text-slate-900 dark:text-white">{entry.value}</span>
          </p>
        ))}
      </div>
    );
  }
  return null;
};

const sourceColors = {
  Facebook: '#3b82f6',
  'Google Ads': '#ef4444',
  Website: '#10b981',
  Twitter: '#0ea5e9',
  'Walk-in': '#f59e0b',
  Referral: '#8b5cf6',
  LinkedIn: '#6366f1',
};

function getLeadTimestamp(lead) {
  if (lead.createdAt) {
    const createdAt = new Date(lead.createdAt).getTime();
    if (!Number.isNaN(createdAt)) return createdAt;
  }
  const dateAdded = new Date(lead.dateAdded).getTime();
  return Number.isNaN(dateAdded) ? 0 : dateAdded;
}

function Dashboard() {
  const navigate = useNavigate();
  const { user,currentOrg } = useAuth();
  const { leadPrefs, setLeadPrefs, saveRemotePreferences } = useTheme() || {};
  const [showAddLead, setShowAddLead] = useState(false);
  const [timeframe, setTimeframe] = useState('7D');
  const [chartView, setChartView] = useState('intake');
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState('');
  const { leads, addLead } = useLeads();
  const { tasks } = useTasks();

  const activeLeads = useMemo(() => leads.filter((lead) => !lead.archived), [leads]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setShowAddLead(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleExport = () => {
    const headers = ['Name', 'Email', 'Phone', 'Source', 'Status', 'Service Type', 'Company', 'Revenue', 'Assigned To', 'Date Added'];
    const rows = activeLeads.map((l) => [
      l.name, l.email, l.phone, l.source, l.status, l.serviceType, l.companyName, l.revenue || 0, l.assignedTo, l.dateAdded,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tether_leads_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddLead = async (leadData) => {
    const createdLead = await addLead(leadData);
    if (!createdLead) return null;
    setShowAddLead(false);
    navigate('/leads');
  };

  const {money,symbol,stageName} = workspaceDisplay(currentOrg);

  // Core KPI metrics
  const totalLeads = activeLeads.length;
  const statusCounts = activeLeads.reduce((counts, lead) => {
    counts[lead.status] = (counts[lead.status] || 0) + 1;
    return counts;
  }, {});
  const boughtLeads = statusCounts.Bought || 0;
  const lostLeads = statusCounts.Lost || 0;
  const activePipelineLeads = Math.max(0, totalLeads - boughtLeads - lostLeads);
  const conversionRate = totalLeads > 0 ? ((boughtLeads / totalLeads) * 100).toFixed(1) : '0.0';

  const closedLeads = activeLeads.filter((lead) => lead.status === 'Bought');
  const totalRevenue = closedLeads.reduce((sum, lead) => sum + (Number(lead.revenue) || 0), 0);
  const pipelineValue = activeLeads
    .filter((lead) => !['Bought', 'Lost'].includes(lead.status))
    .reduce((sum, lead) => sum + (Number(lead.revenue) || 0), 0);
  const avgDealValue = closedLeads.length > 0 ? Math.round(totalRevenue / closedLeads.length) : 0;

  const forecast = useMemo(() => computeWeightedForecast(activeLeads), [activeLeads]);
  const lostBreakdown = useMemo(() => computeLostReasonBreakdown(activeLeads), [activeLeads]);
  const monthlyTarget = Math.max(0, Number(leadPrefs?.monthlyTarget ?? 100000));
  const expectedMonthTotal = forecast.wonThisMonthRevenue + forecast.weightedOpenRevenue;
  const wonPct = monthlyTarget > 0 ? Math.min(100, Math.round((forecast.wonThisMonthRevenue / monthlyTarget) * 100)) : 0;
  const weightedPct = monthlyTarget > 0 ? Math.min(100 - wonPct, Math.round((forecast.weightedOpenRevenue / monthlyTarget) * 100)) : 0;
  const totalTargetPct = monthlyTarget > 0 ? Math.round((expectedMonthTotal / monthlyTarget) * 100) : 0;

  const handleSaveTarget = (e) => {
    e.preventDefault();
    const parsed = Math.max(0, Number(targetInput) || 0);
    if (setLeadPrefs && saveRemotePreferences) {
      const next = { ...(leadPrefs || {}), monthlyTarget: parsed };
      setLeadPrefs(next);
      saveRemotePreferences({ leadPrefs: next });
    }
    setEditingTarget(false);
  };

  const todayStartMs = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, []);
  const newTodayCount = activeLeads.filter((l) => getLeadTimestamp(l) >= todayStartMs).length;

  // Time-bucketed chart series
  const chartData = useMemo(() => {
    const now = new Date();

    if (timeframe === '7D') {
      const buckets = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        d.setHours(0, 0, 0, 0);
        const start = d.getTime();
        const end = new Date(d.getFullYear(),d.getMonth(),d.getDate()+1).getTime()-1;
        const label = d.toLocaleDateString(undefined, { weekday: 'short' });
        const intake = leads.filter(l => !l.archived && getLeadTimestamp(l) >= start && getLeadTimestamp(l) <= end);
        const slice = leads.filter((l) => {
          const t = getClosedTime(l);
          return !l.archived && t >= start && t <= end;
        });
        buckets.push({
          label,
          leads: intake.length,
          won: slice.filter((l) => l.status === 'Bought').length,
          lost: slice.filter((l) => l.status === 'Lost').length,
          revenue: Math.round(slice.filter((l) => l.status === 'Bought').reduce((s, l) => s + (Number(l.revenue) || 0), 0) / 1000),
        });
      }
      return buckets;
    }

    if (timeframe === '30D') {
      const buckets = [];
      for (let i = 4; i >= 0; i--) {
        const end = new Date(now);
        end.setDate(now.getDate() - i * 6);
        end.setHours(23, 59, 59, 999);
        const start = new Date(end);
        start.setDate(end.getDate() - 5);
        start.setHours(0, 0, 0, 0);
        const label = `${start.getDate()} ${start.toLocaleString(undefined, { month: 'short' })}`;
        const intake = leads.filter(l => !l.archived && getLeadTimestamp(l) >= start && getLeadTimestamp(l) <= end);
        const slice = leads.filter((l) => {
          const t = getClosedTime(l);
          return !l.archived && t >= start.getTime() && t <= end.getTime();
        });
        buckets.push({
          label,
          leads: intake.length,
          won: slice.filter((l) => l.status === 'Bought').length,
          lost: slice.filter((l) => l.status === 'Lost').length,
          revenue: Math.round(slice.filter((l) => l.status === 'Bought').reduce((s, l) => s + (Number(l.revenue) || 0), 0) / 1000),
        });
      }
      return buckets;
    }

    const buckets = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleString(undefined, { month: 'short' });
      const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
      const intake = leads.filter(l => !l.archived && getLeadTimestamp(l) >= start && getLeadTimestamp(l) <= end);
        const slice = leads.filter((l) => {
          const t = getClosedTime(l);
        return !l.archived && t >= start && t <= end;
      });
      buckets.push({
        label,
        leads: intake.length,
        won: slice.filter((l) => l.status === 'Bought').length,
        lost: slice.filter((l) => l.status === 'Lost').length,
        revenue: Math.round(slice.filter((l) => l.status === 'Bought').reduce((s, l) => s + (Number(l.revenue) || 0), 0) / 1000),
      });
    }
    return buckets;
  }, [leads, timeframe]);

  // Priority queue combining stale leads and urgent/overdue tasks
  const priorityQueue = useMemo(() => {
    const items = [];

    activeLeads
      .filter((l) => !['Bought', 'Lost'].includes(l.status))
      .forEach((lead) => {
        const days = getDaysSinceLastActivity(lead.timeline);
        if (days >= 7) {
          items.push({
            id: `lead-${lead.id}`,
            kind: 'lead',
            title: lead.name,
            meta: `${days}d idle · ${lead.status}`,
            urgent: days > 14,
            path: `/leads/${lead.id}`,
          });
        }
      });

    tasks
      .filter((t) => t.status !== 'completed')
      .forEach((task) => {
        const overdue = task.dueDate && new Date(task.dueDate).getTime() < todayStartMs;
        if (overdue || task.priority === 'high') {
          items.push({
            id: `task-${task.id}`,
            kind: 'task',
            title: task.title,
            meta: overdue ? 'Overdue task' : 'High priority task',
            urgent: Boolean(overdue),
            path: '/tasks?task=' + task.id,
          });
        }
      });

    return items.sort((a, b) => Number(b.urgent) - Number(a.urgent));
  }, [activeLeads, tasks, todayStartMs]);

  const sourceData = Object.entries(
    activeLeads.reduce((counts, lead) => {
      counts[lead.source || 'Other'] = (counts[lead.source || 'Other'] || 0) + 1;
      return counts;
    }, {})
  )
    .map(([name, value], index) => ({
      name,
      value,
      color: sourceColors[name] || ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#0ea5e9'][index % 5],
    }))
    .sort((a, b) => b.value - a.value);

  const recentActivity = activeLeads
    .flatMap((lead) =>
      (Array.isArray(lead.timeline) ? lead.timeline : []).map((event) => ({
        ...event,
        leadId: lead.id,
        leadName: lead.name,
        timestamp: new Date(event.createdAt || lead.createdAt || event.date || lead.dateAdded).getTime() || 0,
      }))
    )
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5);

  const funnelStages = [
    { key: 'New', label: 'New', dot: 'bg-blue-500' },
    { key: 'Contacted', label: 'Contacted', dot: 'bg-violet-500' },
    { key: 'Demo/Help Scheduled', label: 'Demo Scheduled', dot: 'bg-amber-500' },
    { key: 'Negotiating', label: 'Negotiating', dot: 'bg-orange-500' },
    { key: 'Bought', label: 'Won / Bought', dot: 'bg-emerald-500' },
    { key:'Lost',label:'Lost',dot:'bg-slate-400' },
  ];

  const getGreeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  };
  const displayName = user?.user_metadata?.username || user?.email?.split('@')[0] || 'there';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      {/* Clean Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="dashboard-date"><CalendarDays size={14}/>{new Date().toLocaleDateString(undefined, {weekday:'long',month:'long',day:'numeric'})}</div>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-[-0.02em]">
            {getGreeting()}, {displayName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {activePipelineLeads} open {activePipelineLeads === 1 ? 'deal' : 'deals'} · {priorityQueue.length ? (
              <button type="button" className="text-primary-600 dark:text-primary-300 hover:underline font-medium" onClick={() => document.getElementById('priorities')?.focus()}>
                {priorityQueue.length === 1 ? '1 item needs attention' : priorityQueue.length+' items need attention'}
              </button>
            ) : 'All caught up'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080808] hover:bg-slate-50 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
          >
            <Download size={13} />
            Export CSV
          </button>
          <button
            onClick={() => setShowAddLead(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors shadow-sm shadow-primary-500/20"
          >
            <Plus size={14} />
            New Lead
          </button>
        </div>
      </div>

      {/* Connected 4-Cell Telemetry Strip */}
      <div className="metrics grid grid-cols-2 xl:grid-cols-4 gap-3">
        <TelemetryCell
          label="Active Leads"
          value={totalLeads.toLocaleString()}
          meta={`+${newTodayCount} today`}
          onClick={() => navigate('/leads')}
        />
        <TelemetryCell
          label="Win Conversion"
          value={`${conversionRate}%`}
          meta={`${boughtLeads} won · ${lostLeads} lost`}
          onClick={() => navigate('/pipeline')}
        />
        <TelemetryCell
          label="Closed Revenue"
          value={money(totalRevenue)}
          meta={avgDealValue > 0 ? `Avg ${money(avgDealValue)} / deal` : 'No closed deals yet'}
          highlight="emerald"
          onClick={() => navigate('/pipeline')}
        />
        <TelemetryCell
          label="Open Pipeline"
          value={money(pipelineValue)}
          meta={`${activePipelineLeads} active · ${money(forecast.weightedOpenRevenue)} weighted`}
          onClick={() => navigate('/pipeline')}
        />
      </div>

      {/* Primary Asymmetric Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 8-col Chart Panel with View & Timeframe Switchers */}
        <div className="lg:col-span-8 tether-panel p-5 flex flex-col">
          <h3 className="text-sm font-semibold mb-4">Sales performance</h3>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] w-fit">
              {[
                { id: 'intake', label: 'Lead Intake' },
                { id: 'revenue', label: `Revenue (${symbol}K)` },
                { id: 'winloss', label: 'Win / Loss' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setChartView(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                    chartView === tab.id
                      ? 'bg-white dark:bg-[#141414] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] w-fit">
              {['7D', '30D', '6M'].map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-all ${
                    timeframe === tf
                      ? 'bg-white dark:bg-[#141414] text-primary-600 dark:text-primary-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-[220px]">
            <ResponsiveContainer width="100%" height={235}>
              {chartView === 'winloss' ? (
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashWon" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashLost" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="won" name="Won" stroke="#10b981" strokeWidth={2} fill="url(#dashWon)" />
                  <Area type="monotone" dataKey="lost" name="Lost" stroke="#f43f5e" strokeWidth={2} fill="url(#dashLost)" />
                </AreaChart>
              ) : (
                <BarChart data={chartData} barCategoryGap="28%" margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                  <Bar
                    dataKey={chartView === 'revenue' ? 'revenue' : 'leads'}
                    name={chartView === 'revenue' ? `Revenue (${symbol}K)` : 'Leads'}
                    fill={chartView === 'revenue' ? '#10b981' : 'hsl(var(--primary-500))'}
                    radius={[8, 8, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4-col Funnel Conversion Panel */}
        <div className="lg:col-span-4 tether-panel p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Pipeline by stage</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Share of all active leads</p>
            </div>
            <button
              onClick={() => navigate('/pipeline')}
              className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline inline-flex items-center gap-1"
            >
              Board <ArrowRight size={12} />
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {funnelStages.map((stage) => {
              const stageLeads = activeLeads.filter((l) => l.status === stage.key);
              const count = stageLeads.length;
              const val = stageLeads.reduce((s, l) => s + (Number(l.revenue) || 0), 0);
              const pct = totalLeads > 0 ? Math.round((count / totalLeads) * 100) : 0;

              return (
                <button
                  key={stage.key}
                  onClick={() => navigate('/pipeline')}
                  className="w-full text-left group hover:bg-slate-50 dark:hover:bg-white/[0.03] p-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                      <span className={`w-2 h-2 rounded-full ${stage.dot}`} />
                      {stageName(stage.key,stage.label)}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <strong className="text-slate-900 dark:text-white">{count}</strong>
                      {val > 0 ? ` · ${symbol}${Math.round(val / 1000)}K` : ''} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                    <div className={`h-full rounded-full ${stage.dot} transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Operational Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Priority Queue */}
        <div id="priorities" tabIndex={-1} className="lg:col-span-4 tether-panel p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Needs attention</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Stale deals &amp; urgent tasks</p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-slate-200">
              {priorityQueue.length}
            </span>
          </div>

          <div className="space-y-2 flex-1">
            {priorityQueue.length === 0 ? (
              <div className="py-10 flex flex-col items-center justify-center text-center">
                <CheckCircle2 size={22} className="text-emerald-500 mb-2" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">All caught up</p>
                <p className="text-[11px] text-slate-400 mt-0.5">No overdue tasks or stale leads</p>
              </div>
            ) : (
              priorityQueue.map((item) => (
                <button
                  key={item.id}
                  onClick={() => navigate(item.path)}
                  className="w-full flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200/70 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02] hover:border-primary-300 dark:hover:border-primary-500/40 text-left transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 ${
                        item.urgent
                          ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {item.kind === 'lead' ? <AlertTriangle size={13} /> : <Clock size={13} />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.meta}</p>
                    </div>
                  </div>
                  <ArrowUpRight size={13} className="text-slate-400 flex-shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>

        {/* Lead sources */}
        <div className="lg:col-span-4 tether-panel p-5 flex flex-col">
          <div className="pb-3 mb-4 border-b border-slate-100 dark:border-white/[0.06]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Lead sources</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">Channel breakdown</p>
          </div>

          {sourceData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-10">
              No lead source data yet
            </div>
          ) : (
            <div className="flex items-center gap-4 flex-1">
              <div className="relative w-32 h-32 flex-shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sourceData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={58}
                      paddingAngle={3}
                      dataKey="value"
                      stroke="none"
                    >
                      {sourceData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-base font-bold text-slate-900 dark:text-white leading-none tabular-nums">
                    {totalLeads}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5">total</span>
                </div>
              </div>

              <div className="flex-1 space-y-2 min-w-0">
                {sourceData.slice(0, 5).map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: item.color }} />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-4 tether-panel p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent activity</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Latest timeline updates</p>
            </div>
            <button
              onClick={() => navigate('/leads')}
              className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline inline-flex items-center gap-1"
            >
              All leads <ArrowRight size={12} />
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {recentActivity.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">No activity logged yet.</div>
            ) : (
              recentActivity.map((activity, i) => (
                <button
                  key={i}
                  onClick={() => navigate(`/leads/${activity.leadId}`)}
                  className="w-full flex items-start gap-2.5 text-left p-2 -mx-2 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <div className="w-6 h-6 rounded-md bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Activity size={12} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {activity.action} · <span className="text-primary-600 dark:text-primary-400">{activity.leadName}</span>
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{activity.note || activity.date}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Weighted Forecast + Lost Reasons Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 tether-panel p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/[0.06] flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Target size={15} className="text-primary-500" />
                Revenue forecast
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Won this month + probability-weighted open pipeline vs target
              </p>
            </div>
            {editingTarget ? (
              <form onSubmit={handleSaveTarget} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  step="5000"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="h-7 w-28 px-2 text-xs font-mono tether-input"
                  aria-label="Monthly revenue target"
                />
                <button
                  type="submit"
                  className="px-2.5 h-7 rounded-md bg-primary-600 text-white text-[11px] font-semibold"
                >
                  Save
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTargetInput(String(monthlyTarget));
                  setEditingTarget(true);
                }}
                className="text-[11px] font-mono text-slate-500 dark:text-slate-400 hover:text-primary-600 dark:hover:text-primary-400"
              >
                Target: {money(monthlyTarget)} · Edit
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                  {money(expectedMonthTotal)}
                </span>
                <span className="text-xs text-slate-400">expected this month</span>
              </div>
              <span className="text-xs font-mono font-semibold text-primary-600 dark:text-primary-400 tabular-nums">
                {monthlyTarget > 0 ? `${totalTargetPct}% of goal` : 'No goal set'}
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${wonPct}%` }}
                title={`Won this month: ${money(forecast.wonThisMonthRevenue)}`}
              />
              <div
                className="h-full bg-primary-500/75 transition-all duration-500"
                style={{ width: `${weightedPct}%` }}
                title={`Weighted open pipeline: ${money(forecast.weightedOpenRevenue)}`}
              />
            </div>

            <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap pt-0.5">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Won this month: <strong className="text-slate-800 dark:text-slate-200 font-mono">{money(forecast.wonThisMonthRevenue)}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary-500" />
                Weighted open: <strong className="text-slate-800 dark:text-slate-200 font-mono">{money(forecast.weightedOpenRevenue)}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
            {['New', 'Contacted', 'Demo/Help Scheduled', 'Negotiating'].map((stageKey) => {
              const info = forecast.byStage[stageKey] || { count: 0, raw: 0, weighted: 0 };
              const weightPct = Math.round((STAGE_PROBABILITIES[stageKey] || 0) * 100);
              return (
                <div key={stageKey} className="p-2.5 rounded-lg bg-slate-50/70 dark:bg-white/[0.025] border border-slate-200/60 dark:border-white/[0.06]">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold">
                    <span className="truncate">{stageKey === 'Demo/Help Scheduled' ? 'Demo' : stageKey}</span>
                    <span className="font-mono">{weightPct}%</span>
                  </div>
                  <p className="text-xs font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
                    {money(Math.round(info.weighted))}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">{info.count} deal{info.count === 1 ? '' : 's'}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 tether-panel p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <XCircle size={15} className="text-rose-500" />
                Lost deals
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Why closed-lost opportunities slipped</p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-slate-200">
              {lostLeads} lost
            </span>
          </div>

          {lostBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <CheckCircle2 size={20} className="text-emerald-500 mb-1.5" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">No lost deals recorded</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Reasons will appear when deals move to Lost</p>
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {lostBreakdown.slice(0, 5).map((item) => {
                const share = lostLeads > 0 ? Math.round((item.count / lostLeads) * 100) : 0;
                return (
                  <div key={item.reason} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-700 dark:text-slate-200 font-medium truncate">{item.reason}</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 flex-shrink-0 tabular-nums">
                        {item.count} · {item.value > 0 ? money(item.value) : `${share}%`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-rose-500" style={{ width: `${share}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <AddLeadModal
        show={showAddLead}
        onClose={() => setShowAddLead(false)}
        onSubmit={handleAddLead}
        leads={leads}
      />
    </motion.div>
  );
}

function TelemetryCell({ label, value, meta, highlight, onClick }) {
  const Icon = {'Active Leads':Users,'Win Conversion':TrendingUp,'Closed Revenue':Wallet,'Open Pipeline':GitBranch}[label];
  return (
    <button
      type="button"
      onClick={onClick}
      className="metric tether-card p-3 sm:p-5 min-w-0 text-left hover:shadow-md hover:-translate-y-0.5 transition-all group"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="flex gap-2 items-center text-xs font-medium text-slate-600 dark:text-slate-300"><span className="hidden sm:grid place-items-center w-7 h-7 rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-300"><Icon size={15}/></span>{label}</span>
        <ArrowUpRight size={14} className="text-slate-300 dark:text-white/20 group-hover:text-primary-500 transition-colors" />
      </div>
      <p
        className={`text-lg sm:text-[26px] break-words font-bold tracking-tight tabular-nums leading-none ${
          highlight === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'
        }`}
      >
        {value}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">{meta}</p>
    </button>
  );
}

export default Dashboard;
