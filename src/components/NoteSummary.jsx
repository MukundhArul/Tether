import React, { useEffect, useState } from 'react';

export default function NoteSummary({ notes }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState('');
  const text = notes.slice(0, 10).map((note) => note.text || '').join('\n').slice(0, 6000);
  useEffect(() => {
    if (!text || !window.Summarizer) return;
    let active = true;
    window.Summarizer.availability().then((state) => {
      if (active) setReady(state === 'available');
    }).catch(() => {/* Keep notes usable when local inference is disabled. */});
    return () => {
      active = false;
    };
  }, [text]);
  if (!ready || !text) return null;

  const summarize = async () => {
    setBusy(true);
    let model;
    try {
      model = await window.Summarizer.create({ type: 'key-points', length: 'short', format: 'plain-text' });
      setSummary(await model.summarize(text));
    } catch {
      setSummary('Could not summarize these notes on this device.');
    } finally {
      model?.destroy();
      setBusy(false);
    }
  };
  return (
    <section className='text-xs rounded-xl p-4 bg-primary-50 dark:bg-primary-500/10'>
      <button
        type='button'
        disabled={busy}
        className='font-semibold text-primary-700 dark:text-primary-300'
        onClick={summarize}
      >
        {busy ? 'Summarizing…' : 'Summarize recent notes on this device'}
      </button>
      {summary && (
        <div role='status' className='mt-2 whitespace-pre-wrap leading-relaxed'>
          {summary}
          <p className='mt-2 text-slate-500'>Check the original notes before acting on AI suggestions.</p>
        </div>
      )}
    </section>
  );
}
