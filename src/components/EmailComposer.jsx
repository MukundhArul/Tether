import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, AlertCircle, CheckCircle2 } from 'lucide-react';
import GmailConnection from './GmailConnection';
import { useEmail } from '../context/EmailContext';

function splitLeadName(lead) {
  const full = (lead?.name || '').trim();
  const parts = full.split(/\s+/);
  return {
    firstName: lead?.firstName || parts[0] || 'there',
    lastName: lead?.lastName || parts.slice(1).join(' ') || '',
    fullName: full || `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() || 'Lead',
  };
}

function interpolateTemplate(text, leadData) {
  if (!text || !leadData) return '';
  const { firstName, lastName } = splitLeadName(leadData);
  return text
    .replace(/{firstName}/g, firstName)
    .replace(/{lastName}/g, lastName)
    .replace(/{email}/g, leadData.email || '')
    .replace(/{phone}/g, leadData.phone || '')
    .replace(/{company}/g, leadData.companyName || leadData.company || '')
    .replace(/{service}/g, leadData.serviceType || leadData.source || 'our service');
}

export default function EmailComposer({ lead, initialLead, isOpen, onClose, onSent }) {
  const leadData = lead || initialLead;
  const { templates, live, gmail, sendEmail, getTemplate } = useEmail();
  const [mode, setMode] = useState('quick');
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentSuccess, setSentSuccess] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState('log');

  const selectedTemplate = selectedTemplateId ? getTemplate(selectedTemplateId) : null;

  const replaceVariables = (text) => interpolateTemplate(text, leadData);

  useEffect(() => {
    if (selectedTemplate) {
      setSubject(interpolateTemplate(selectedTemplate.subject, leadData));
      setBody(interpolateTemplate(selectedTemplate.body, leadData));
    }
  }, [selectedTemplate, leadData]);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setSentSuccess(false);
    }
  }, [isOpen]);

  const handleSend = async () => {
    if (!subject.trim() || !body.trim()) {
      setError('Subject and body are required');
      return;
    }
    if (!leadData.email) {
      setError('Lead email address is required');
      return;
    }

    setError('');
    setIsLoading(true);
    try {
      const { fullName } = splitLeadName(leadData);
      const emailData = {
        leadId: leadData.id,
        to: leadData.email,
        subject: replaceVariables(subject),
        body: replaceVariables(body),
        templateId: selectedTemplateId,
        leadName: fullName,
        fromTrackingId: `${Date.now()}-${Math.random()}`
      };

      const result = await sendEmail(emailData);
      setDeliveryMode(result?.deliveryMode || 'log');
      setSentSuccess(true);
      if (onSent) onSent(emailData);

      setTimeout(() => {
        setSentSuccess(false);
        onClose();
      }, 1100);
    } catch (err) {
      setError(err.message || 'Failed to send email');
    } finally {
      setIsLoading(false);
    }
  };

  const shouldRender = isOpen !== false && leadData;
  const { fullName } = splitLeadName(leadData);

  return (
    <AnimatePresence>
      {shouldRender && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={isLoading ? undefined : onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-slate-950/50 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 60, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="border-b border-slate-100 dark:border-white/10 px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Email {fullName}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{leadData.email || 'No email address on file'}</p>
              </div>
              <button onClick={isLoading ? undefined : onClose} className="p-1.5 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl text-slate-400">
                <X size={18} />
              </button>
            </div>

            {gmail && <div className="mx-6 mt-3"><GmailConnection disabled={isLoading} /></div>}
            <div className="flex border-b border-slate-100 dark:border-white/10 px-6">
              <button
                onClick={() => setMode('quick')}
                className={`flex-1 py-3 text-xs font-semibold border-b-2 transition-colors ${
                  mode === 'quick'
                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Use Template
              </button>
              <button
                onClick={() => setMode('custom')}
                className={`flex-1 py-3 text-xs font-semibold border-b-2 transition-colors ${
                  mode === 'custom'
                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Custom Email
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl flex items-start gap-2">
                  <AlertCircle size={16} className="text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
                </div>
              )}

              {sentSuccess ? (
                <div className="py-12 text-center">
                  <CheckCircle2 size={40} className="mx-auto text-emerald-500 mb-3" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {deliveryMode === 'edge' ? 'Email Accepted' : 'Email Logged'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {deliveryMode === 'edge'
                      ? 'The provider accepted this message.'
                      : 'Recorded only. No message was sent.'}
                  </p>
                </div>
              ) : (
                <>
                  {mode === 'quick' && (
                    <div className="space-y-2.5">
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Select Template
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {templates.map(template => (
                          <button
                            key={template.id}
                            onClick={() => setSelectedTemplateId(template.id)}
                            className={`p-3 rounded-xl border text-left transition-all ${
                              selectedTemplateId === template.id
                                ? 'border-primary-500 bg-primary-50 dark:bg-primary-500/15'
                                : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 bg-slate-50/50 dark:bg-white/[0.02]'
                            }`}
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{template.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{template.category}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(mode === 'custom' || selectedTemplate) && (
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
                          rows={8}
                          className="w-full px-3.5 py-2.5 text-xs font-mono tether-input resize-none"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {!sentSuccess && (
              <div className="border-t border-slate-100 dark:border-white/10 px-6 py-4 flex items-center justify-between gap-2 flex-wrap bg-slate-50/50 dark:bg-white/[0.02]">
                <a
                  href={
                    leadData.email
                      ? `mailto:${encodeURIComponent(leadData.email)}?subject=${encodeURIComponent(replaceVariables(subject))}&body=${encodeURIComponent(replaceVariables(body))}`
                      : undefined
                  }
                  onClick={(e) => { if (!leadData.email) e.preventDefault(); }}
                  className={`px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-white/10 rounded-xl transition-colors ${
                    leadData.email
                      ? 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/5'
                      : 'text-slate-400 opacity-50 cursor-not-allowed'
                  }`}
                >
                  Open in Mail App
                </a>
                <div className="flex items-center gap-2">
                  <button
                    onClick={isLoading ? undefined : onClose}
                    className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-xl hover:bg-white dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSend}
                    disabled={isLoading || (gmail && !gmail.address) || !subject || !body}
                    className="px-4 py-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <Send size={14} />
                    {isLoading ? 'Saving…' : live === false ? 'Log Email' : 'Send Email'}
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
