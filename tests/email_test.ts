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

Deno.test('Gmail verifies identity, encodes Unicode and pauses on throttling', async () => {
  const orgId = crypto.randomUUID();
  const original = globalThis.fetch;
  const env = { SUPABASE_URL: 'http://localhost', SUPABASE_SERVICE_ROLE_KEY: 'local-service', GMAIL_ACCESS: "", GMAIL_ORG_IDS: orgId };
  const before = Object.keys(env).map(k => [k, Deno.env.get(k)] as const);
  const userId = crypto.randomUUID();
  let confirmed = false, member = false, googleCalls = 0;
  const sender = 'alex@example.test';
  const googleToken = 'local-gmail-token';
  const mail = { requestId: crypto.randomUUID(), leadId: 1, to: 'demo@example.test',
    subject: 'Hello ✨ こんにちは, Tether', body: 'Welcome 🎉\nHi' };
  let sent = 0, raw = '', expired = false;
  const call = (changes = {}) => handler(new Request('http://localhost', {
    method: 'POST', headers: { Authorization: 'Bearer local' },
    body: JSON.stringify({ provider: 'gmail', orgId, sender, googleToken, emails: [mail], ...changes }),
  }));
  try {
    for (const [k,v] of Object.entries(env)) Deno.env.set(k,v);
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const auth = new Headers(init?.headers).get('Authorization');
      if (url.startsWith('http://localhost/')) {
        if (auth?.includes(googleToken) || String(init?.body).includes(googleToken)) throw Error('Token leaked');
        if (url.endsWith('/user')) return Response.json({ id: userId, email_confirmed_at: confirmed ? 'today' : null });
        if (url.includes('/organization_members?')) {
          if (auth !== 'Bearer local' || !url.endsWith('org_id=eq.' + orgId + '&user_id=eq.' + userId)) throw Error('Wrong membership check');
          return Response.json(member ? [{ user_id: userId }] : []);
        }
        if (url.endsWith('/reserve_mail')) return Response.json({ status: 'reserved' });
        if (init?.method === 'PATCH') return Response.json([{id: -1}]);
      }
      googleCalls++;
      if (auth !== 'Bearer ' + googleToken) throw Error('Wrong token');
      if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
        return Response.json({ email: sender, email_verified: true }, { status: expired ? 401 : 200 });
      }
      if (url !== 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send') throw Error('Wrong provider');
      raw = JSON.parse(String(init?.body)).raw;
      return Response.json({ id: 'abc' }, { status: ++sent === 1 ? 200 : 429 });
    }) as typeof fetch;
    if ((await call({sender:'other@example.test'})).status !== 401) throw Error('Mismatched account');
    if ((await call({googleToken: null})).status !== 400) throw Error('Missing OAuth token');
    expired = true;
    if ((await call()).status !== 401) throw Error('Expired OAuth token');
    expired = false;
    await call({emails:[{...mail,subject:'hello\r\nBcc: x@example.test'}]});
    if (sent) throw Error('Unexpected send');
    const result = await (await call()).json();
    if (result.results[0].messageId !== 'gmail:abc' || !/^[\w-]+$/.test(raw)) throw Error('Gmail result');
    const mime = atob(raw.replaceAll('-', '+').replaceAll('_', '/'));
    const decode = (v: string) => new TextDecoder().decode(Uint8Array.from(atob(v), c => c.charCodeAt(0)));
    const subject = [...mime.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map(m => decode(m[1])).join('');
    if (subject !== mail.subject || decode(mime.split('\r\n\r\n')[1]) !== 'Welcome 🎉\r\nHi') throw Error('MIME');
    Deno.env.delete('GMAIL_ORG_IDS');
    if ((await call()).status !== 403) throw Error('Default must deny');
    Deno.env.set('GMAIL_ACCESS', 'members');
    const previous = googleCalls;
    if ((await call()).status !== 403) throw Error('Unconfirmed account');
    confirmed = true;
    if ((await call()).status !== 403 || previous !== googleCalls) throw Error('Non-member');
    member = true;
    if ((await call({provider:'resend'})).status !== 403) throw Error('Resend must stay restricted');
    const batch = await (await call({emails:[mail,{...mail,requestId:crypto.randomUUID()}]})).json();
    if (!batch.paused || batch.results[1].status !== 'skipped' || Number(sent) !== 2) throw Error('Throttle');
  } finally {
    globalThis.fetch = original;
    for (const [k,v] of before) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k,v);
    }
  }
});
