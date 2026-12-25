import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Eye, AlertCircle, Clock, History } from 'lucide-react';
import { useEmail } from '../context/EmailContext';

export default function EmailHistory({ leadId }) {
  const navigate = useNavigate();
  const { live, gmail, checkDelivery, getLeadEmailHistory, getEmailStats, emailLogs } = useEmail();
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const leadEmailLogs = leadId ? getLeadEmailHistory(leadId) : emailLogs;
  const stats = getEmailStats();

  const filteredLogs = leadId
    ? leadEmailLogs
    : emailLogs.filter(log => (filterStatus === 'all' || log.status === filterStatus)
      && (!search.trim() || [log.subject, log.to, log.leadName].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()))));

  const getStatusIcon = (log) => {
    if (log.bounced || log.status === 'failed') return <AlertCircle size={16} className="text-rose-500" />;
    if (log.openedAt) return <Eye size={16} className="text-emerald-500" />;
    if (log.status === 'logged' || ['queued','unknown'].includes(log.status)) return <Clock size={16} className="text-amber-500" />;
    return <Mail size={16} className="text-primary-500" />;
  };

  const getStatusBadge = (log) => {
    if (log.provider_event) return log.provider_event.replaceAll('_',' ');
    if (log.status === 'unknown') return 'Unconfirmed';
    if (log.status === 'accepted') return log.provider_id?.startsWith('gmail:') ? 'Gmail accepted' : 'Accepted';
    if (log.status === 'failed') return 'Failed';
    if (log.bounced) return 'Bounced';
    if (log.openedAt) return 'Opened';
    if (log.status === 'logged') return 'Logged';
    if (['queued','unknown'].includes(log.status)) return 'Logged';
    return 'Sent';
  };

  const getStatusColor = (log) => {
    if (log.bounced || log.status === 'failed') return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/20';
    if (log.openedAt) return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/20';
    if (log.status === 'logged' || ['queued','unknown'].includes(log.status)) return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/20';
    return 'bg-primary-50 text-primary-700 border-primary-200 dark:bg-primary-500/15 dark:text-primary-300 dark:border-primary-500/20';
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {!leadId && (
        <>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Email activity</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Review outreach and provider responses
              </p>
            </div>

            <div className="flex p-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/[0.06]">
              <button
                onClick={() => navigate('/email/templates')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <Mail size={13} />
                Templates
              </button>
              <button
                onClick={() => navigate('/email/history')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#141414] text-slate-900 dark:text-white shadow-sm"
              >
                <History size={13} />
                Activity
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="tether-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Total Emails</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{stats.total}</p>
            </div>
            <div className="tether-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Accepted</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{stats.accepted}</p>
            </div>
            <div className="tether-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Failed</p>
              <p className="text-2xl font-bold text-primary-600 dark:text-primary-400 tabular-nums">{stats.failed}</p>
            </div>
            <div className="tether-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Unconfirmed</p>
              <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">{stats.unknown}</p>
            </div>
          </div>

          <div className="board-tools">
            <input type="search" className="tether-input" aria-label="Search email history" placeholder="Search subject or recipient…" value={search} onChange={e => setSearch(e.target.value)} />
            <span aria-live="polite">{filteredLogs.length} of {emailLogs.length} messages</span>
          </div>
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-white/10">
            {['all', 'accepted', 'logged', 'failed', 'unknown'].map(status => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-4 py-2.5 border-b-2 text-xs font-semibold transition-colors capitalize ${
                  filterStatus === status
                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="space-y-3">
        {filteredLogs.length > 0 ? (
          filteredLogs.map((log) => (
            <div key={log.id} className="tether-card p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="mt-0.5">{getStatusIcon(log)}</div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{log.subject}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      To: <span className="font-medium text-slate-700 dark:text-slate-200">{log.to}</span>
                      {log.leadName ? ` · ${log.leadName}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Recorded {new Date(log.sentAt).toLocaleDateString()} at {new Date(log.sentAt).toLocaleTimeString()}
                    </p>
                  </div>
                </div>

                {live && !gmail && log.provider_id && !log.provider_id.startsWith('gmail:') && <button className="text-xs font-semibold text-primary-600" onClick={()=>checkDelivery(log.request_id)}>Check delivery</button>}
                <span className={`capitalize inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusColor(log)}`}>
                  {getStatusBadge(log)}
                </span>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                <details className="cursor-pointer">
                  <summary className="text-xs text-slate-600 dark:text-slate-300 hover:text-primary-600 dark:hover:text-primary-400 font-medium">
                    View Email Content
                  </summary>
                  <div className="mt-2.5 p-3.5 bg-slate-50 dark:bg-white/[0.03] rounded-xl text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words max-h-48 overflow-y-auto border border-slate-200/60 dark:border-white/[0.06]">
                    {log.body}
                  </div>
                </details>
              </div>
            </div>
          ))
        ) : (
          <div className="tether-card text-center py-14 px-6">
            <Mail size={28} className="mx-auto text-slate-400 mb-3" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {search || filterStatus !== 'all' ? 'No matching emails' : leadId ? 'No emails sent to this lead yet' : 'No email activity logged'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {search || filterStatus !== 'all' ? <button onClick={()=>{setSearch('');setFilterStatus('all');}} className="text-primary-600">Clear filters</button> : 'Messages from lead records and bulk campaigns will appear here.'}
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
