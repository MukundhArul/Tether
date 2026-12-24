import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XCircle } from 'lucide-react';
import { LOST_REASONS } from '../lib/forecastUtils';

export default function LostReasonModal({ lead, isOpen, onClose, onConfirm }) {
  const [selectedReason, setSelectedReason] = useState(LOST_REASONS[0]);
  const [customNote, setCustomNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelectedReason(LOST_REASONS[0]);
      setCustomNote('');
    }
  }, [isOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedCustom = customNote.trim();
    const finalReason =
      selectedReason === 'Other'
        ? trimmedCustom || 'Other'
        : trimmedCustom
          ? `${selectedReason} — ${trimmedCustom}`
          : selectedReason;

    onConfirm(finalReason);
  };

  return (
    <AnimatePresence>
      {isOpen && lead && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0a0a0a] rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-white/10 p-6"
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0">
                <XCircle size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Mark Deal as Lost</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Capture why <strong className="text-slate-800 dark:text-slate-200">{lead.name}</strong> didn&apos;t close to improve win analytics.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Primary Reason
                </label>
                <div className="flex flex-wrap gap-2">
                  {[...LOST_REASONS, 'Other'].map((reason) => {
                    const active = selectedReason === reason;
                    return (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setSelectedReason(reason)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        {reason}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Context Note (Optional)
                </label>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder={selectedReason === 'Other' ? 'Describe why this deal was lost...' : 'Competitor name, budget gap, or revisit quarter...'}
                  className="w-full h-9 px-3 text-xs tether-input"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-sm"
                >
                  Confirm Lost
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
