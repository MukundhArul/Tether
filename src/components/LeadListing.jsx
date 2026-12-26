import { workspaceDisplay } from '../lib/workspaceDisplay';
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Filter, Phone, Calendar, ArrowUpDown, ChevronDown, X,
  ArchiveRestore, Trash2, CheckSquare, Square, Upload, Download,
  AlertCircle, CheckCircle, AlertTriangle, Mail, Plus, Users,
  ArrowUpRight, Building2, MessageSquare, Bookmark
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLeads } from '../context/LeadsContext';
import { useTheme } from '../context/ThemeContext';
import { parseCSV, generateCSVTemplate } from '../lib/csvParser';
import { getDaysSinceLastActivity, getActivityReminderStatus } from '../lib/activityUtils';
import BulkEmailSender from './BulkEmailSender';
import AddLeadModal from './AddLeadModal';
import LostReasonModal from './LostReasonModal';

const STAGE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'New', label: 'New' },
  { id: 'Contacted', label: 'Contacted' },
  { id: 'Demo/Help Scheduled', label: 'Demo' },
  { id: 'Negotiating', label: 'Negotiating' },
  { id: 'Bought', label: 'Bought' },
  { id: 'Lost', label: 'Lost' },
];

function LeadListing() {
  const navigate = useNavigate();
  const { user, currentOrg, orgMembers = [] } = useAuth() || {};
  const {money,stageName} = workspaceDisplay(currentOrg);
  const savedViewsKey = `tether-crm:saved-views:${user?.id}:${currentOrg?.id || 'local'}`;
  const {
    leads, addLead, updateLeadStatus, addLeadNote,
    restoreLead, deleteLead, bulkUpdateStatus, bulkArchiveLeads,
    bulkDeleteLeads, bulkImportLeads
  } = useLeads();
  const { compactMode, rowsPerPage } = useTheme();
  const pageSize = Math.max(1, Number(rowsPerPage) || 10);
  const [currentPage, setCurrentPage] = useState(1);

  const searchInputRef = useRef(null);
  const [viewMode, setViewMode] = useState('active');
  const [activeStageTab, setActiveStageTab] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSources, setSelectedSources] = useState([]);
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [focus,setFocus] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [showSourceFilter, setShowSourceFilter] = useState(false);
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState([]);
  const [showBulkStatusMenu, setShowBulkStatusMenu] = useState(false);
  const [importMessage, setImportMessage] = useState(null);
  const [showImportPreview, setShowImportPreview] = useState(false);
  const [importPreviewData, setImportPreviewData] = useState(null);
  const [showBulkEmailSender, setShowBulkEmailSender] = useState(false);
  const [showAddLead, setShowAddLead] = useState(false);
  const [peekLeadId, setPeekLeadId] = useState(null);
  const [peekNote, setPeekNote] = useState('');
  const [lostModalTarget, setLostModalTarget] = useState(null);
  const [savedViews, setSavedViews] = useState(() => {
    try {
      const raw = window.localStorage.getItem(`tether-crm:saved-views:${currentOrg?.id || 'local'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [activeViewId, setActiveViewId] = useState(null);
  const [showSaveViewForm, setShowSaveViewForm] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(savedViewsKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setSavedViews(Array.isArray(parsed) ? parsed : []);
    } catch {
      setSavedViews([]);
    }
    setActiveViewId(null);
  }, [savedViewsKey]);

  const persistSavedViews = (nextViews) => {
    setSavedViews(nextViews);
    try {
      window.localStorage.setItem(savedViewsKey, JSON.stringify(nextViews));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSaveView = (e) => {
    e.preventDefault();
    const name = newViewName.trim();
    if (!name) return;
    const view = {
      id: `${Date.now()}`,
      name,
      activeStageTab,
      selectedSources,
      ownerFilter,
      focus,
      dateRange,
      sortBy,
      searchTerm,
    };
    persistSavedViews([view, ...savedViews]);
    setActiveViewId(view.id);
    setNewViewName('');
    setShowSaveViewForm(false);
  };

  const applySavedView = (view) => {
    setViewMode('active');
    setActiveStageTab(view.activeStageTab || 'all');
    setSelectedSources(Array.isArray(view.selectedSources) ? view.selectedSources : []);
    setFocus(view.focus || 'all');
    setOwnerFilter(view.ownerFilter || 'all');
    setDateRange(view.dateRange || { start: '', end: '' });
    setSortBy(view.sortBy || 'recent');
    setSearchTerm(view.searchTerm || '');
    setActiveViewId(view.id);
  };

  const removeSavedView = (viewId) => {
    const next = savedViews.filter((v) => v.id !== viewId);
    persistSavedViews(next);
    if (activeViewId === viewId) setActiveViewId(null);
  };

  const activeLeads = leads.filter(lead => !lead.archived);
  const archivedLeads = leads.filter(lead => lead.archived);
  const visibleLeads = viewMode === 'active' ? activeLeads : archivedLeads;
  const sources = ['Website', 'Facebook', 'Google Ads', 'Twitter', 'Walk-in', 'Referral', 'LinkedIn'];
  const statuses = ['New', 'Contacted', 'Demo/Help Scheduled', 'Negotiating', 'Bought', 'Lost'];

  const parseDate = (lead) => {
    if (lead.createdAt) {
      const createdAt = new Date(lead.createdAt).getTime();
      if (!Number.isNaN(createdAt)) return createdAt;
    }
    const sanitizedDate = String(lead.dateAdded || '').replace(',', '');
    const parsedDate = new Date(sanitizedDate).getTime();
    return Number.isNaN(parsedDate) ? 0 : parsedDate;
  };

  const filteredLeads = visibleLeads.filter(lead => {
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch = !q ||
      (lead.name || '').toLowerCase().includes(q) ||
      (lead.email || '').toLowerCase().includes(q) ||
      (lead.phone || '').toLowerCase().includes(q) ||
      (lead.companyName || '').toLowerCase().includes(q);

    if (viewMode === 'archived') return matchesSearch;

    if (focus === 'idle' && (['Bought','Lost'].includes(lead.status) || getDaysSinceLastActivity(lead.timeline)<7)) return false;
    if (focus === 'high' && !(lead.leadScore>=8)) return false;
    if (focus === 'open' && ['Bought','Lost'].includes(lead.status)) return false;
    const matchesStatus = activeStageTab === 'all' || lead.status === activeStageTab;
    const matchesSource = selectedSources.length === 0 || selectedSources.includes(lead.source);
    const matchesOwner =
      ownerFilter === 'all'
        ? true
        : ownerFilter === 'mine'
        ? lead.assigneeId === user?.id
        : (lead.assigneeId || 'Unassigned') === ownerFilter;

    let matchesDate = true;
    if (dateRange.start || dateRange.end) {
      const leadDate = parseDate(lead);
      if (dateRange.start) {
        matchesDate = matchesDate && leadDate >= new Date(dateRange.start+'T00:00:00').getTime();
      }
      if (dateRange.end) {
        const endDate = new Date(dateRange.end+'T00:00:00');
        endDate.setHours(23, 59, 59, 999);
        matchesDate = matchesDate && leadDate <= endDate.getTime();
      }
    }

    return matchesSearch && matchesStatus && matchesSource && matchesOwner && matchesDate;
  });

  const sortedLeads = [...filteredLeads].sort((a, b) => {
    switch (sortBy) {
      case 'name-asc':
        return (a.name || '').localeCompare(b.name || '');
      case 'name-desc':
        return (b.name || '').localeCompare(a.name || '');
      case 'revenue-desc':
        return (Number(b.revenue) || 0) - (Number(a.revenue) || 0);
      case 'recent':
      default:
        return parseDate(b) - parseDate(a);
    }
  });

  const totalPages = Math.max(1, Math.ceil(sortedLeads.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLeads = sortedLeads.slice((safePage - 1) * pageSize, safePage * pageSize);

  const peekLead = peekLeadId ? leads.find(l => l.id === peekLeadId) || null : null;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, viewMode, activeStageTab, selectedSources, ownerFilter, focus, dateRange.start, dateRange.end, pageSize]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setShowAddLead(true);
        return;
      }
      if (peekLeadId) {
        if (e.key === 'Escape') {
          setPeekLeadId(null);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const activeTag = document.activeElement?.tagName;
          if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
          e.preventDefault();
          const idx = paginatedLeads.findIndex(l => l.id === peekLeadId);
          if (idx !== -1) {
            const nextIdx = e.key === 'ArrowDown'
              ? Math.min(paginatedLeads.length - 1, idx + 1)
              : Math.max(0, idx - 1);
            setPeekLeadId(paginatedLeads[nextIdx].id);
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [peekLeadId, paginatedLeads]);

  const toggleSourceFilter = (source) => {
    setSelectedSources(prev => prev.includes(source) ? prev.filter(s => s !== source) : [...prev, source]);
  };

  const clearFilters = () => {
    setActiveStageTab('all');
    setSelectedSources([]);
    setOwnerFilter('all'); setFocus('all');
    setDateRange({ start: '', end: '' });
    setSearchTerm('');
    setActiveViewId(null);
  };

  const hasActiveFilters = viewMode === 'active' && (focus !== 'all' || activeStageTab !== 'all' || selectedSources.length > 0 || ownerFilter !== 'all' || dateRange.start || dateRange.end || searchTerm);

  const getStatusStyle = (status) => {
    const styles = {
      New: 'bg-blue-50 text-blue-700 border-blue-200/70 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/20',
      Contacted: 'bg-violet-50 text-violet-700 border-violet-200/70 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/20',
      'Demo/Help Scheduled': 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/20',
      Negotiating: 'bg-orange-50 text-orange-700 border-orange-200/70 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/20',
      Bought: 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/20',
      Lost: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/10',
    };
    return styles[status] || styles.Lost;
  };

  const getSourceDot = (source) => {
    const styles = {
      Facebook: 'bg-blue-500',
      'Google Ads': 'bg-rose-500',
      Website: 'bg-emerald-500',
      Twitter: 'bg-sky-400',
      Referral: 'bg-violet-500',
      'Walk-in': 'bg-amber-500',
      LinkedIn: 'bg-indigo-500',
    };
    return styles[source] || 'bg-slate-400';
  };

  const toggleLeadSelection = (leadId) => {
    setSelectedLeadIds(prev => prev.includes(leadId) ? prev.filter(id => id !== leadId) : [...prev, leadId]);
  };

  const toggleSelectAll = () => {
    if (selectedLeadIds.length === sortedLeads.length) {
      setSelectedLeadIds([]);
    } else {
      setSelectedLeadIds(sortedLeads.map(lead => lead.id));
    }
  };

  const handleBulkStatusChange = async (newStatus) => {
    if (newStatus === 'Lost') {
      setLostModalTarget({bulk:true,name:selectedLeadIds.length+' selected leads'});
    } else setSelectedLeadIds(await bulkUpdateStatus(selectedLeadIds, newStatus));
    setShowBulkStatusMenu(false);
  };

  const handleBulkArchive = async () => {
    if (selectedLeadIds.length === 0) return;
    setSelectedLeadIds(await bulkArchiveLeads(selectedLeadIds));
  };

  const handleBulkDelete = async () => {
    if (selectedLeadIds.length === 0) return;
    if (!window.confirm(`Permanently delete ${selectedLeadIds.length} archived lead(s)? This cannot be undone.`)) return;
    setSelectedLeadIds(await bulkDeleteLeads(selectedLeadIds));
  };

  const handleDelete = (leadId) => {
    if (!window.confirm('Delete this archived lead permanently? This cannot be undone.')) return;
    deleteLead(leadId);
  };

  const handleCSVImport = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const csvContent = e.target?.result;
        const { data: parsed, errors } = parseCSV(csvContent);
        const phones = new Set(leads.map(l=>l.phone?.replace(/\D/g,'')));
        const emails = new Set(leads.map(l=>l.email?.trim().toLowerCase()));
        const data = parsed.filter(row=>{
          const phone=row.phone.replace(/\D/g,'');
          const email=row.email?.toLowerCase();
          if (phones.has(phone) || (email && emails.has(email))) {
            errors.push('Skipped duplicate contact: '+row.name);
            return false;
          }
          phones.add(phone);
          if (email) emails.add(email);
          return true;
        });

        if (errors.length > 0 && data.length === 0) {
          setImportMessage({
            type: 'error',
            title: 'Import Failed',
            message: errors.slice(0, 3).join('\n') + (errors.length > 3 ? '\n...' : ''),
          });
          return;
        }

        setImportPreviewData({ data, errors, file: file.name });
        setShowImportPreview(true);
      } catch (error) {
        setImportMessage({
          type: 'error',
          title: 'Import Error',
          message: error.message || 'Failed to parse CSV file',
        });
      }
    };

    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmImport = async () => {
    if (!importPreviewData) return;
    const importedCount = await bulkImportLeads(importPreviewData.data);
    if (!importedCount) return;
    setImportMessage({
      type: 'success',
      title: 'Import Successful',
      message: `${importedCount} lead(s) imported.${importPreviewData.errors.length > 0 ? ` ${importPreviewData.errors.length} row(s) skipped.` : ''}`,
    });
    setShowImportPreview(false);
    setImportPreviewData(null);
    setTimeout(() => setImportMessage(null), 4000);
  };

  const downloadTemplate = () => {
    const csv = generateCSVTemplate();
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tether-leads-template.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handlePeekNoteSubmit = async (e) => {
    e.preventDefault();
    if (!peekLead || !peekNote.trim()) return;
    if (!await addLeadNote(peekLead.id, peekNote)) return;
    setPeekNote('');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-4"
    >
      {/* Page Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-[-0.02em]">Lead directory</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {filteredLeads.length} of {visibleLeads.length} {viewMode} leads · Select a lead to preview
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {viewMode === 'active' && (
            <>
              <button
                aria-label="Download CSV template"
                onClick={downloadTemplate}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080808] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <Download size={13} />
                <span className="hidden sm:inline">Template</span>
              </button>
              <button
                aria-label="Import CSV"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080808] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <Upload size={13} />
                <span className="hidden sm:inline">Import CSV</span>
              </button>
              <input ref={fileInputRef} type="file" accept=".csv" onChange={handleCSVImport} className="hidden" />
              <button
                onClick={() => setShowAddLead(true)}
                className="px-3.5 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors shadow-sm shadow-primary-500/20 flex items-center gap-1.5"
              >
                <Plus size={14} />
                Add Lead
              </button>
            </>
          )}

          <div className="view-switch flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/[0.06]">
            <button
              onClick={() => { setViewMode('active'); setSelectedLeadIds([]); setPeekLeadId(null); }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === 'active'
                  ? 'bg-white dark:bg-[#141414] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              Active ({activeLeads.length})
            </button>
            <button
              onClick={() => { setViewMode('archived'); setSelectedLeadIds([]); setPeekLeadId(null); }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === 'archived'
                  ? 'bg-white dark:bg-[#141414] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              Archived ({archivedLeads.length})
            </button>
          </div>
        </div>
      </div>

      {/* Stage Quick-Filter Tabs */}
      {viewMode === 'active' && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {STAGE_TABS.map((tab) => {
              const count = tab.id === 'all'
                ? activeLeads.length
                : activeLeads.filter(l => l.status === tab.id).length;
              const active = activeStageTab === tab.id && !activeViewId;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveStageTab(tab.id);
                    setActiveViewId(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-all ${
                    active
                      ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                      : 'bg-white dark:bg-[#080808] text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <span>{stageName(tab.id,tab.label)}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {savedViews.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-medium text-slate-400 inline-flex items-center gap-1 mr-1">
                <Bookmark size={11} />
                Saved Views:
              </span>
              {savedViews.map((view) => {
                const isActive = activeViewId === view.id;
                return (
                  <div
                    key={view.id}
                    className={`inline-flex items-center rounded-lg border text-xs transition-colors ${
                      isActive
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300'
                        : 'border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#080808] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => applySavedView(view)}
                      className="px-2.5 py-1 font-medium hover:text-primary-600 dark:hover:text-primary-400"
                    >
                      {view.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSavedView(view.id)}
                      className="pr-2 pl-0.5 py-1 text-slate-400 hover:text-rose-500"
                      aria-label={`Remove ${view.name}`}
                    >
                      <X size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Import Message */}
      {importMessage && (
        <div
          className={`rounded-xl p-3.5 flex items-center gap-3 border ${
            importMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
              : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30'
          }`}
        >
          {importMessage.type === 'success' ? (
            <CheckCircle size={16} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          ) : (
            <AlertCircle size={16} className="text-rose-600 dark:text-rose-400 flex-shrink-0" />
          )}
          <div className="flex-1">
            <p className={`text-xs font-semibold ${importMessage.type === 'success' ? 'text-emerald-800 dark:text-emerald-200' : 'text-rose-800 dark:text-rose-200'}`}>
              {importMessage.title}
            </p>
            <p className={`text-xs mt-0.5 whitespace-pre-wrap ${importMessage.type === 'success' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
              {importMessage.message}
            </p>
          </div>
          <button onClick={() => setImportMessage(null)} className="text-slate-400 hover:text-slate-600">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Bulk Action Bar */}
      <AnimatePresence>
        {viewMode === 'active' && selectedLeadIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="bg-primary-50 dark:bg-primary-500/15 border border-primary-200 dark:border-primary-500/30 rounded-xl p-3 flex items-center justify-between gap-3 flex-wrap"
          >
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-primary-700 dark:text-primary-300">
                {selectedLeadIds.length} selected
              </span>
              <button onClick={toggleSelectAll} className="text-xs text-primary-600 dark:text-primary-400 hover:underline">
                {selectedLeadIds.length === sortedLeads.length ? 'Deselect All' : 'Select All'}
              </button>
              <button onClick={() => setSelectedLeadIds([])} className="text-xs text-primary-600 dark:text-primary-400 hover:underline">
                Clear
              </button>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <button
                  onClick={() => setShowBulkStatusMenu(prev => !prev)}
                  className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0a0a0a] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1.5"
                >
                  Change Status
                  <ChevronDown size={12} />
                </button>
                <AnimatePresence>
                  {showBulkStatusMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="absolute top-full mt-1.5 z-20 right-0 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-xl shadow-xl p-1.5 min-w-[180px]"
                    >
                      {statuses.map(status => (
                        <button
                          key={status}
                          onClick={() => handleBulkStatusChange(status)}
                          className="w-full text-left px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-colors"
                        >
                          {stageName(status)}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <button
                onClick={handleBulkArchive}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0a0a0a] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1.5"
              >
                <ArchiveRestore size={13} />
                Archive
              </button>
              <button
                onClick={() => setShowBulkEmailSender(true)}
                className="px-3 py-1.5 text-xs font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 flex items-center gap-1.5"
              >
                <Mail size={13} />
                Send Campaign
              </button>
            </div>
          </motion.div>
        )}

        {viewMode === 'archived' && selectedLeadIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3 flex items-center justify-between gap-3 flex-wrap"
          >
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">{selectedLeadIds.length} selected</span>
              <button onClick={() => setSelectedLeadIds([])} className="text-xs text-rose-600 dark:text-rose-400 hover:underline">
                Clear
              </button>
            </div>
            <button
              onClick={handleBulkDelete}
              className="px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 flex items-center gap-1.5"
            >
              <Trash2 size={13} />
              Delete Permanently
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search & Filter Toolbar */}
      <div className="tether-panel p-3.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex flex-col xl:flex-row gap-2.5 flex-1 min-w-0">
            <div className="flex-1 relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                placeholder={viewMode === 'active' ? 'Filter by name, company, email, or phone...' : 'Search archived leads...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-9 pl-9 pr-4 text-xs tether-input"
              />
            </div>

            {viewMode === 'active' && (
              <div className="flex gap-2 items-center flex-wrap">
                <Filter size={13} className="text-slate-400 hidden sm:block" />

                <select aria-label="Focus leads" className="h-9 px-2 text-xs tether-input" value={focus} onChange={e=>{setFocus(e.target.value);setCurrentPage(1);}}>
                  <option value="all">All priorities</option><option value="open">Open deals</option>
                  <option value="idle">Idle 7+ days</option><option value="high">Score 8+</option>
                </select>
                {/* Source Filter */}
                <div className="relative">
                  <button
                    onClick={() => { setShowSourceFilter(p => !p); setShowDateFilter(false); }}
                    className="h-9 px-3 text-xs border border-slate-200 dark:border-white/10 rounded-lg bg-slate-50/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5"
                  >
                    Source
                    {selectedSources.length > 0 && (
                      <span className="bg-primary-600 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]">
                        {selectedSources.length}
                      </span>
                    )}
                    <ChevronDown size={12} />
                  </button>
                  <AnimatePresence>
                    {showSourceFilter && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="absolute top-full mt-1.5 z-20 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-xl shadow-xl p-2 min-w-[180px]"
                      >
                        {sources.map(source => (
                          <label key={source} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-white/5 rounded-lg cursor-pointer text-xs">
                            <input
                              type="checkbox"
                              checked={selectedSources.includes(source)}
                              onChange={() => toggleSourceFilter(source)}
                              className="w-3.5 h-3.5 rounded border-slate-300 text-primary-600"
                            />
                            <span className="text-slate-700 dark:text-slate-200">{source}</span>
                          </label>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Date Filter */}
                <div className="relative">
                  <button
                    onClick={() => { setShowDateFilter(p => !p); setShowSourceFilter(false); }}
                    className="h-9 px-3 text-xs border border-slate-200 dark:border-white/10 rounded-lg bg-slate-50/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5"
                  >
                    <Calendar size={13} />
                    {(dateRange.start || dateRange.end) && (
                      <span className="bg-primary-600 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]">1</span>
                    )}
                    <ChevronDown size={12} />
                  </button>
                  <AnimatePresence>
                    {showDateFilter && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="absolute top-full right-0 mt-1.5 z-20 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-xl shadow-xl p-3 min-w-[220px]"
                      >
                        <div className="space-y-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">From</label>
                            <input
                              type="date"
                              value={dateRange.start}
                              onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                              className="w-full px-2.5 py-1.5 text-xs tether-input"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">To</label>
                            <input
                              type="date"
                              value={dateRange.end}
                              onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                              className="w-full px-2.5 py-1.5 text-xs tether-input"
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Owner Filter */}
                <select
                  value={ownerFilter}
                  onChange={(e) => setOwnerFilter(e.target.value)}
                  aria-label="Filter by owner"
                  className="h-9 px-2.5 text-xs tether-input cursor-pointer"
                >
                  <option value="all">All Owners</option>
                  {user && <option value="mine">Assigned to Me</option>}
                  <option value="Unassigned">Unassigned</option>
                  {orgMembers.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.displayName}
                    </option>
                  ))}
                </select>

                {/* Sort */}
                <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-white/10">
                  <ArrowUpDown size={13} className="text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="h-9 px-2.5 text-xs tether-input cursor-pointer"
                  >
                    <option value="recent">Most Recent</option>
                    <option value="revenue-desc">Highest Value</option>
                    <option value="name-asc">Name (A-Z)</option>
                    <option value="name-desc">Name (Z-A)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {hasActiveFilters && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {showSaveViewForm ? (
                <form onSubmit={handleSaveView} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newViewName}
                    onChange={(e) => setNewViewName(e.target.value)}
                    placeholder="View name..."
                    className="h-8 w-32 px-2.5 text-xs tether-input"
                  />
                  <button
                    type="submit"
                    disabled={!newViewName.trim()}
                    className="px-2.5 h-8 rounded-lg bg-primary-600 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowSaveViewForm(false); setNewViewName(''); }}
                    className="p-1.5 text-slate-400 hover:text-slate-600"
                  >
                    <X size={13} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSaveViewForm(true)}
                  className="flex items-center gap-1 px-2.5 h-9 text-xs font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-500/10 rounded-lg transition-colors"
                >
                  <Bookmark size={12} />
                  Save View
                </button>
              )}
              <button
                onClick={clearFilters}
                className="flex items-center gap-1 px-3 h-9 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-colors"
              >
                <X size={13} />
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {sortedLeads.length === 0 ? (
        <div className="tether-panel py-14 px-6 text-center">
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Users size={20} />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {viewMode === 'archived' ? 'No archived leads' : hasActiveFilters ? 'No leads match your filters' : 'No leads yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            {viewMode === 'archived'
              ? 'Archived leads will appear here if you need to restore or delete them.'
              : hasActiveFilters
              ? 'Try clearing your filters or searching with a different keyword.'
              : 'Add your first lead manually or import a CSV list to start building your pipeline.'}
          </p>
          {viewMode === 'active' && (
            <div className="mt-4 flex items-center justify-center gap-2">
              {hasActiveFilters ? (
                <button
                  onClick={clearFilters}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                >
                  Clear Filters
                </button>
              ) : (
                <button
                  onClick={() => setShowAddLead(true)}
                  className="px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 inline-flex items-center gap-1.5"
                >
                  <Plus size={14} />
                  Add First Lead
                </button>
              )}
            </div>
          )}
        </div>
      ) : viewMode === 'active' ? (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {paginatedLeads.map((lead) => (
              <div
                key={lead.id}
                onClick={() => setPeekLeadId(lead.id)}
                className="tether-panel p-4 cursor-pointer active:scale-[0.99] transition-all"
              >
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="contact-avatar w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 flex items-center justify-center text-xs font-bold flex-shrink-0">
                      {lead.name?.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{lead.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {lead.companyName && lead.companyName !== 'Not specified' ? lead.companyName : lead.serviceType}
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border flex-shrink-0 ${getStatusStyle(lead.status)}`}>
                    {stageName(lead.status)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-white/5">
                  <span className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${getSourceDot(lead.source)}`} />
                    {lead.source}
                  </span>
                  <span className="font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                    {lead.revenue > 0 ? money(lead.revenue) : lead.phone}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block tether-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className={compactMode ? "compact-table w-full" : "w-full"}>
                <thead>
                  <tr className="border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02]">
                    <th className="px-4 py-2.5 text-left w-10">
                      <button
                        onClick={toggleSelectAll}
                        className="p-1 hover:bg-slate-200/70 dark:hover:bg-white/10 rounded-md transition-colors"
                      >
                        {selectedLeadIds.length === sortedLeads.length && sortedLeads.length > 0 ? (
                          <CheckSquare size={15} className="text-primary-600" />
                        ) : (
                          <Square size={15} className="text-slate-400" />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Lead &amp; Company</th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Contact</th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Source / Service</th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Score</th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Value</th>
                    <th className="px-4 py-2.5 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                  {paginatedLeads.map((lead) => {
                    const daysSince = lead.timeline?.length ? getDaysSinceLastActivity(lead.timeline) : -1;
                    const reminderStatus = getActivityReminderStatus(daysSince);
                    const cellPad = compactMode ? 'px-4 py-2' : 'px-4 py-3';
                    const isPeeked = peekLeadId === lead.id;
                    const score = lead.leadScore ?? 5;

                    return (
                      <tr
                        tabIndex={0}
                        onKeyDown={e => { if (e.target === e.currentTarget && e.key === 'Enter') setPeekLeadId(lead.id); }}
                        key={lead.id}
                        onClick={() => setPeekLeadId(lead.id)}
                        className={`cursor-pointer transition-colors group ${
                          isPeeked
                            ? 'bg-primary-50/60 dark:bg-primary-500/10'
                            : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className={cellPad} onClick={(e) => e.stopPropagation()}>
                          <button
                            aria-label={`Select ${lead.name}`}
                            onClick={() => toggleLeadSelection(lead.id)}
                            className="p-1 hover:bg-slate-200/70 dark:hover:bg-white/10 rounded-md transition-colors"
                          >
                            {selectedLeadIds.includes(lead.id) ? (
                              <CheckSquare size={15} className="text-primary-600" />
                            ) : (
                              <Square size={15} className="text-slate-400" />
                            )}
                          </button>
                        </td>
                        <td className={cellPad}>
                          <div className="flex items-center gap-3">
                            <div className="contact-avatar w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 flex items-center justify-center text-xs font-bold flex-shrink-0">
                              {lead.name?.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors truncate">
                                  {lead.name}
                                </span>
                                {reminderStatus.status === 'freezing' && (
                                  <span
                                    title={reminderStatus.label}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-mono font-semibold"
                                  >
                                    <AlertTriangle size={10} />
                                    {daysSince}d
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {lead.companyName && lead.companyName !== 'Not specified' ? lead.companyName : '—'}
                                {lead.assignedTo && lead.assignedTo !== 'Unassigned' ? ` · ${lead.assignedTo}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className={cellPad}>
                          <div className="text-xs text-slate-700 dark:text-slate-200 font-mono">{lead.phone}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[180px]">{lead.email || 'No email'}</div>
                        </td>
                        <td className={cellPad}>
                          <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                            <span className={`w-2 h-2 rounded-full ${getSourceDot(lead.source)}`} />
                            <span>{lead.source}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{lead.serviceType}</div>
                        </td>
                        <td className={cellPad}>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getStatusStyle(lead.status)}`}>
                            {stageName(lead.status)}
                          </span>
                        </td>
                        <td className={cellPad}>
                          <div className="flex items-center gap-2">
                            <div className="w-12 h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  score >= 8 ? 'bg-emerald-500' : score >= 6 ? 'bg-primary-500' : 'bg-amber-500'
                                }`}
                                style={{ width: `${Math.min(100, score * 10)}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {score}
                            </span>
                          </div>
                        </td>
                        <td className={cellPad}>
                          <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {lead.revenue > 0 ? money(lead.revenue) : '—'}
                          </span>
                        </td>
                        <td className={`${cellPad} text-right`} onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {lead.phone && (
                              <a
                                href={`tel:${lead.phone}`}
                                title={`Call ${lead.phone}`}
                                className="p-1.5 rounded-md bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-500/25 transition-colors"
                              >
                                <Phone size={12} />
                              </a>
                            )}
                            <button
                              onClick={() => navigate(`/leads/${lead.id}`)}
                              title="Open full record"
                              className="p-1.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors"
                            >
                              <ArrowUpRight size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
              <span className="font-mono">
                {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedLeads.length)} / {sortedLeads.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080808] disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5"
                >
                  Previous
                </button>
                <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080808] disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Archived View */
        <div className="tether-panel overflow-hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
          {sortedLeads.map((lead) => (
            <div key={lead.id} className="p-4 flex items-center justify-between gap-3 flex-wrap hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <button
                  onClick={() => toggleLeadSelection(lead.id)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-white/10 rounded-md transition-colors flex-shrink-0"
                >
                  {selectedLeadIds.includes(lead.id) ? (
                    <CheckSquare size={15} className="text-primary-600" />
                  ) : (
                    <Square size={15} className="text-slate-400" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{lead.name}</p>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300">
                      Archived
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {lead.phone} · {lead.email || 'No email'} · {lead.source}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => navigate(`/leads/${lead.id}`)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
                >
                  View
                </button>
                <button
                  onClick={() => restoreLead(lead.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors"
                >
                  <ArchiveRestore size={13} />
                  Restore
                </button>
                <button
                  onClick={() => handleDelete(lead.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 transition-colors"
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slide-Over Quick Peek Drawer */}
      <AnimatePresence>
        {peekLead && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPeekLeadId(null)}
            className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px] flex justify-end"
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full bg-white dark:bg-[#080808] border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Drawer Header */}
              <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                  <span>QUICK PEEK</span>
                  <span className="hidden sm:inline">· ↑↓ navigate · Esc close</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => navigate(`/leads/${peekLead.id}`)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors"
                  >
                    Full Record
                    <ArrowUpRight size={13} />
                  </button>
                  <button
                    onClick={() => setPeekLeadId(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-primary-600 text-white flex items-center justify-center text-base font-bold flex-shrink-0">
                    {peekLead.name?.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{peekLead.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                      <Building2 size={12} />
                      {peekLead.companyName || 'No company'} · {peekLead.serviceType}
                    </p>
                  </div>
                </div>

                {/* Contact Quick Links */}
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={peekLead.phone ? `tel:${peekLead.phone}` : undefined}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] hover:border-primary-400 text-xs text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <Phone size={13} className="text-primary-500 flex-shrink-0" />
                    <span className="truncate font-mono">{peekLead.phone || '—'}</span>
                  </a>
                  <a
                    href={peekLead.email ? `mailto:${peekLead.email}` : undefined}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] hover:border-primary-400 text-xs text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <Mail size={13} className="text-primary-500 flex-shrink-0" />
                    <span className="truncate">{peekLead.email || 'No email'}</span>
                  </a>
                </div>

                {/* Deal Telemetry */}
                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06]">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Deal Value</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white font-mono mt-0.5 tabular-nums">
                      {peekLead.revenue > 0 ? `₹${Number(peekLead.revenue).toLocaleString('en-IN')}` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Score</p>
                    <p className="text-sm font-bold text-primary-600 dark:text-primary-400 font-mono mt-0.5 tabular-nums">
                      {peekLead.leadScore ?? 5} / 10
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Owner</p>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mt-1">
                      {peekLead.assignedTo || 'Unassigned'}
                    </p>
                  </div>
                </div>

                {/* Inline Stage Switcher */}
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Pipeline Stage
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {statuses.map((st) => {
                      const active = peekLead.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            if (st === 'Lost' && peekLead.status !== 'Lost') {
                              setLostModalTarget(peekLead);
                              return;
                            }
                            updateLeadStatus(peekLead.id, st);
                          }}
                          className={`px-2.5 py-2 rounded-lg text-xs font-semibold border text-left transition-all ${
                            active
                              ? 'bg-primary-600 text-white border-primary-600'
                              : 'bg-slate-50/70 dark:bg-white/[0.02] text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/[0.08] hover:border-primary-400'
                          }`}
                        >
                          {stageName(st)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Note */}
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-white/[0.08]">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <MessageSquare size={12} />
                    Quick Note
                  </label>
                  <form onSubmit={handlePeekNoteSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={peekNote}
                      onChange={(e) => setPeekNote(e.target.value)}
                      placeholder="Log a quick call note..."
                      className="flex-1 h-9 px-3 text-xs tether-input"
                    />
                    <button
                      type="submit"
                      disabled={!peekNote.trim()}
                      className="px-3.5 h-9 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 disabled:opacity-40"
                    >
                      Save
                    </button>
                  </form>

                  <div className="space-y-2">
                    {(peekLead.notes || []).slice(0, 3).map((note) => (
                      <div
                        key={note.id}
                        className="p-3 rounded-lg bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06]"
                      >
                        <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{note.text}</p>
                        <p className="text-[10px] font-mono text-slate-400 mt-1">{note.date}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CSV Import Preview Modal */}
      <AnimatePresence>
        {showImportPreview && importPreviewData && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
            onClick={() => setShowImportPreview(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-2xl max-h-[82vh] overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/10">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Import Preview</h3>
                  <p className="text-xs text-slate-400 mt-0.5">{importPreviewData.file}</p>
                </div>
                <button onClick={() => setShowImportPreview(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5">
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {importPreviewData.errors.length > 0 && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4">
                    <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                      <AlertCircle size={15} />
                      {importPreviewData.errors.length} Row Warning(s)
                    </p>
                    <div className="mt-2 space-y-1 max-h-[120px] overflow-y-auto">
                      {importPreviewData.errors.slice(0, 10).map((error, idx) => (
                        <p key={idx} className="text-xs text-amber-800 dark:text-amber-300">• {error}</p>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white mb-2.5">
                    Ready to Import ({importPreviewData.data.length})
                  </p>
                  <div className="space-y-2 max-h-[300px] overflow-y-auto">
                    {importPreviewData.data.map((lead, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{lead.name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {lead.phone} {lead.email ? `· ${lead.email}` : ''} · {lead.source}
                          </p>
                        </div>
                        <CheckCircle size={16} className="text-emerald-500 flex-shrink-0" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02]">
                <button
                  onClick={() => setShowImportPreview(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-white dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmImport}
                  disabled={importPreviewData.data.length === 0}
                  className="px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 disabled:opacity-40"
                >
                  Import {importPreviewData.data.length} Lead{importPreviewData.data.length !== 1 ? 's' : ''}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showBulkEmailSender && (
        <BulkEmailSender isOpen selectedLeadIds={selectedLeadIds} onClose={() => setShowBulkEmailSender(false)} />
      )}
      <AddLeadModal
        show={showAddLead}
        onClose={() => setShowAddLead(false)}
        onSubmit={addLead}
        leads={leads}
      />
      <LostReasonModal
        lead={lostModalTarget}
        isOpen={Boolean(lostModalTarget)}
        onClose={() => setLostModalTarget(null)}
        onConfirm={async (reason) => {
          if (!lostModalTarget) return;
          if (lostModalTarget.bulk) setSelectedLeadIds(await bulkUpdateStatus(selectedLeadIds,'Lost',reason));
          else if (!await updateLeadStatus(lostModalTarget.id,'Lost',null,reason)) return;
          setLostModalTarget(null);
        }}
      />
    </motion.div>
  );
}

export default LeadListing;
