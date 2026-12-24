import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

export default function ClockWidget({ compact = false }) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  const date = now.toLocaleDateString('en-IN', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });

  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300">
        <Clock size={13} className="text-primary-500" />
        <span className="font-semibold tabular-nums">{time}</span>
        <span className="text-slate-400 hidden sm:inline">• {date}</span>
      </div>
    );
  }

  return (
    <div className="tether-card p-5 flex flex-col items-center justify-center h-full">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Local Time</h3>
      <div className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">{time}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{date}</div>
    </div>
  );
}
