import NoteSummary from './NoteSummary';
import { workspaceDisplay } from '../lib/workspaceDisplay';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Phone, Mail, Calendar, User, Briefcase, Clock, Edit2, X,
  MessageSquare, AlertCircle, AlertTriangle, Link as LinkIcon,
  Wallet, Plus, Building2, Check, Circle, CheckCircle2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLeads } from '../context/LeadsContext';
import { useEmail } from '../context/EmailContext';
import { useTasks } from '../context/TasksContext';
import { leadFormSchema } from '../lib/leadValidation';
import { getDaysSinceLastActivity, getActivityReminderStatus, getActivityColorClasses } from '../lib/activityUtils';
import { findDuplicateLeads } from '../lib/deduplicationUtils';
import { isValidStatusTransition, getValidNextStatuses, getTransitionHint } from '../lib/statusFlowValidation';
import { getLeadTemplates, saveLeadTemplate, getLeadTemplate } from '../lib/templatesUtils';
import { isSafeHttpUrl, validateOptionalHttpUrl } from '../lib/securityUtils';
import { generateICS } from '../lib/calendarUtils';
import EmailComposer from './EmailComposer';
import EmailHistory from './EmailHistory';
import LostReasonModal from './LostReasonModal';

const PIPELINE_STAGES = ['New', 'Contacted', 'Demo/Help Scheduled', 'Negotiating', 'Bought', 'Lost'];

function LeadDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { leads, isLoading, updateLeadStatus, updateLead, addLeadNote, archiveLead, restoreLead, deleteLead } = useLeads();
  const { tasks, addTask, updateTask, canEditTask } = useTasks();
  const { getLeadEmailHistory } = useEmail();

  const lead = leads.find((l) => l.id === Number(id));
  const leadTasks = tasks ? tasks.filter(t => t.leadId === lead?.id) : [];
  const { user, currentOrg, orgRole, orgMembers = [] } = useAuth() || {};
  const scope = user?.id+':'+currentOrg?.id;
  const userId = user?.id;
  const {money,currency,stageName} = workspaceDisplay(currentOrg);

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('activity');
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [showStatusWarning, setShowStatusWarning] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showLostModal, setShowLostModal] = useState(false);
  const [invoiceUrlInput, setInvoiceUrlInput] = useState('');
  const [invoiceUrlError, setInvoiceUrlError] = useState('');
  const [pendingFormData, setPendingFormData] = useState(null);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [duplicates, setDuplicates] = useState([]);
  const [noteText, setNoteText] = useState('');
  const [noteError, setNoteError] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [templates, setTemplates] = useState([]);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [showEmailComposer, setShowEmailComposer] = useState(false);

  const { register, handleSubmit, reset, getValues, formState: { errors } } = useForm({
    resolver: zodResolver(leadFormSchema),
    defaultValues: lead ? {
      name: lead.name,
      phone: lead.phone,
      email: lead.email || '',
      source: lead.source,
      serviceType: lead.serviceType || '',
      companyName: lead.companyName || '',
      revenue: lead.revenue ? String(lead.revenue) : '',
      assignedTo: lead.assigneeId || 'Unassigned',
    } : undefined,
  });

  useEffect(() => {
    setTemplates(getLeadTemplates(scope));
  }, [lead,scope]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && showEditModal) {
        setShowEditModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showEditModal]);

  if (isLoading) return <p role="status">Loading lead…</p>;
  if (!lead) {
    return (
      <div className="tether-panel py-16 text-center max-w-md mx-auto mt-8">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Lead not found</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">It may have been deleted or belongs to another workspace.</p>
        <button
          onClick={() => navigate('/leads')}
          className="mt-4 px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700"
        >
          Back to Leads
        </button>
      </div>
    );
  }

  const isOwner = lead.assigneeId === userId || lead.user_id === userId || ['owner', 'admin'].includes(orgRole);
  const emailHistory = getLeadEmailHistory(lead.id);
  const score = lead.leadScore ?? 5;

  const onEditSubmit = async (data) => {
    const { hasDuplicate, duplicates: foundDuplicates } = findDuplicateLeads(leads, data.email, data.phone, lead.id);
    if (hasDuplicate && foundDuplicates.length > 0) {
      setDuplicates(foundDuplicates);
      setPendingFormData(data);
      setShowDuplicateWarning(true);
      return;
    }
    if (!await updateLead(lead.id, data)) return;
    setShowEditModal(false);
  };

  const handleProceedDespiteDuplicate = async () => {
    if (pendingFormData) {
      if (!await updateLead(lead.id, pendingFormData)) return;
      setShowDuplicateWarning(false);
      setPendingFormData(null);
      setShowEditModal(false);
    }
  };

  const handleOpenEdit = () => {
    reset({
      name: lead.name,
      phone: lead.phone,
      email: lead.email || '',
      source: lead.source,
      serviceType: lead.serviceType || '',
      companyName: lead.companyName || '',
      revenue: lead.revenue ? String(lead.revenue) : '',
      assignedTo: lead.assigneeId || 'Unassigned',
    });
    setShowEditModal(true);
  };

  const handleToggleArchive = () => {
    if (lead.archived) {
      restoreLead(lead.id);
      return;
    }
    archiveLead(lead.id);
    setShowEditModal(false);
  };

  const handleDeleteLead = async () => {
    if (!window.confirm('Delete this lead permanently? This cannot be undone.')) return;
    if (!await deleteLead(lead.id)) return;
    navigate('/leads');
  };

  const handleTemplateSelect = (templateId) => {
    const template = getLeadTemplate(templateId,scope);
    if (template) {
      setSelectedTemplate(templateId);
      reset({
        ...getValues(),
        source: template.data.source,
        serviceType: template.data.serviceType,
        companyName: template.data.companyName,
      });
    }
  };

  const handleSaveAsTemplate = () => {
    if (templateName.trim()) {
      saveLeadTemplate(templateName, {
        source: lead.source,
        serviceType: lead.serviceType,
        companyName: lead.companyName,
      },scope);
      setTemplates(getLeadTemplates(scope));
      setTemplateName('');
      setShowSaveTemplate(false);
    }
  };

  const handleStatusChange = (newStatus) => {
    if (newStatus === lead.status || !isOwner) return;
    const validation = isValidStatusTransition(lead.status, newStatus);

    if (!validation.isValid) {
      setPendingStatusChange(newStatus);
      setShowStatusWarning(true);
      return;
    }

    if (newStatus === 'Bought' && lead.status !== 'Bought') {
      setPendingStatusChange('Bought');
      setShowInvoiceModal(true);
      return;
    }

    if (newStatus === 'Lost' && lead.status !== 'Lost') {
      setPendingStatusChange('Lost');
      setShowLostModal(true);
      return;
    }

    updateLeadStatus(lead.id, newStatus);
  };

  const handleProceedWithStatusChange = async () => {
    if (pendingStatusChange) {
      if (pendingStatusChange === 'Bought' && lead.status !== 'Bought') {
        setShowStatusWarning(false);
        setShowInvoiceModal(true);
        return;
      }
      if (pendingStatusChange === 'Lost' && lead.status !== 'Lost') {
        setShowStatusWarning(false);
        setShowLostModal(true);
        return;
      }
      if (!await updateLeadStatus(lead.id, pendingStatusChange)) return;
      setShowStatusWarning(false);
      setPendingStatusChange(null);
    }
  };

  const handleInvoiceSubmit = async (e) => {
    e.preventDefault();
    const validation = validateOptionalHttpUrl(invoiceUrlInput);
    if (!validation.valid) {
      setInvoiceUrlError(validation.error);
      return;
    }
    if (pendingStatusChange === 'Bought') {
      if (!await updateLeadStatus(lead.id, 'Bought', validation.url)) return;
      setShowInvoiceModal(false);
      setPendingStatusChange(null);
      setInvoiceUrlInput('');
      setInvoiceUrlError('');
    }
  };

  const handleAddNote = async () => {
    const createdNote = await addLeadNote(lead.id, noteText);
    if (!createdNote) {
      setNoteError('Enter a note before saving.');
      return;
    }
    setNoteText('');
    setNoteError('');
  };

  const handleQuickAddTask = async (e) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const saved = await addTask({
      title: newTaskTitle.trim(),
      priority: 'medium',
      leadId: lead.id,
      status: 'todo',
    });
    if (saved) setNewTaskTitle('');
  };

  const toggleTaskStatus = async (task) => {
    if (!canEditTask(task)) return;
    const nextStatus = task.status === 'completed' ? 'todo' : 'completed';
    await updateTask(task.id, { status: nextStatus });
  };

  const getStatusStyle = (status) => {
    const styles = {
      New: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
      Contacted: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
      'Demo/Help Scheduled': 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
      Negotiating: 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
      Bought: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
      Lost: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
    };
    return styles[status] || styles.Lost;
  };

  const currentStageIndex = PIPELINE_STAGES.indexOf(lead.status);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-4"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          onClick={() => navigate('/leads')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          Back to Leads
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleToggleArchive}
            disabled={!isOwner}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              lead.archived
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25'
            }`}
          >
            {lead.archived ? 'Restore Lead' : 'Archive'}
          </button>

          {lead.archived && (lead.user_id === userId || ['admin','owner'].includes(orgRole)) && (
            <button
              onClick={handleDeleteLead}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors"
            >
              Delete Permanently
            </button>
          )}

          <button
            onClick={handleOpenEdit}
            disabled={lead.archived || !isOwner}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080808] text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Edit2 size={13} />
            Edit
          </button>

          {lead.phone && (
            <a
              href={`tel:${lead.phone}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 transition-colors shadow-sm shadow-primary-500/20"
            >
              <Phone size={13} />
              Call
            </a>
          )}
        </div>
      </div>

      {lead.archived && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          This lead is archived. Restore it to return it to the active pipeline.
        </div>
      )}

      {/* Interactive Stage Stepper */}
      <div className="tether-panel p-2.5 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-[640px]">
          {PIPELINE_STAGES.map((stage, idx) => {
            const isActive = lead.status === stage;
            const isPast = lead.status !== 'Lost' && stage !== 'Lost' && currentStageIndex > idx;
            return (
              <button
                key={stage}
                type="button"
                disabled={!isOwner || lead.archived}
                onClick={() => handleStatusChange(stage)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all border ${
                  isActive
                    ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                    : isPast
                    ? 'bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 border-primary-200/70 dark:border-primary-500/20 hover:bg-primary-100 dark:hover:bg-primary-500/25'
                    : 'bg-slate-50/70 dark:bg-white/[0.02] text-slate-600 dark:text-slate-400 border-slate-200/70 dark:border-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                } disabled:opacity-60 disabled:cursor-not-allowed`}
              >
                {isPast && <Check size={12} />}
                <span className="truncate">{stageName(stage,stage === 'Demo/Help Scheduled' ? 'Demo' : stage)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Attio-style Two-Pane Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sticky Dossier (4 cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-16 space-y-4">
          <div className="tether-panel p-5 space-y-5">
            {/* Lead Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                  {lead.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h1 className="text-base font-bold text-slate-900 dark:text-white truncate">{lead.name}</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {lead.companyName || 'No company'}
                  </p>
                </div>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold flex-shrink-0 ${getStatusStyle(lead.status)}`}>
                {stageName(lead.status)}
              </span>
            </div>

            {/* Lead Score Bar */}
            <div className="p-3 rounded-lg bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06]">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="font-semibold uppercase tracking-wider text-slate-400">Lead Score</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">{score} / 10</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    score >= 8 ? 'bg-emerald-500' : score >= 6 ? 'bg-primary-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.min(100, score * 10)}%` }}
                />
              </div>
            </div>

            {/* Structured Dossier Fields */}
            <div className="space-y-2.5 text-xs">
              <DossierRow icon={Phone} label="Phone" value={lead.phone || '—'} mono />
              <DossierRow icon={Mail} label="Email" value={lead.email || '—'} />
              <DossierRow icon={Briefcase} label="Service" value={lead.serviceType || '—'} />
              <DossierRow icon={Building2} label="Source" value={lead.source || '—'} />
              <DossierRow
                icon={Wallet}
                label="Deal Value"
                value={lead.revenue > 0 ? money(lead.revenue) : 'Not set'}
                mono
              />
              <DossierRow icon={User} label="Owner" value={lead.assignedTo || 'Unassigned'} />
              <DossierRow icon={Calendar} label="Added" value={lead.dateAdded || '—'} mono />
              {lead.status === 'Lost' && lead.lostReason && (
                <DossierRow icon={AlertCircle} label="Lost Reason" value={lead.lostReason} />
              )}
              {isSafeHttpUrl(lead.invoiceUrl) && (
                <DossierRow
                  icon={LinkIcon}
                  label="Invoice"
                  value={
                    <a
                      href={lead.invoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-600 dark:text-primary-400 hover:underline font-semibold"
                    >
                      Open Invoice
                    </a>
                  }
                />
              )}
            </div>

            {/* Quick Actions */}
            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.06] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowEmailComposer(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 text-xs font-semibold hover:bg-primary-100 dark:hover:bg-primary-500/25 transition-colors"
              >
                <Mail size={13} />
                Compose
              </button>
              <button
                type="button"
                onClick={() => generateICS(lead, new Date(Date.now() + 86400000))}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
              >
                <Calendar size={13} />
                .ICS Invite
              </button>
              <a
                href={'https://calendar.google.com/calendar/render?'+new URLSearchParams({
                  action:'TEMPLATE',text:'Meeting with '+lead.name,...(lead.email ? {add:lead.email} : {}),
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
              >
                Google Calendar
              </a>
              {lead.email && (
                <a
                  href={`https://mail.google.com/mail/?compose=new&to=${encodeURIComponent(lead.email)}&subject=${encodeURIComponent(`Regarding: ${lead.name} - ${lead.serviceType}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
                >
                  Gmail
                </a>
              )}
            </div>
          </div>

          {/* Activity Reminder if stale */}
          {lead.timeline && lead.timeline.length > 0 && (() => {
            const daysSince = getDaysSinceLastActivity(lead.timeline);
            const reminderStatus = getActivityReminderStatus(daysSince);
            const colorClasses = getActivityColorClasses(reminderStatus.color);
            if (reminderStatus.status !== 'hot') {
              return (
                <div className={`rounded-xl border ${colorClasses.border} ${colorClasses.bg} p-4 flex items-start gap-3`}>
                  <AlertCircle size={16} className={`${colorClasses.text} flex-shrink-0 mt-0.5`} />
                  <div>
                    <p className={`text-xs font-semibold ${colorClasses.text}`}>Follow-Up Reminder</p>
                    <p className={`text-xs mt-0.5 ${colorClasses.text}`}>{reminderStatus.label}</p>
                  </div>
                </div>
              );
            }
            return null;
          })()}
        </aside>

        {/* Right Tabbed Workspace (8 cols) */}
        <section className="lg:col-span-8 tether-panel overflow-hidden">
          <div className="px-5 pt-3 border-b border-slate-100 dark:border-white/[0.08] flex items-center gap-1 overflow-x-auto">
            {[
              { id: 'activity', label: 'Notes & Timeline', count: (lead.notes || []).length + (lead.timeline || []).length },
              { id: 'tasks', label: 'Tasks', count: leadTasks.length },
              { id: 'emails', label: 'Email History', count: emailHistory.length },
            ].map((tab) => {
              const active = activeWorkspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveWorkspaceTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                    active
                      ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-5">
            {activeWorkspaceTab === 'activity' && (
              <div className="space-y-6">
                <NoteSummary key={lead.id + "-" + lead.notes.length} notes={lead.notes} />
                {/* Note Composer */}
                <div className="space-y-2.5 pb-5 border-b border-slate-100 dark:border-white/[0.06]">
                  <label className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageSquare size={14} className="text-primary-500" />
                    Add Note
                  </label>
                  <textarea
                    id="lead-note-composer"
                    value={noteText}
                    onChange={(e) => {
                      setNoteText(e.target.value);
                      if (noteError) setNoteError('');
                    }}
                    rows={3}
                    placeholder="Log a call summary, customer objection, or next step..."
                    disabled={!isOwner}
                    className="w-full px-3.5 py-2.5 text-xs tether-input resize-none"
                  />
                  {noteError && <p className="text-xs text-rose-500">{noteError}</p>}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddNote}
                      disabled={!isOwner}
                      className="px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 transition-colors disabled:opacity-50"
                    >
                      Save Note
                    </button>
                  </div>
                </div>

                {/* Saved Notes */}
                {(lead.notes || []).length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Notes ({lead.notes.length})
                    </h4>
                    <div className="space-y-2">
                      {lead.notes.map((note) => (
                        <div
                          key={note.id}
                          className="rounded-lg border border-slate-200/70 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.03] p-3.5"
                        >
                          <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                            {note.text}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 mt-2">{note.date}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timeline */}
                <div className="space-y-3">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Clock size={12} />
                    Activity Timeline
                  </h4>
                  <div className="space-y-3">
                    {(lead.timeline || []).map((event, index) => (
                      <div key={index} className="relative pl-6">
                        {index < lead.timeline.length - 1 && (
                          <div className="absolute left-[7px] top-5 bottom-0 w-px bg-slate-200 dark:bg-white/10" />
                        )}
                        <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 border-primary-300 dark:border-primary-500/50 bg-white dark:bg-[#080808] flex items-center justify-center">
                          <div className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                        </div>
                        <div className="pb-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{event.action}</p>
                            {event.duration && (
                              <span className="text-[10px] font-mono font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded-full">
                                {event.duration}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{event.note}</p>
                          <p className="text-[11px] font-mono text-slate-400 mt-1">{event.date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeWorkspaceTab === 'tasks' && (
              <div className="space-y-4">
                <form onSubmit={handleQuickAddTask} className="flex gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add a follow-up task for this lead..."
                    className="flex-1 h-9 px-3.5 text-xs tether-input"
                  />
                  <button
                    type="submit"
                    disabled={!newTaskTitle.trim()}
                    className="px-3.5 h-9 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 disabled:opacity-40 inline-flex items-center gap-1.5"
                  >
                    <Plus size={14} />
                    Add Task
                  </button>
                </form>

                {leadTasks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 px-4 py-10 text-center text-xs text-slate-400">
                    No tasks linked to this lead yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {leadTasks.map((task) => {
                      const done = task.status === 'completed';
                      return (
                        <div
                          key={task.id}
                          className="rounded-lg border border-slate-200/70 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.03] p-3.5 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => toggleTaskStatus(task)}
                            className="flex items-center gap-3 text-left min-w-0 flex-1"
                          >
                            {done ? (
                              <CheckCircle2 size={16} className="text-emerald-500 flex-shrink-0" />
                            ) : (
                              <Circle size={16} className="text-slate-400 hover:text-primary-500 flex-shrink-0" />
                            )}
                            <span className={`text-xs font-medium truncate ${done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                              {task.title}
                            </span>
                          </button>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase flex-shrink-0 ${
                            task.priority === 'high' ? 'text-rose-600 bg-rose-50 dark:bg-rose-500/15' :
                            task.priority === 'medium' ? 'text-amber-600 bg-amber-50 dark:bg-amber-500/15' :
                            'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15'
                          }`}>
                            {task.priority}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeWorkspaceTab === 'emails' && <EmailHistory leadId={lead.id} />}
          </div>
        </section>
      </div>

      {/* Email Composer */}
      <EmailComposer
        isOpen={showEmailComposer}
        onClose={() => setShowEmailComposer(false)}
        initialLead={lead}
      />

      {/* Status Transition Warning Modal */}
      <AnimatePresence>
        {showStatusWarning && pendingStatusChange && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-orange-300 dark:border-orange-500/30 shadow-2xl w-full max-w-sm p-5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="text-orange-500 flex-shrink-0 mt-0.5" size={20} />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Skip Pipeline Stage?</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {stageName(lead.status)} → {pendingStatusChange}
                  </p>
                </div>
              </div>
              <div className="bg-orange-50 dark:bg-orange-500/10 p-3 rounded-xl border border-orange-200/70 dark:border-orange-500/20 text-xs text-orange-800 dark:text-orange-200">
                {getTransitionHint(lead.status, pendingStatusChange) || `Standard next stages: ${getValidNextStatuses(lead.status).join(', ')}`}
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => { setShowStatusWarning(false); setPendingStatusChange(null); }}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  onClick={handleProceedWithStatusChange}
                  className="flex-1 px-3 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
                >
                  Move Anyway
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {showEditModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-40 flex items-center justify-center p-4"
            onClick={() => setShowEditModal(false)}
          >
            <AnimatePresence>
              {showDuplicateWarning && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    onClick={(e) => e.stopPropagation()}
                    className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-amber-300 dark:border-amber-500/40 shadow-2xl w-full max-w-sm p-5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="text-amber-500 flex-shrink-0 mt-0.5" size={20} />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Duplicate Lead Found</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Matches existing lead(s):</p>
                      </div>
                    </div>
                    <div className="space-y-2 bg-amber-50 dark:bg-amber-500/10 p-3 rounded-xl border border-amber-200/70 dark:border-amber-500/20">
                      {duplicates.map((dup, idx) => (
                        <div key={idx} className="text-xs">
                          <p className="font-semibold text-amber-900 dark:text-amber-200">{dup.lead.name}</p>
                          <p className="text-amber-700 dark:text-amber-300">
                            {dup.matchType === 'email' ? dup.lead.email : dup.lead.phone}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => { setShowDuplicateWarning(false); setPendingFormData(null); }}
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium"
                      >
                        Go Back
                      </button>
                      <button
                        type="button"
                        onClick={handleProceedDespiteDuplicate}
                        className="flex-1 px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                      >
                        Proceed Anyway
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl max-w-md w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Edit Lead</h2>
                <button onClick={() => setShowEditModal(false)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg text-slate-400">
                  <X size={16} />
                </button>
              </div>

              {templates.length > 0 && (
                <div className="pb-3 border-b border-slate-100 dark:border-white/10">
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Load Template
                  </label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => handleTemplateSelect(e.target.value)}
                    className="w-full h-9 px-3 text-xs tether-input"
                  >
                    <option value="">-- Select a template --</option>
                    {templates.map((template) => (
                      <option key={template.id} value={template.id}>{template.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <form onSubmit={handleSubmit(onEditSubmit)} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Name</label>
                  <input {...register('name')} type="text" className="w-full h-9 px-3 text-xs tether-input" />
                  {errors.name && <p className="text-[11px] text-rose-500 mt-1">{errors.name.message}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Phone</label>
                    <input {...register('phone')} type="text" className="w-full h-9 px-3 text-xs tether-input" />
                    {errors.phone && <p className="text-[11px] text-rose-500 mt-1">{errors.phone.message}</p>}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Email</label>
                    <input {...register('email')} type="email" className="w-full h-9 px-3 text-xs tether-input" />
                    {errors.email && <p className="text-[11px] text-rose-500 mt-1">{errors.email.message}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Source</label>
                    <select {...register('source')} className="w-full h-9 px-3 text-xs tether-input">
                      <option>Website</option>
                      <option>Facebook</option>
                      <option>Google Ads</option>
                      <option>Twitter</option>
                      <option>Walk-in</option>
                      <option>Referral</option>
                      <option>LinkedIn</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Service Type</label>
                    <select {...register('serviceType')} className="w-full h-9 px-3 text-xs tether-input">
                      <option>Cheque Manager</option>
                      <option>GST Invoice Manager</option>
                      <option>Freelancing</option>
                      <option>Not specified</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Company Name</label>
                  <input {...register('companyName')} type="text" className="w-full h-9 px-3 text-xs tether-input" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Deal Value ({currency})</label>
                    <input {...register('revenue')} type="number" min="0" placeholder="0" className="w-full h-9 px-3 text-xs tether-input" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Owner</label>
                    <select {...register('assignedTo')} className="w-full h-9 px-3 text-xs tether-input">
                      <option value="Unassigned">Unassigned</option>
                      {orgMembers.map((member) => (
                        <option key={member.userId} value={member.userId}>
                          {member.displayName} ({member.role})
                        </option>
                      ))}

                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setShowSaveTemplate(true)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    Save Template
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEditModal(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700"
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              </form>

              <AnimatePresence>
                {showSaveTemplate && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
                    onClick={() => setShowSaveTemplate(false)}
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      onClick={(e) => e.stopPropagation()}
                      className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-xs p-5 space-y-3"
                    >
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Save as Template</h3>
                      <input
                        type="text"
                        placeholder="e.g., Website Lead - GST"
                        value={templateName}
                        onChange={(e) => setTemplateName(e.target.value)}
                        className="w-full h-9 px-3 text-xs tether-input"
                      />
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowSaveTemplate(false)}
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveAsTemplate}
                          disabled={!templateName.trim()}
                          className="flex-1 px-3 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold disabled:opacity-40"
                        >
                          Save
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invoice Modal */}
      <AnimatePresence>
        {showInvoiceModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-[#0a0a0a] rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-white/10 p-6"
            >
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">Deal Won</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
                You are moving <strong className="text-slate-800 dark:text-slate-200">{lead.name}</strong> to Bought. Optionally attach an invoice link.
              </p>
              <form onSubmit={handleInvoiceSubmit}>
                <div className="mb-5">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Invoice URL (Optional)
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
                    onClick={() => {
                      setShowInvoiceModal(false);
                      setPendingStatusChange(null);
                      setInvoiceUrlInput('');
                      setInvoiceUrlError('');
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg shadow-sm"
                  >
                    Mark as Bought
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <LostReasonModal
        lead={lead}
        isOpen={showLostModal}
        onClose={() => {
          setShowLostModal(false);
          setPendingStatusChange(null);
        }}
        onConfirm={async (reason) => {
          if (!await updateLeadStatus(lead.id, 'Lost', null, reason)) return;
          setShowLostModal(false);
          setPendingStatusChange(null);
        }}
      />
    </motion.div>
  );
}

function DossierRow({ icon: Icon, label, value, mono = false }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100/80 dark:border-white/[0.05] last:border-0">
      <span className="flex items-center gap-2 text-slate-400 flex-shrink-0">
        <Icon size={13} />
        {label}
      </span>
      <span className={`text-slate-800 dark:text-slate-200 font-medium truncate text-right ${mono ? 'font-mono' : ''}`}>
        {value}
      </span>
    </div>
  );
}

export default LeadDetails;
