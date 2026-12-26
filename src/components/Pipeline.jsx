import { salesStages as STAGES, workspaceDisplay } from '../lib/workspaceDisplay';
import React, { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Phone, Mail, Calendar, Building2,
  AlertTriangle, List, LayoutGrid, Plus
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLeads } from '../context/LeadsContext';
import { generateICS } from '../lib/calendarUtils';
import { validateOptionalHttpUrl } from '../lib/securityUtils';
import { getDaysSinceLastActivity } from '../lib/activityUtils';
import AddLeadModal from './AddLeadModal';
import LostReasonModal from './LostReasonModal';

function Pipeline() {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const target = STAGES.find(stage => hash === '#' + encodeURIComponent(stage.id));
  React.useEffect(() => {
    if (!target) return;
    const heading = document.getElementById('stage-' + target.id);
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [target]);
  const { user, currentOrg, orgRole } = useAuth();
  const {money,symbol,stageName} = workspaceDisplay(currentOrg);
  const userId = user?.id;
  const [adding, setAdding] = useState(false);
  const { leads, addLead, updateLeadStatus } = useLeads();
  const [search, setSearch] = useState('');
  const [mine, setMine] = useState(false);
  const query = search.trim().toLowerCase();
  // Only overlay the stage. Realtime updates to other fields stay visible.
  const [pending, setPending] = useState({});
  const activeLeads = leads.filter(lead => !lead.archived && (!mine || lead.assigneeId === userId)
    && (!query || [lead.name, lead.companyName, lead.serviceType, lead.email].some(value => value?.toLowerCase().includes(query))))
    .map(lead => pending[lead.id] ? { ...lead, status: pending[lead.id] } : lead);
  const drag = useRef(null);
  const [toast, setToast] = useState(null);
  const [invoiceModalTarget, setInvoiceModalTarget] = useState(null);
  const [invoiceUrlInput, setInvoiceUrlInput] = useState('');
  const [invoiceUrlError, setInvoiceUrlError] = useState('');
  const [lostModalTarget, setLostModalTarget] = useState(null);
  const [compactCards, setCompactCards] = useState(false);

  const isLeadOwner = (lead) => lead.assigneeId === userId || lead.user_id === userId || ['owner', 'admin'].includes(orgRole);
  const getLeadsByStatus = (status) => activeLeads.filter(lead => lead.status === status);

  const totalPipelineValue = activeLeads
    .filter(l => !['Bought', 'Lost'].includes(l.status))
    .reduce((sum, l) => sum + (Number(l.revenue) || 0), 0);

  const moveLeadToStage = async (lead, newStatus) => {
    if (!lead || pending[lead.id] || !newStatus || lead.status === newStatus || !isLeadOwner(lead)) return;
    if (newStatus === 'Bought' && lead.status !== 'Bought') {
      setInvoiceModalTarget(lead);
      return;
    }
    if (newStatus === 'Lost' && lead.status !== 'Lost') {
      setLostModalTarget(lead);
      return;
    }
    setPending(prev => ({ ...prev, [lead.id]: newStatus }));
    try {
      if (!await updateLeadStatus(lead.id, newStatus)) return;
    } finally {
      // The workspace store now has the saved row or the refreshed original.
      setPending(prev => {
        const next = { ...prev };
        delete next[lead.id];
        return next;
      });
    }
    setToast({ name: lead.name, status: newStatus });
    setTimeout(() => setToast(null), 2500);
  };

  // Native drag events can fire for every child the pointer crosses.
  // Keep transient highlights off the React render path.
  const highlight = lane => {
    const current = drag.current;
    if (!current || current.lane === lane) return;
    current.lane?.removeAttribute('data-drop-target');
    lane?.setAttribute('data-drop-target', '');
    current.lane = lane;
  };

  const endDrag = () => {
    highlight(null);
    drag.current?.card.removeAttribute('data-dragging');
    drag.current = null;
  };

  const handleDragStart = (e, lead) => {
    if (e.target !== e.currentTarget || pending[lead.id] || !isLeadOwner(lead)) {
      e.preventDefault();
      return;
    }
    drag.current = { id: lead.id, card: e.currentTarget, lane: null };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('leadId', String(lead.id));
    e.currentTarget.setAttribute('data-dragging', '');
  };

  const handleDragOver = e => {
    if (!drag.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    highlight(e.currentTarget);
  };

  const handleDrop = (e, newStatus) => {
    if (!drag.current) return;
    e.preventDefault();
    const lead = leads.find(l => l.id === drag.current.id);
    endDrag();
    moveLeadToStage(lead, newStatus);
  };

  const handleInvoiceSubmit = async (e) => {
    e.preventDefault();
    const validation = validateOptionalHttpUrl(invoiceUrlInput);
    if (!validation.valid) {
      setInvoiceUrlError(validation.error);
      return;
    }
    if (invoiceModalTarget) {
      if (!await updateLeadStatus(invoiceModalTarget.id, 'Bought', validation.url)) return;
      setToast({ name: invoiceModalTarget.name, status: 'Bought' });
      setTimeout(() => setToast(null), 2500);
      setInvoiceModalTarget(null);
      setInvoiceUrlInput('');
      setInvoiceUrlError('');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-[-0.02em]">Sales pipeline</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {activeLeads.length} {activeLeads.length === 1 ? 'deal' : 'deals'} · {money(totalPipelineValue)} open
          </p>
        </div>

        <button type="button" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold" onClick={() => setAdding(true)}>
          <Plus size={14} /> New Lead
        </button>
      </div>

      <div className="board-tools pipeline-tools">
        <input type="search" className="tether-input" placeholder="Search deals…" aria-label="Search deals" value={search} onChange={e => setSearch(e.target.value)} />
        <button type="button" aria-pressed={mine} onClick={() => setMine(!mine)}>Assigned to me</button>
        <span className="sr-only" aria-live="polite">{activeLeads.length} deals</span>
        {(search || mine) && <button onClick={() => { setSearch(''); setMine(false); }}>Clear filters</button>}
        <div className="view-options ml-auto flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => setCompactCards(false)}
            className={`p-1.5 rounded-md transition-colors ${!compactCards ? 'bg-white dark:bg-[#141414] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'}`}
            aria-pressed={!compactCards} title="Detailed cards"
          >
            <LayoutGrid size={14} />
          </button>
          <button
            type="button"
            onClick={() => setCompactCards(true)}
            className={`p-1.5 rounded-md transition-colors ${compactCards ? 'bg-white dark:bg-[#141414] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'}`}
            aria-pressed={compactCards} title="Compact cards"
          >
            <List size={14} />
          </button>
        </div>
      </div>
      {/* Kanban Board */}
      <div className="kanban overflow-x-auto pb-3">
        <div className="deal-board grid grid-cols-6 gap-3">
          {STAGES.map((stage) => {
            const statusLeads = getLeadsByStatus(stage.id);
            const stageValue = statusLeads.reduce((sum, l) => sum + (Number(l.revenue) || 0), 0);

            return (
              <div key={stage.id} data-stage={stage.id} className="board-lane flex flex-col">
                <div className="rounded-t-xl bg-white dark:bg-[#080808] border border-b-0 border-slate-200/85 dark:border-white/[0.1] overflow-hidden">
                  <div className="lane-title px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="lane-dot" />
                      <h3 id={'stage-' + stage.id} tabIndex={-1} className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {stageName(stage.id,stage.label || stage.id)}
                      </h3>
                      <span className="ml-auto font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/[0.06] px-1.5 py-0.5 rounded">
                        {statusLeads.length}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                      {money(stageValue)}
                    </p>
                  </div>
                </div>

                <div
                  onDragEnter={handleDragOver}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, stage.id)}
                  onDragLeave={e => {
                    if (drag.current?.lane === e.currentTarget && !e.currentTarget.contains(e.relatedTarget)) highlight(null);
                  }}
                  className="flex-1 rounded-b-xl border border-t border-slate-200/85 dark:border-white/[0.1] p-2 space-y-2 bg-slate-100/60 dark:bg-[#030303]"
                >
                  {statusLeads.map((lead) => {
                    const days = lead.timeline?.length ? getDaysSinceLastActivity(lead.timeline) : -1;
                    const isStale = !['Bought', 'Lost'].includes(stage.id) && days > 14;
                    const isHighValue = Number(lead.revenue) >= 25000;
                    const accentBorder = isStale
                      ? 'border-l-2 border-l-rose-500'
                      : isHighValue
                        ? 'border-l-2 border-l-emerald-500'
                        : '';

                    return (
                      <div
                        key={lead.id}
                        tabIndex={0}
                        onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) navigate('/leads/' + lead.id); }}
                        draggable={isLeadOwner(lead) && !pending[lead.id]}
                        aria-busy={Boolean(pending[lead.id])}
                        onDragStart={(e) => handleDragStart(e, lead)}
                        onDragEnd={endDrag}
                        onClick={() => navigate(`/leads/${lead.id}`)}
                        className={`group bg-white dark:bg-[#0a0a0a] rounded-lg border border-slate-200/80 dark:border-white/[0.09] ${accentBorder} ${compactCards ? 'p-2.5' : 'p-3'
                          } transition-colors ${isLeadOwner(lead)
                            ? 'hover:border-primary-300 dark:hover:border-primary-500/40 cursor-grab active:cursor-grabbing'
                            : 'opacity-70 cursor-pointer'
                          }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <h4 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors truncate">
                            {lead.name}
                          </h4>
                          {lead.revenue > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold flex-shrink-0 tabular-nums">
                              {symbol}
                              {lead.revenue >= 1000 ? `${(lead.revenue / 1000).toFixed(1)}K` : lead.revenue}
                            </span>
                          )}
                        </div>

                        {!compactCards && (
                          <>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {lead.serviceType}
                            </p>

                            <div className="flex items-center justify-between gap-2 mt-2">
                              {lead.companyName && lead.companyName !== 'Not specified' ? (
                                <span className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 font-medium truncate">
                                  <Building2 size={10} className="text-slate-400 flex-shrink-0" />
                                  <span className="truncate">{lead.companyName}</span>
                                </span>
                              ) : (
                                <span />
                              )}
                              {isStale && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-rose-500 flex-shrink-0">
                                  <AlertTriangle size={10} />
                                  {days}d
                                </span>
                              )}
                            </div>
                          </>
                        )}

                        {/* Quick Actions + Stage Advance */}
                        <div
                          className="deal-actions flex items-center gap-1 mt-2 pt-2 border-t border-slate-100 dark:border-white/[0.06] opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {lead.phone && (
                            <a
                              href={`tel:${lead.phone}`}
                              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                              title="Call"
                            >
                              <Phone size={13} />
                            </a>
                          )}
                          {lead.email && (
                            <a
                              href={`mailto:${lead.email}`}
                              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                              title="Email"
                            >
                              <Mail size={13} />
                            </a>
                          )}
                          {stage.id === 'Demo/Help Scheduled' && (
                            <button
                              onClick={() => generateICS(lead, new Date(Date.now() + 86400000))}
                              className="p-1.5 rounded-md text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-500/15 transition-colors"
                              title="Download .ics invite"
                            >
                              <Calendar size={13} />
                            </button>
                          )}
                          {isLeadOwner(lead) && (
                            <>
                              {pending[lead.id] && <span role="status" className="sr-only">Saving…</span>}
                              <select disabled={Boolean(pending[lead.id])} aria-label={'Move '+lead.name+' to stage'} value={stage.id}
                                onClick={e=>e.stopPropagation()} onChange={e=>moveLeadToStage(lead,e.target.value)}
                                className="disabled:opacity-50 ml-auto min-w-0 max-w-[6rem] bg-transparent text-[11px] font-semibold text-primary-700 dark:text-primary-300">
                                {STAGES.map(s=><option key={s.id} value={s.id}>{stageName(s.id,s.label || s.id)}</option>)}
                              </select>
                            </>
                          )}

                        </div>
                      </div>
                    );
                  })}

                  {statusLeads.length === 0 && (
                    <div className="flex items-center justify-center py-10 text-xs text-slate-400 border border-dashed border-slate-200/80 dark:border-white/[0.08] rounded-lg">
                      Drop a deal here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16, x: '-50%', scale: 0.96 }}
            animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
            exit={{ opacity: 0, y: -10, x: '-50%', scale: 0.96 }}
            className="fixed top-16 left-1/2 z-50 bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 rounded-lg shadow-xl text-xs font-medium flex items-center gap-2"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-semibold">{toast.name}</span>
            <span className="opacity-70">→</span>
            <span className="font-bold">{toast.status}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AddLeadModal show={adding} onClose={() => setAdding(false)} leads={leads}
        onSubmit={async data => {
          const result = await addLead(data);
          if (!result) return null;
          setSearch('');
          setMine(false);
          document.getElementById('stage-New')?.scrollIntoView({ block: 'nearest', inline: 'start' });
          return result;
        }} />

      {/* Invoice Modal */}
      <AnimatePresence>
        {invoiceModalTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-[#0a0a0a] rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-white/10 p-6"
            >
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">Deal Won</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
                Moving <strong className="text-slate-800 dark:text-slate-200">{invoiceModalTarget.name}</strong> to Bought. Attach an invoice URL if available.
              </p>
              <form onSubmit={handleInvoiceSubmit}>
                <div className="mb-5">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Invoice Link (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://invoice.stripe.com/..."
                    value={invoiceUrlInput}
                    onChange={(e) => {
                      setInvoiceUrlInput(e.target.value);
                      if (invoiceUrlError) setInvoiceUrlError('');
                    }}
                    className="w-full h-10 px-3.5 text-xs tether-input"
                  />
                  {invoiceUrlError && <p className="text-xs text-rose-500 mt-1.5">{invoiceUrlError}</p>}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setInvoiceModalTarget(null); setInvoiceUrlInput(''); setInvoiceUrlError(''); }}
                    className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg shadow-sm"
                  >
                    Confirm Win
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <LostReasonModal
        lead={lostModalTarget}
        isOpen={Boolean(lostModalTarget)}
        onClose={() => setLostModalTarget(null)}
        onConfirm={async (reason) => {
          if (!lostModalTarget) return;
          if (!await updateLeadStatus(lostModalTarget.id, 'Lost', null, reason)) return;
          setToast({ name: lostModalTarget.name, status: 'Lost' });
          setTimeout(() => setToast(null), 2500);
          setLostModalTarget(null);
        }}
      />
    </motion.div>
  );
}

export default Pipeline;
