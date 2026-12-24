import React from 'react';
import { CheckCircle2, ShieldCheck, Zap, GitBranch } from 'lucide-react';

export default function AuthShell({ title, subtitle, topRight, children }) {
  return (
    <div className="min-h-screen bg-[#f6f8fb] dark:bg-black flex">
      {/* Left Form Pane */}
      <div className="flex-1 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14 relative">
        {topRight && (
          <div className="absolute top-6 right-6 flex items-center gap-2 z-10">
            {topRight}
          </div>
        )}

        <div className="w-full max-w-md mx-auto">
          <div className="mb-7">
            <div className="inline-flex items-center gap-2.5 mb-5">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#0a0a0a] border border-slate-200/80 dark:border-white/10 p-2 shadow-xs">
                <img src="/logo.svg" alt="Tether" className="w-full h-full object-contain" />
              </div>
              <span className="font-bold text-slate-900 dark:text-white tracking-tight text-base">
                Tether CRM
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-[-0.02em]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                {subtitle}
              </p>
            )}
          </div>

          <div className="tether-panel p-6 sm:p-7">
            {children}
          </div>
        </div>
      </div>

      {/* Right Branded Showcase Pane */}
      <div className="hidden lg:flex lg:w-[48%] bg-[#050505] border-l border-white/[0.08] relative overflow-hidden flex-col justify-between p-12 text-white">
        <div
          className="absolute inset-0 pointer-events-none opacity-45"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="absolute -top-32 -right-32 w-[480px] h-[480px] rounded-full bg-primary-600/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-24 w-[400px] h-[400px] rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-mono text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            MULTI-TENANT B2B WORKSPACE
          </span>
        </div>

        {/* Stylized Live Pipeline Card */}
        <div className="relative z-10 space-y-6 my-auto">
          <h2 className="text-3xl font-bold tracking-[-0.025em] leading-tight text-white max-w-md">
            Tether every lead from first call to closed revenue.
          </h2>

          <div className="rounded-2xl bg-[#0a0a0a]/95 border border-white/[0.1] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <GitBranch size={14} className="text-primary-400" />
                Active Deal Velocity
              </div>
              <span className="text-[11px] font-mono text-emerald-400">+34.2% Win Rate</span>
            </div>

            <div className="space-y-2.5">
              {[
                { name: 'Global Exports Ltd', stage: 'Negotiating', value: '₹28,000', dot: 'bg-orange-400' },
                { name: 'FinServ Solutions', stage: 'Bought', value: '₹45,000', dot: 'bg-emerald-400' },
                { name: 'TradeCo Pvt Ltd', stage: 'Demo Scheduled', value: '₹35,000', dot: 'bg-amber-400' },
              ].map((row) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-white/[0.03] border border-white/[0.06]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2 h-2 rounded-full ${row.dot}`} />
                    <div>
                      <p className="text-xs font-semibold text-white">{row.name}</p>
                      <p className="text-[10px] text-slate-400">{row.stage}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-200">{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-4 pt-6 border-t border-white/[0.08] text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck size={14} className="text-primary-400 flex-shrink-0" />
            <span>RLS Isolated</span>
          </div>
          <div className="flex items-center gap-2">
            <Zap size={14} className="text-amber-400 flex-shrink-0" />
            <span>Instant Search</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 size={14} className="text-emerald-400 flex-shrink-0" />
            <span>Team Tasks</span>
          </div>
        </div>
      </div>
    </div>
  );
}
