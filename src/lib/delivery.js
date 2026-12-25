export function uniqueRecipients(leads) {
  const seen = new Set();
  return leads.filter(({ email }) => {
    const address = email?.trim().toLowerCase();
    if (!address || seen.has(address)) return false;
    seen.add(address);
    return true;
  });
}

export async function deliver(emails, invoke) {
  const logs = [];
  let paused = false;
  for (let i = 0; i < emails.length; i += 50) {
    const batch = emails.slice(i, i + 50);
    if (paused) {
      logs.push(...batch.map(item => ({ ...item, status: 'skipped' })));
      continue;
    }
    let results;
    try {
      const { data, error } = await invoke(batch);
      if (!error && Array.isArray(data?.results)) results = data.results;
      paused = !results || data.paused === true;
      if ([400, 401, 403, 413].includes(error?.context?.status)) {
        results = batch.map(({ requestId }) => ({ requestId, status: 'failed' }));
      }
    } catch { paused = true; /* A timeout cannot tell us whether a provider accepted a message. */ }
    for (const item of batch) {
      const result = results?.find((r) => r?.requestId === item.requestId);
      const status = result?.status === 'accepted' && result.messageId
        ? 'accepted'
        : result?.status === 'failed'
        ? 'failed'
        : result?.status === 'skipped' ? 'skipped' : 'unknown';
      if (status === 'unknown' || status === 'skipped') paused = true;
      logs.push({ ...item, status });
    }
  }
  return logs;
}
