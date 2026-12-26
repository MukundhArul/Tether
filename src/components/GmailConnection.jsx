import React, { useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import { useEmail } from '../context/EmailContext';
import { loadGoogle } from '../lib/gmail';

export default function GmailConnection({ disabled = false }) {
  const { gmail } = useEmail();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const configured = gmail?.configured;

  useEffect(() => {
    if (!configured) return;
    let active = true;
    loadGoogle().then(() => { if (active) setReady(true); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [configured, attempt]);

  if (!gmail) return null;
  const { address, busy, error, connect, disconnect } = gmail;
  return (
    <section aria-label="Gmail connection" className="rounded-xl border border-slate-200 dark:border-white/10 p-3 text-xs">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Mail size={16} className="shrink-0 text-primary-500" />
          <div className="min-w-0">
            <p className="font-semibold break-all">{address ? 'From ' + address : 'Send with Gmail'}</p>
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              {!configured ? 'A Google OAuth client ID is required.' : address
                ? 'Connected for this tab until authorization expires.'
                : 'Tether verifies your Google address and sends only messages you choose. It cannot read your inbox.'}
            </p>
          </div>
        </div>
        {configured && <button type="button" disabled={disabled || busy || (!ready && !failed)}
          onClick={address ? disconnect : failed ? () => { setFailed(false); setAttempt(attempt + 1); } : connect}
          className="rounded-lg border border-slate-300 dark:border-white/20 px-3 py-2 font-semibold disabled:opacity-50">
          {address ? 'Disconnect' : failed ? 'Retry Google' : busy ? 'Connecting…' : ready ? 'Connect Gmail' : 'Loading Google…'}
        </button>}
      </div>
      <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">
        Workspace members can see recipients, subjects, message text and status.{' '}
        <a className="underline" href="/privacy.html" target="_blank" rel="noopener noreferrer">Privacy policy</a>
        {' · '}<a className="underline" href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Manage Google access</a>
      </p>
      {(failed || error) && <p role="alert" className="mt-2 text-rose-600 dark:text-rose-400">
        {failed ? 'Google could not load. Check your connection.' : error}
      </p>}
    </section>
  );
}
