import { handler } from '../supabase/functions/send-email/index.ts';
Deno.test('Mail requires login, records provider outcomes and respects idempotent retries', async () => {
  const key = crypto.randomUUID();
  const orgId = crypto.randomUUID();
  const original = globalThis.fetch;
  let throttle = false;
  let calls = 0;
  let reserved = false;
  const env = {
    SUPABASE_URL: 'http://localhost',
    SUPABASE_SERVICE_ROLE_KEY: 'test',
    EMAIL_ORG_IDS: orgId,
    RESEND_API_KEY: 'test',
    EMAIL_FROM: 'test@example.test',
  };
  const before = Object.keys(env).map((k) => [k, Deno.env.get(k)] as const);
  try {
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path.endsWith('/user')) return Response.json({ id: crypto.randomUUID() });
      if (path.endsWith('reserve_mail')) {
        if (reserved) return Response.json({ status: 'accepted', messageId: 'demo' });
        reserved = true;
        return Response.json({ status: 'reserved' });
      }
      if (path.endsWith('/emails')) {
        calls++;
        if (throttle) return Response.json({}, { status: 429 });
        if (new Headers(init?.headers).get('Idempotency-Key') !== key) throw Error('Missing key');
        return Response.json({ id: 'demo' });
      }
      return Response.json([{ id: -1 }]);
    }) as typeof fetch;
    if ((await handler(new Request('http://localhost', { method: 'POST' }))).status !== 401) {
      throw Error('Authentication missing');
    }
    for (let i = 0; i < 2; i++) {
      const result = await handler(
        new Request('http://localhost', {
          method: 'POST',
          headers: { Authorization: 'Bearer test' },
          body: JSON.stringify({
            orgId,
            emails: [{ requestId: key, leadId: 1, to: 'demo@example.test', subject: 'Test', body: 'Test' }],
          }),
        }),
      );
      if ((await result.json()).results[0].status !== 'accepted') throw Error('Missing provider result');
    }
    if (calls !== 1) throw Error('Duplicate send');
    reserved = false;
    throttle = true;
    const batch = () => new Request('http://localhost', {
      method: 'POST',
      headers: { Authorization: 'Bearer test' },
      body: JSON.stringify({ orgId, emails: [key, crypto.randomUUID()].map((requestId, i) => ({
        requestId, leadId: i + 1, to: i + '@example.test', subject: 'Test', body: 'Test',
      })) }),
    });
    Deno.env.delete('RESEND_API_KEY');
    if ((await handler(batch())).status !== 503 || calls !== 1) throw Error('Missing key must block sending');
    Deno.env.set('RESEND_API_KEY', 'test');
    const { paused, results } = await (await handler(batch())).json();
    if (!paused || results[0].status !== 'failed' || results[1].status !== 'skipped' || Number(calls) !== 2) {
      throw Error('Provider throttling must pause remaining recipients');
    }
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of before) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});
