// Integration-only: the actual Auth, database and Mailpit are on loopback.
// Deno's network permission list also prevents a message from reaching Resend.
import { handler } from '../supabase/functions/send-email/index.ts';

Deno.test('authenticated CRM mail is recorded once and reaches the local Mailpit inbox', async () => {
  const wsl = Deno.env.get('TETHER_WSL');
  const base = wsl ? 'http://127.0.0.1:14321' : 'http://127.0.0.1:54321';
  const inbox = wsl ? 'http://127.0.0.1:14324/api/v1' : 'http://127.0.0.1:54324/api/v1';
  const key = Deno.env.get('LOCAL_SUPABASE_KEY');
  const service = Deno.env.get('LOCAL_SERVICE_KEY');
  if (!key || !service) throw Error('Missing local keys');
  const api = async (path: string, token: string, body?: object) => {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw Error('Local API ' + path.split('?')[0] + ' returned ' + response.status);
    return await response.json();
  };
  const run = crypto.randomUUID();
  const { access_token: token, user } = await api('/auth/v1/signup', key, {
    email: run + '@example.com',
    password: crypto.randomUUID() + 'R6!',
  });
  if (!token) throw Error('Use a disposable local stack with email confirmations off');
  const { id: orgId } = await api('/rest/v1/rpc/create_organization', token, { org_name: 'Mail QA' });
  const leadId = Date.now();
  const to = 'qa-' + run + '@example.test';
  await api('/rest/v1/lead_snapshots', token, {
    id: leadId,
    user_id: user.id,
    org_id: orgId,
    email: to,
    name: 'QA',
    status: 'New',
  });
  const payload = {
    orgId,
    emails: [{ requestId: run, leadId, to, subject: 'Tether local ' + run, body: 'Test message' }],
  };
  const headers = { Authorization: 'Bearer ' + token, apikey: key, 'Content-Type': 'application/json' };
  // The local stack has no approved workspaces. Verify the deployed entry point rejects sending.
  const blocked = await fetch(base + '/functions/v1/send-email', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  await blocked.text();
  if (blocked.status !== 403) {
    throw Error('Expected an unapproved workspace to be refused, received ' + blocked.status);
  }
  Deno.env.set('SUPABASE_URL', base);
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', service);
  Deno.env.delete('GMAIL_ORG_IDS');
  Deno.env.delete('GMAIL_ACCESS');
  Deno.env.set('EMAIL_ORG_IDS', orgId);
  Deno.env.set('RESEND_API_KEY', 'offline-test');
  Deno.env.set('EMAIL_FROM', 'tether@example.test');
  const original = globalThis.fetch;
  let sends = 0;
  let gmailSends = 0;
  const googleToken = 'offline-google-token';
  const sender = 'alex@example.test';
  const providerId = crypto.randomUUID();
  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const endpoint = String(input);
      if (endpoint === 'https://www.googleapis.com/oauth2/v3/userinfo' ||
          endpoint === 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send') {
        if (new Headers(init?.headers).get('Authorization') !== 'Bearer ' + googleToken) {
          throw Error('Unexpected Google credentials');
        }
        if (endpoint.endsWith('userinfo')) return Response.json({ email: sender, email_verified: true });
        gmailSends++;
        const { raw } = JSON.parse(String(init?.body));
        const mime = atob(raw.replaceAll('-', '+').replaceAll('_', '/'));
        if (!mime.startsWith('From: ' + sender + '\r\nTo: ' + to + '\r\n')) throw Error('Wrong envelope');
        const text = atob(mime.split('\r\n\r\n')[1]);
        const local = await original(inbox + '/send', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ From: { Email: sender }, To: [{ Email: to }], Subject: 'Gmail ' + run, Text: text }),
        });
        await local.text();
        if (!local.ok) throw Error('Mailpit failed');
        return Response.json({ id: 'local-google-id' });
      }
      if (String(input) === 'https://api.resend.com/emails/' + providerId) {
        return Response.json({ last_event: 'delivered' });
      }
      if (String(input) !== 'https://api.resend.com/emails') return original(input, init);
      const mail = JSON.parse(String(init?.body));
      if (mail.to.length !== 1 || mail.to[0] !== to) throw Error('Unexpected recipient');
      sends++;
      const response = await original(inbox + '/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          From: { Email: mail.from },
          To: [{ Email: to }],
          Subject: mail.subject,
          Text: mail.text,
        }),
      });
      await response.text();
      if (!response.ok) throw Error('Mailpit failed');
      return Response.json({ id: providerId });
    }) as typeof fetch;
    const call = async (body: object) =>
      (await handler(new Request(base, { method: 'POST', headers, body: JSON.stringify(body) }))).json();
    for (let i = 0; i < 2; i++) {
      const result = await call(payload);
      if (result.results?.[0]?.status !== 'accepted') {
        throw Error('Mail reservation or delivery failed: ' + result.results?.[0]?.status);
      }
    }
    if (sends !== 1) throw Error('Duplicate delivery');
    const messages = await (await original(inbox + '/messages')).json();
    const match = messages.messages.find((msg: { Subject: string }) =>
      msg.Subject === payload.emails[0].subject
    );
    if (!match || match.To[0].Address !== to) throw Error('No matching Mailpit message');
    const receipt = await call({ orgId, lookup: run });
    if (receipt.event !== 'delivered') throw Error('Delivery lookup failed');
    const logs = await api('/rest/v1/email_logs?request_id=eq.' + run, token);
    if (logs.length !== 1 || logs[0].provider_event !== 'delivered') {
      throw Error('Incorrect persisted mail outcome');
    }
    const gmailId = crypto.randomUUID();
    const gmail = { orgId, provider: 'gmail', googleToken, sender,
      emails: [{ ...payload.emails[0], requestId: gmailId, subject: 'Gmail ' + run }] };
    if (!(await call(gmail)).error) throw Error('Resend approval must not authorize Gmail');
    Deno.env.set('GMAIL_ACCESS', 'members');
    if (!(await call({...gmail, orgId: crypto.randomUUID()})).error) throw Error('Non-member accepted');
    Deno.env.delete('RESEND_API_KEY');
    for (let i = 0; i < 2; i++) {
      const response = await call(gmail);
      if (response.results?.[0].status !== 'accepted') throw Error('Gmail delivery failed');
    }
    const gmailLogs = await api('/rest/v1/email_logs?request_id=eq.' + gmailId, token);
    if (gmailSends !== 1 || gmailLogs.length !== 1 || gmailLogs[0].provider_id !== 'gmail:local-google-id' ||
        JSON.stringify(gmailLogs).includes(googleToken)) throw Error('Gmail record or retry mismatch');
    const received = await (await original(inbox + '/messages')).json();
    if (!received.messages.some((m: { Subject: string }) => m.Subject === 'Gmail ' + run)) {
      throw Error('Gmail simulation missing from Mailpit');
    }
  } finally {
    globalThis.fetch = original;
  }
});
