import { salesStages, workspaceDisplay } from '../lib/workspaceDisplay';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, AreaChart, Area, CartesianGrid
} from 'recharts';
import {
  Plus, Download, ArrowUpRight, AlertTriangle, Clock,
  CheckCircle2, ArrowRight, Target, XCircle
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
  Facebook: '#5a86b5',
  'Google Ads': '#d98260',
  Website: '#138473',
  Twitter: '#64bbce',
  'Walk-in': '#dab560',
  Referral: '#aed37a',
  LinkedIn: '#8b86bc',
};

function withThousands(bucket) {
  return { ...bucket, revenue: Math.round(bucket.amount / 1000) };
}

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
          amount: slice.filter((l) => l.status === 'Bought').reduce((s, l) => s + (Number(l.revenue) || 0), 0),
        });
      }
      return buckets.map(withThousands);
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
          amount: slice.filter((l) => l.status === 'Bought').reduce((s, l) => s + (Number(l.revenue) || 0), 0),
        });
      }
      return buckets.map(withThousands);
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
        amount: slice.filter((l) => l.status === 'Bought').reduce((s, l) => s + (Number(l.revenue) || 0), 0),
      });
    }
    return buckets.map(withThousands);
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
      color: sourceColors[name] || ['#5078aa', '#138473', '#dab560', '#8b86bc', '#64bbce'][index % 5],
    }))
    .sort((a, b) => b.value - a.value);

  const timeline = activeLeads
    .flatMap((lead) =>
      (Array.isArray(lead.timeline) ? lead.timeline : []).map((event) => ({
        ...event,
        leadId: lead.id,
        leadName: lead.name,
        dealValue: Number(lead.revenue) || 0,
        timestamp: new Date(event.createdAt || lead.createdAt || event.date || lead.dateAdded).getTime() || 0,
      }))
    )
    .sort((a, b) => b.timestamp - a.timestamp);
  const recentActivity = timeline.slice(0, 5);
  const latestByLead = new Map();
  for (const activity of timeline) {
    if (!latestByLead.has(activity.leadId)) latestByLead.set(activity.leadId, activity);
    if (latestByLead.size === 3) break;
  }

  const funnelStages = salesStages.map(stage => ({
    ...stage,
    count: statusCounts[stage.id] || 0,
    value: activeLeads.reduce((sum, l) => l.status === stage.id ? sum + (Number(l.revenue) || 0) : sum, 0),
  }));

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
      className="overview sm:space-y-5"
    >
      {/* Daily summary */}
      <div className="daily-heading flex flex-col sm:flex-row sm:items-end justify-between gap-4">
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

      <MobileRevenue data={chartData} money={money} timeframe={timeframe} onChange={setTimeframe} />
      <div className="mobile-actions">
        <button onClick={() => setShowAddLead(true)}><Plus size={17} />New Lead</button>
        <button onClick={() => navigate('/pipeline')}><ArrowUpRight size={17} />Pipeline</button>
      </div>

      {/* Sales totals */}
      <div className="metrics">
        <SalesMetric
          label="Total leads"
          value={totalLeads.toLocaleString()}
          meta={newTodayCount ? `${newTodayCount} added today` : "None added today"}
          onClick={() => navigate('/leads')}
        />
        <SalesMetric
          label="Lead conversion"
          value={`${conversionRate}%`}
          meta={`${boughtLeads} won · ${lostLeads} lost`}
          onClick={() => navigate('/pipeline')}
        />
        <SalesMetric
          label="Closed revenue"
          value={money(totalRevenue)}
          meta={avgDealValue > 0 ? `Avg ${money(avgDealValue)} / deal` : 'No closed deals yet'}
          onClick={() => navigate('/pipeline')}
        />
        <SalesMetric
          label="Open pipeline"
          value={money(pipelineValue)}
          meta={`${activePipelineLeads} active · ${money(forecast.weightedOpenRevenue)} weighted`}
          onClick={() => navigate('/pipeline')}
        />
      </div>

      {/* Sales activity */}
      <div className="sales-insights">
        {/* Sales trends */}
        <div className="sales-chart tether-panel p-5 flex flex-col">
          <h3 className="text-sm font-semibold mb-4">Sales performance</h3>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] w-fit">
              {[
                { id: 'intake', label: 'New leads' },
                { id: 'revenue', label: `Revenue (${symbol}K)` },
                { id: 'winloss', label: 'Won / lost' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  aria-pressed={chartView === tab.id}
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
                  aria-pressed={timeframe === tf}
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
                  <CartesianGrid strokeDasharray="2 5" vertical={false} stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="won" name="Won" stroke="#10b981" strokeWidth={2} fill="url(#dashWon)" />
                  <Area type="monotone" dataKey="lost" name="Lost" stroke="#f43f5e" strokeWidth={2} fill="url(#dashLost)" />
                </AreaChart>
              ) : (
                <BarChart data={chartData} barCategoryGap="28%" margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 5" vertical={false} stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--quiet)' }} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                  <Bar
                    dataKey={chartView === 'revenue' ? 'revenue' : 'leads'}
                    name={chartView === 'revenue' ? `Revenue (${symbol}K)` : 'Leads'}
                    fill={chartView === 'revenue' ? '#329c85' : '#157665'}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={38}
                    isAnimationActive={false}
                  >
                    {chartData.map((bucket, i) => (
                      <Cell key={bucket.label + i} fill={i === chartData.length - 1 ? 'var(--bar-current)' : 'var(--bar)'} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <section className="stage-summary">
          <div className="stage-top">
            <h3>Pipeline by stage</h3>
            <button onClick={() => navigate('/pipeline')}>Board <ArrowRight size={14} /></button>
          </div>
          <div className="stage-distribution" aria-hidden="true">
            {funnelStages.filter(s => s.count).map(s => (
              <span key={s.id} data-stage={s.id} style={{ flex: s.count }} />
            ))}
          </div>
          <div className="stage-grid stage-key"><span>Stage</span><span>Deals</span><span>Value</span></div>
          {funnelStages.map(stage => (
            <button key={stage.id} className="stage-grid" data-stage={stage.id}
              onClick={() => navigate('/pipeline#' + encodeURIComponent(stage.id))}>
              <span><i />{stageName(stage.id, stage.label)}</span>
              <span>{stage.count}</span>
              <span>{money(stage.value)}</span>
            </button>
          ))}
        </section>
      </div>

      {/* Activity and follow-ups */}
      <div className="daily-work grid grid-cols-1 lg:grid-cols-12 gap-5">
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
        <div className="recent-events lg:col-span-4 tether-panel p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white"><span className="hidden sm:inline">Recent activity</span><span className="sm:hidden">Recent deals</span></h3>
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
              <>
                <div className="sm:hidden">
                  {[...latestByLead.values()].map(activity => <DealEvent activity={activity} key={activity.leadId} money={money} />)}
                </div>
                <div className="hidden sm:block">
                  {recentActivity.map((activity, i) => <DealEvent activity={activity} key={i} money={money} />)}
                </div>
              </>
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

      <button className="mobile-export" onClick={handleExport}><Download size={16} />Export CSV</button>
      <AddLeadModal
        show={showAddLead}
        onClose={() => setShowAddLead(false)}
        onSubmit={handleAddLead}
        leads={leads}
      />
    </motion.div>
  );
}

function DealEvent({ activity, money }) {
  const navigate = useNavigate();
  const initials = activity.leadName?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return (
    <button onClick={() => navigate('/leads/' + activity.leadId)} className="event-row">
      <span className="event-initials" aria-hidden="true">{initials}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{activity.leadName}</span>
        <span className="block text-[11px] text-slate-400 truncate mt-0.5">
          {activity.action}<span className="hidden sm:inline">{activity.note && ' · ' + activity.note}</span>
        </span>
      </span>
      <span className="event-detail">
        {activity.dealValue > 0 && <span><span className="sr-only">Deal value </span>{money(activity.dealValue)}</span>}
        {activity.timestamp > 0 && <time dateTime={new Date(activity.timestamp).toISOString()}>
          {new Date(activity.timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
        </time>}
      </span>
    </button>
  );
}

function MobileRevenue({ data, money, timeframe, onChange }) {
  // Plot cumulative sales using exact amounts, independent of the desktop chart's K scale.
  let total = 0;
  const values = data.map(bucket => (total += bucket.amount));
  const wins = data.reduce((sum, bucket) => sum + bucket.won, 0);
  const range = Math.max(1, ...values);
  const points = values.map((value, i) => [i * 300 / (values.length - 1), 72 - 63 * value / range]);
  const line = points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
  return (
    <section className="mobile-revenue" aria-label="Cumulative closed revenue">
      <div className="revenue-caption">
        <h2>Closed revenue</h2>
        <span>{wins} {wins === 1 ? 'deal' : 'deals'} won</span>
      </div>
      <strong aria-live="polite">{money(total)}</strong>
      <svg viewBox="-4 0 308 82" role="img" aria-label={data.map((b, i) => b.label + ' ' + money(values[i])).join(', ')}>
        <defs>
          <linearGradient id="sales-shade" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#355c02" stopOpacity=".28" />
            <stop offset="1" stopColor="#355c02" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 10H300 M0 41H300 M0 72H300" stroke="currentColor" opacity=".16" strokeDasharray="3 4" />
        <path d={line + ' V82 H0 Z'} fill="url(#sales-shade)" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="300" cy={points.at(-1)[1]} r="4" fill="currentColor" />
      </svg>
      <div className="revenue-period">
        {['7D', '30D', '6M'].map(period => (
          <button key={period} aria-pressed={timeframe === period} onClick={() => onChange(period)}>{period}</button>
        ))}
      </div>
    </section>
  );
}

function SalesMetric({ label, value, meta, onClick }) {
  return (
    <button type="button" onClick={onClick} className="metric">
      <span>{label}<ArrowUpRight size={16} aria-hidden="true" /></span>
      <strong>{value}</strong>
      <small>{meta}</small>
    </button>
  );
}

export default Dashboard;
