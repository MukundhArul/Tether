import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, CheckCircle, AlertCircle } from 'lucide-react';
import GmailConnection from './GmailConnection';
import { useEmail } from '../context/EmailContext';
import { uniqueRecipients } from '../lib/delivery';
import { useLeads } from '../context/LeadsContext';

export default function BulkEmailSender({ isOpen, selectedLeadIds, onClose, onSent }) {
  const { templates, live, gmail, queueBulkEmails, getTemplate } = useEmail();
  const { leads: workspaceLeads } = useLeads();
  const leads = useMemo(() => {
    const selected = new Set(selectedLeadIds);
    return (workspaceLeads || []).filter(lead => selected.has(lead.id) && !lead.archived);
  }, [workspaceLeads, selectedLeadIds]);
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [filters, setFilters] = useState({
    status: 'all',
    source: 'all',
    minScore: 0
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [bulkSummary, setBulkSummary] = useState({ deliveryMode: 'log', failedCount: 0 });

  const matches = useMemo(() => {
    return leads.filter(lead => {
        if (filters.status !== 'all' && lead.status !== filters.status) return false;
        if (filters.source !== 'all' && lead.source !== filters.source) return false;
        const score = lead.leadScore ?? lead.score ?? 0;
        if (score < filters.minScore) return false;
        return !!lead.email?.trim();
      });
  }, [leads, filters]);

  const filteredLeads = useMemo(() => uniqueRecipients(matches), [matches]);
  const incomplete = Boolean(bulkSummary.failedCount || bulkSummary.unknownCount || bulkSummary.skippedCount);
  const close = () => {
    if (isLoading) return;
    setSuccess(false);
    onClose();
  };

  const replaceVariables = (text, lead) => {
    if (!text) return '';
    const parts = (lead.name || '').trim().split(/\s+/);
    return text
      .replace(/{firstName}/g, parts[0] || 'there')
      .replace(/{lastName}/g, parts.slice(1).join(' ') || '')
      .replace(/{email}/g, lead.email || '')
      .replace(/{phone}/g, lead.phone || '')
      .replace(/{company}/g, lead.companyName || '')
      .replace(/{service}/g, lead.serviceType || lead.source || 'our service');
  };

  const handleTemplateSelect = (templateId) => {
    setSelectedTemplateId(templateId);
    const template = getTemplate(templateId);
    if (template) {
      setSubject(template.subject);
      setBody(template.body);
    }
  };

  const handleSendBulk = async () => {
    if (!subject.trim() || !body.trim()) {
      setError('Subject and body are required');
      return;
    }
    if (filteredLeads.length === 0) {
      setError('No leads match the selected filters');
      return;
    }

    if (live && !window.confirm(`Send “${subject}” to ${filteredLeads.length} unique addresses now?`)) return;
    setError('');
    setIsLoading(true);
    try {
      const emailsToQueue = filteredLeads.map(lead => ({
        leadId: lead.id,
        to: lead.email,
        subject: replaceVariables(subject, lead),
        body: replaceVariables(body, lead),
        templateId: selectedTemplateId,
        leadName: lead.name || 'Lead',
        fromTrackingId: `${Date.now()}-${Math.random()}`
      }));

      const result = await queueBulkEmails(emailsToQueue);
      setSentCount(result?.deliveryMode === 'edge' ? result.sentCount : emailsToQueue.length);
      setBulkSummary({
        deliveryMode: result?.deliveryMode || 'log',
        skippedCount: result.skippedCount,
        unknownCount: result.unknownCount,
        failedCount: result?.failedCount || 0,
      });
      setSuccess(true);

      if (!result.unknownCount && !result.failedCount && !result.skippedCount) onSent?.(emailsToQueue);
    } catch (err) {
      setError(err.message || 'Failed to send emails');
    } finally {
      setIsLoading(false);
    }
  };

  const statuses = leads ? [...new Set(leads.map(l => l.status))] : [];
  const sources = leads ? [...new Set(leads.map(l => l.source))] : [];

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="border-b border-slate-100 dark:border-white/10 px-6 py-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Bulk Email Campaign</h2>
              <button onClick={close} disabled={isLoading} aria-label="Close campaign" className="p-1.5 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl text-slate-400">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {success ? (
                <div className="text-center py-12">
                  {incomplete ? <AlertCircle size={44} className="mx-auto text-amber-500 mb-3" /> :
                    <CheckCircle size={44} className="mx-auto text-emerald-500 mb-3" />}
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
                    {bulkSummary.deliveryMode === 'edge' ? 'Campaign results' : 'Emails logged'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {bulkSummary.deliveryMode === 'edge'
                      ? `${sentCount} accepted · ${bulkSummary.failedCount} failed · ${bulkSummary.unknownCount} unconfirmed · ${bulkSummary.skippedCount} skipped`
                      : `${sentCount} email(s) logged. No messages were sent.`}
                  </p>
                  {incomplete && <p role="alert" className="mx-auto mt-4 max-w-sm text-sm text-amber-700 dark:text-amber-300">
                    Check email history and {gmail ? 'Gmail Sent' : 'Resend'} before retrying. Retrying the entire campaign could send duplicates.
                  </p>}
                  <button onClick={close} className="mt-5 rounded-xl bg-primary-600 px-5 py-2 text-sm text-white">Done</button>
                </div>
              ) : (
                <div className="space-y-5">
                  <GmailConnection disabled={isLoading} />
                  {error && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl flex items-start gap-2">
                      <AlertCircle size={16} className="text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
                    </div>
                  )}

                  <div className="bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] p-4 rounded-xl">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">Filter selected leads</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Status</label>
                        <select
                          value={filters.status}
                          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                          className="w-full h-9 px-3 text-xs tether-input"
                        >
                          <option value="all">All Statuses</option>
                          {statuses.map(status => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Source</label>
                        <select
                          value={filters.source}
                          onChange={(e) => setFilters({ ...filters, source: e.target.value })}
                          className="w-full h-9 px-3 text-xs tether-input"
                        >
                          <option value="all">All Sources</option>
                          {sources.map(source => (
                            <option key={source} value={source}>{source}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Min Score</label>
                        <input
                          type="number"
                          min="0"
                          max="10"
                          value={filters.minScore}
                          onChange={(e) => setFilters({ ...filters, minScore: parseInt(e.target.value, 10) || 0 })}
                          className="w-full h-9 px-3 text-xs tether-input"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                      <strong className="text-slate-900 dark:text-white">{filteredLeads.length}</strong> unique addresses match · {matches.length - filteredLeads.length} duplicates excluded
                    </p>
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer">Review recipients</summary>
                      <ul className="mt-2 max-h-32 overflow-auto">
                        {filteredLeads.map(lead => <li key={lead.id}>{lead.name} · {lead.email}</li>)}
                      </ul>
                    </details>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                      Select Template
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {templates.map(template => (
                        <button
                          key={template.id}
                          onClick={() => handleTemplateSelect(template.id)}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            selectedTemplateId === template.id
                              ? 'border-primary-500 bg-primary-50 dark:bg-primary-500/15'
                              : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 bg-slate-50/50 dark:bg-white/[0.02]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{template.name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 capitalize">{template.category}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                        Subject
                      </label>
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Email subject"
                        className="w-full h-9 px-3 text-xs tether-input"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                        Message
                      </label>
                      <textarea
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="Write your email here..."
                        rows={6}
                        className="w-full px-3.5 py-2.5 text-xs font-mono tether-input resize-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {!success && (
              <div className="border-t border-slate-100 dark:border-white/10 px-6 py-4 flex items-center justify-between bg-slate-50/50 dark:bg-white/[0.02]">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {live?'Sending to':'Logging for'} <strong className="text-slate-900 dark:text-white">{filteredLeads.length}</strong> leads
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={close}
                    disabled={isLoading}
                    className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSendBulk}
                    disabled={isLoading || (gmail && !gmail.address) || !subject || !body || filteredLeads.length === 0}
                    className="px-4 py-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <Send size={14} />
                    {isLoading ? 'Processing…' : `${live?'Send to':'Log for'} ${filteredLeads.length}`}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
