import { workspaceDisplay } from '../lib/workspaceDisplay';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X, AlertTriangle, BookmarkPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { leadFormDefaults, leadFormSchema } from '../lib/leadValidation';
import { findDuplicateLeads } from '../lib/deduplicationUtils';
import { getLeadTemplates, saveLeadTemplate, getLeadTemplate } from '../lib/templatesUtils';

export default function AddLeadModal({ show, onClose, onSubmit, leads = [] }) {
  const auth = useAuth() || {};
  const scope = auth.user?.id+':'+auth.currentOrg?.id;
  const orgMembers = Array.isArray(auth.orgMembers) ? auth.orgMembers : [];
  const {
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(leadFormSchema),
    defaultValues: leadFormDefaults,
  });

  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [pendingFormData, setPendingFormData] = useState(null);
  const [duplicates, setDuplicates] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');

  useEffect(() => {
    setTemplates(getLeadTemplates(scope));
  }, [scope]);

  useLayoutEffect(() => {
    if (show) {
      reset(leadFormDefaults);
      setShowDuplicateWarning(false);
      setPendingFormData(null);
      setSelectedTemplate('');
      setShowSaveTemplate(false);
      setTemplateName('');
    }
  }, [show, reset]);

  const handleFormSubmit = async (data) => {
    const { hasDuplicate, duplicates: foundDuplicates } = findDuplicateLeads(leads, data.email, data.phone);

    if (hasDuplicate && foundDuplicates.length > 0) {
      setDuplicates(foundDuplicates);
      setPendingFormData(data);
      setShowDuplicateWarning(true);
      return;
    }

    if ((await onSubmit(data)) === null) return;
    reset(leadFormDefaults);
    onClose();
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
      const data = getValues();
      saveLeadTemplate(templateName, data,scope);
      setTemplates(getLeadTemplates(scope));
      setTemplateName('');
      setShowSaveTemplate(false);
    }
  };

  const handleProceedDespiteDuplicate = async () => {
    if (pendingFormData) {
      if ((await onSubmit(pendingFormData)) === null) return;
      reset(leadFormDefaults);
      setShowDuplicateWarning(false);
      setPendingFormData(null);
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-h-[90vh] overflow-y-auto sm:max-w-md relative"
          >
            {/* Duplicate Warning Modal */}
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
                    className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-amber-300 dark:border-amber-500/40 shadow-2xl w-full max-w-sm p-5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="text-amber-500 flex-shrink-0 mt-0.5" size={20} />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Duplicate Lead Found</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          This lead may already exist in your CRM:
                        </p>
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
                        onClick={() => {
                          setShowDuplicateWarning(false);
                          setPendingFormData(null);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                      >
                        Go Back
                      </button>
                      <button
                        type="button"
                        onClick={handleProceedDespiteDuplicate}
                        className="flex-1 px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 transition-colors"
                      >
                        Proceed Anyway
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/10">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Add New Lead</h3>
                <p className="text-xs text-slate-400 mt-0.5">Capture a new prospect into your pipeline</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form className="p-6 space-y-3.5" onSubmit={handleSubmit(handleFormSubmit)}>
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
                      <option key={template.id} value={template.id}>
                        {template.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <ModalField label="Name *" placeholder="Full name" register={register} name="name" error={errors.name?.message} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ModalField label="Phone *" placeholder="+91 9876543210" register={register} name="phone" error={errors.phone?.message} />
                <ModalField label="Email" placeholder="email@company.com" type="email" register={register} name="email" error={errors.email?.message} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Source
                  </label>
                  <select {...register('source')} className="w-full h-9 px-3 text-xs tether-input">
                    <option>Website</option>
                    <option>Facebook</option>
                    <option>Google Ads</option>
                    <option>Twitter</option>
                    <option>Walk-in</option>
                    <option>Referral</option>
                    <option>LinkedIn</option>
                  </select>
                  {errors.source?.message && <p className="mt-1 text-[11px] text-rose-500">{errors.source.message}</p>}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Service Type
                  </label>
                  <select {...register('serviceType')} className="w-full h-9 px-3 text-xs tether-input">
                    <option>Cheque Manager</option>
                    <option>GST Invoice Manager</option>
                    <option>Freelancing</option>
                    <option>Not specified</option>
                  </select>
                  {errors.serviceType?.message && <p className="mt-1 text-[11px] text-rose-500">{errors.serviceType.message}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ModalField label="Company Name" placeholder="Acme Industries" register={register} name="companyName" error={errors.companyName?.message} />
                <ModalField label={`Deal Value (${workspaceDisplay(auth.currentOrg).currency})`} placeholder="15000" register={register} name="revenue" error={errors.revenue?.message} type="number" />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Owner
                </label>
                <select {...register('assignedTo')} className="w-full h-9 px-3 text-xs tether-input">
                  <option value="">Default (Auto-assign)</option>
                  <option value="Unassigned">Unassigned</option>
                  {orgMembers.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.displayName} ({member.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-4 mt-2 border-t border-slate-100 dark:border-white/10 gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowSaveTemplate(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  <BookmarkPlus size={14} />
                  Save Template
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-xl bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 transition-colors shadow-sm disabled:opacity-40"
                  >
                    Add Lead
                  </button>
                </div>
              </div>

              {/* Save Template Modal */}
              <AnimatePresence>
                {showSaveTemplate && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
                    onClick={() => setShowSaveTemplate(false)}
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      onClick={(e) => e.stopPropagation()}
                      className="bg-white dark:bg-[#0a0a0a] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-xs p-5 space-y-3"
                    >
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Save as Template</h3>
                        <p className="text-xs text-slate-400">Reuse source, service, and company fields</p>
                      </div>

                      <input
                        type="text"
                        placeholder="e.g., Website Lead - GST"
                        value={templateName}
                        onChange={(e) => setTemplateName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveAsTemplate();
                          }
                        }}
                        className="w-full h-9 px-3 text-xs tether-input"
                      />

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowSaveTemplate(false)}
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveAsTemplate}
                          disabled={!templateName.trim()}
                          className="flex-1 px-3 py-2 rounded-xl bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 disabled:opacity-40"
                        >
                          Save
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ModalField({ label, placeholder, register, name, error, type = 'text' }) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
        {label}
      </label>
      <input
        type={type}
        {...register(name)}
        placeholder={placeholder}
        className="w-full h-9 px-3 text-xs tether-input"
      />
      {error && <p className="mt-1 text-[11px] text-rose-500">{error}</p>}
    </div>
  );
}
