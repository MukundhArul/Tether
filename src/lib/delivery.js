export async function deliver(emails, invoke) {
  const logs = [];
  for (let i = 0; i < emails.length; i += 50) {
    const batch = emails.slice(i, i + 50);
    let results;
    try {
      const { data, error } = await invoke(batch);
      if (!error && Array.isArray(data?.results)) results = data.results;
    } catch { /* A timeout cannot tell us whether a provider accepted a message. */ }
    for (const item of batch) {
      const result = results?.find((r) => r?.requestId === item.requestId);
      const status = result?.status === 'accepted' && result.messageId
        ? 'accepted'
        : result?.status === 'failed'
        ? 'failed'
        : 'unknown';
      logs.push({ ...item, status });
    }
  }
  return logs;
}
