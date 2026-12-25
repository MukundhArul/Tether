import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Edit2, Trash2, X, Save, Mail, History } from 'lucide-react';
import GmailConnection from './GmailConnection';
import { useEmail } from '../context/EmailContext';

export default function EmailTemplates() {
  const navigate = useNavigate();
  const { templates, addTemplate, updateTemplate, deleteTemplate } = useEmail();
  const [search, setSearch] = useState('');
  const matches = templates.filter(template => [template.name, template.category, template.subject, template.body]
    .some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    subject: '',
    body: '',
    category: 'follow-up'
  });

  const resetForm = () => {
    setFormData({ name: '', subject: '', body: '', category: 'follow-up' });
    setEditingId(null);
    setIsCreating(false);
  };

  const handleSave = async () => {
    if (!formData.name.trim() || !formData.subject.trim() || !formData.body.trim()) {
      return;
    }

    if (editingId) {
      if (!await updateTemplate(editingId, formData)) return;
    } else {
      if (!await addTemplate(formData)) return;
    }
    resetForm();
  };

  const handleEdit = (template) => {
    setFormData({
      name: template.name,
      subject: template.subject,
      body: template.body,
      category: template.category
    });
    setEditingId(template.id);
    setIsCreating(true);
  };

  const handleDelete = (id) => {
    if (window.confirm('Are you sure you want to delete this template?')) {
      deleteTemplate(id);
    }
  };

  const categories = ['follow-up', 'proposal', 'introduction', 'demo', 'closing', 'other'];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Email studio</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Create reusable templates and track outreach activity
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex p-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/[0.06]">
            <button
              onClick={() => navigate('/email/templates')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#141414] text-slate-900 dark:text-white shadow-sm"
            >
              <Mail size={13} />
              Templates
            </button>
            <button
              onClick={() => navigate('/email/history')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <History size={13} />
              Activity
            </button>
          </div>

          <button
            onClick={() => { resetForm(); setSearch(''); setIsCreating(true); }}
            className="flex items-center gap-1.5 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-primary-500/20 transition-colors"
          >
            <Plus size={15} />
            New Template
          </button>
        </div>
      </div>
      <GmailConnection />

      {templates.length > 0 && <div className="board-tools">
        <input type="search" className="tether-input" placeholder="Search templates…" aria-label="Search templates" value={search} onChange={e => setSearch(e.target.value)} />
        <span aria-live="polite">{matches.length} of {templates.length} templates</span>
        {search && <button onClick={() => setSearch('')}>Clear search</button>}
      </div>}
      {templates.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {!matches.length && <p className="col-span-full tether-panel text-center p-8 text-sm">No matching templates. Try a different subject or category.</p>}
          {matches.map(template => (
            <div
              key={template.id}
              className="tether-card p-5 flex flex-col justify-between hover:border-primary-300 dark:hover:border-primary-500/40 transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{template.name}</h3>
                    <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 rounded-md capitalize">
                      {template.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleEdit(template)}
                      className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-colors"
                      title="Edit template"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(template.id)}
                      className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition-colors"
                      title="Delete template"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Subject</p>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-1 mt-0.5">{template.subject}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Preview</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 mt-0.5 leading-relaxed">{template.body}</p>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.05]">
                Created {new Date(template.created_at).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="tether-card text-center py-14 px-6">
          <Mail size={28} className="mx-auto text-slate-400 mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">No email templates yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">Create your first reusable template to speed up outreach.</p>
          <button
            onClick={() => { resetForm(); setIsCreating(true); }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 text-xs font-semibold"
          >
            <Plus size={15} />
            Create Template
          </button>
        </div>
      )}

      {/* Create/Edit Modal */}
      <AnimatePresence>
        {isCreating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={resetForm}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="border-b border-slate-100 dark:border-white/10 px-6 py-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingId ? 'Edit Template' : 'Create Email Template'}
                </h2>
                <button onClick={resetForm} className="p-1.5 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl text-slate-400">
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Template Name
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g., Follow-up Email"
                      className="w-full h-9 px-3 text-xs tether-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Category
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full h-9 px-3 text-xs tether-input capitalize"
                    >
                      {categories.map(cat => (
                        <option key={cat} value={cat} className="capitalize">{cat}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Subject Line
                  </label>
                  <input
                    type="text"
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    placeholder="e.g., Following Up on Your Interest"
                    className="w-full h-9 px-3 text-xs tether-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Email Body
                  </label>
                  <textarea
                    value={formData.body}
                    onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                    placeholder="Write your template here... Use {firstName}, {company}, {service}"
                    rows={8}
                    className="w-full px-3.5 py-2.5 text-xs font-mono tether-input resize-none"
                  />
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 p-3.5 bg-primary-50/70 dark:bg-primary-500/10 rounded-xl border border-primary-200/60 dark:border-primary-500/20">
                  <p className="font-semibold text-primary-700 dark:text-primary-300 mb-2">Available Variables</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    <div><code className="text-primary-600 dark:text-primary-400">{'{firstName}'}</code> First name</div>
                    <div><code className="text-primary-600 dark:text-primary-400">{'{lastName}'}</code> Last name</div>
                    <div><code className="text-primary-600 dark:text-primary-400">{'{email}'}</code> Email</div>
                    <div><code className="text-primary-600 dark:text-primary-400">{'{phone}'}</code> Phone</div>
                    <div><code className="text-primary-600 dark:text-primary-400">{'{company}'}</code> Company</div>
                    <div><code className="text-primary-600 dark:text-primary-400">{'{service}'}</code> Service</div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-white/10 px-6 py-4 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-white/[0.02]">
                <button
                  onClick={resetForm}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-xl hover:bg-white dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={!formData.name.trim() || !formData.subject.trim() || !formData.body.trim()}
                  className="px-4 py-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Save size={14} />
                  Save Template
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
