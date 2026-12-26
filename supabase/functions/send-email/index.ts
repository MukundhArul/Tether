const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

type Mail = { requestId: string; leadId: number; to: string; subject: string; body: string };
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// Gmail MIME envelopes accept exactly one plain address without display names or controls.
const plainAddress = /^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@[a-z0-9.-]+\.[a-z0-9-]+$/i;

function base64(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

// Fold encoded words at character boundaries, including multibyte names and emoji.
function gmailRaw(from: string, to: string, subject: string, body: string) {
  const words = subject.match(/.{1,10}/gsu) || [];
  const encoded = words.map(word => '=?UTF-8?B?' + base64(word) + '?=').join('\r\n ');
  const raw = [
    'From: ' + from, 'To: ' + to, 'Subject: ' + encoded,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '',
    base64(body.replace(/\r?\n/g, '\r\n')).match(/.{1,76}/g)?.join('\r\n'),
  ].join('\r\n');
  return btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function handler(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'POST required' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const auth = req.headers.get('Authorization');
  if (!auth) return jsonResponse({ error: 'Sign in required' }, 401);
  if (!url || !key) return jsonResponse({ error: 'Missing Supabase configuration' }, 503);
  const user = await fetch(url + '/auth/v1/user', { headers: { Authorization: auth, apikey: key } });
  if (!user.ok) return jsonResponse({ error: 'Invalid session' }, 401);
  const { id, email, email_confirmed_at } = await user.json();
  const payload = await req.text();
  if (payload.length > 600000) return jsonResponse({ error: 'Request too large' }, 413);
  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }
  const { orgId, emails, lookup } = parsed ?? {};
  if (
    typeof orgId !== 'string' || !uuid.test(orgId) ||
    (lookup !== undefined && emails !== undefined) ||
    (lookup === undefined && (!Array.isArray(emails) || !emails.length || emails.length > 50))
  ) {
    return jsonResponse({ error: 'Invalid batch' }, 400);
  }
  const gmail = parsed.provider === 'gmail';
  if (parsed.provider !== undefined && !gmail && parsed.provider !== 'resend') {
    return jsonResponse({ error: 'Unsupported provider' }, 400);
  }
  const allowed = (Deno.env.get(gmail ? 'GMAIL_ORG_IDS' : 'EMAIL_ORG_IDS') || '').split(',').map((item) => item.trim());
  if (gmail && Deno.env.get('GMAIL_ACCESS') === 'members') {
    // Check the caller through RLS before contacting Google. reserve_mail
    // independently checks membership and the lead at reservation time.
    if (!email_confirmed_at || !uuid.test(id)) return jsonResponse({ error: 'Confirm your account' }, 403);
    const member = await fetch(url + '/rest/v1/organization_members?select=user_id&org_id=eq.' +
      orgId + '&user_id=eq.' + id, {
      headers: { apikey: key, Authorization: auth },
    });
    if (!member.ok || (await member.json())[0]?.user_id !== id) {
      return jsonResponse({ error: 'Workspace membership required' }, 403);
    }
  } else if (!allowed.includes(orgId)) return jsonResponse({ error: 'Workspace not approved' }, 403);
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('EMAIL_FROM');
  let gmailFrom = '';
  if (gmail) {
    if (lookup !== undefined || typeof parsed.googleToken !== 'string' ||
        !/^[\x21-\x7e]{12,4096}$/.test(parsed.googleToken)) {
      return jsonResponse({ error: 'Reconnect Gmail' }, 400);
    }
    const profile = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: 'Bearer ' + parsed.googleToken },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!profile || profile.status === 429 || profile.status >= 500) {
      return jsonResponse({ error: 'Google account check unavailable' }, 503);
    }
    const account = profile.ok ? await profile.json() : null;
    if (!account?.email_verified || typeof account.email !== 'string' ||
        !plainAddress.test(account.email) || account.email !== parsed.sender) {
      return jsonResponse({ error: 'Reconnect Gmail' }, 401);
    }
    gmailFrom = account.email;
  }
  if (!gmail && (!apiKey || !from)) return jsonResponse({ error: 'Mail disabled' }, 503);
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  if (lookup !== undefined) {
    if (typeof lookup !== 'string' || !uuid.test(lookup)) {
      return jsonResponse({ error: 'Invalid request ID' }, 400);
    }
    const endpoint = url + '/rest/v1/email_logs?org_id=eq.' + orgId + '&request_id=eq.' + lookup;
    // Read through the caller's RLS policies. Never accept a provider ID from the client.
    const row = await fetch(endpoint + '&select=provider_id', {
      headers: { apikey: key, Authorization: auth },
    });
    if (!row.ok) return jsonResponse({ error: 'Cannot read message' }, 403);
    const providerId = (await row.json())[0]?.provider_id;
    if (!providerId || !uuid.test(providerId)) return jsonResponse({ error: 'Message unavailable' }, 404);
    const status = await fetch('https://api.resend.com/emails/' + providerId, {
      headers: { Authorization: 'Bearer ' + apiKey },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!status?.ok) return jsonResponse({ error: 'Provider status unavailable' }, 502);
    const event = (await status.json()).last_event;
    if (typeof event !== 'string') return jsonResponse({ error: 'Unknown event' }, 502);
    const saved = await fetch(endpoint, {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({ provider_event: event, bounced: event === 'bounced' }),
    });
    if (!saved.ok || !(await saved.json()).length) return jsonResponse({ error: 'Update failed' }, 502);
    return jsonResponse({ event });
  }
  const results = [];
  let paused = false;
  for (const item of emails as Mail[]) {
    const { requestId, leadId, to, subject, body } = item || {};
    if (paused) {
      results.push({ requestId: typeof requestId === 'string' ? requestId : null, status: 'skipped' });
      continue;
    }
    if (
      typeof requestId !== 'string' || !uuid.test(requestId) || !Number.isSafeInteger(leadId) ||
      typeof to !== 'string' || to.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to) ||
      (gmail && !plainAddress.test(to)) ||
      typeof subject !== 'string' || !subject.trim() || subject.length > 200 || /[\r\n]/.test(subject) ||
      typeof body !== 'string' || !body.trim() || body.length > 10000
    ) {
      results.push({ requestId: typeof requestId === 'string' ? requestId : null, status: 'failed' });
      continue;
    }
    try {
      const reservation = await fetch(url + '/rest/v1/rpc/reserve_mail', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          workspace: orgId,
          sender: id,
          request: requestId,
          lead: leadId,
          recipient: to,
          subject_line: subject,
          content: body,
        }),
      });
      if (!reservation.ok) {
        paused = reservation.status >= 500 || reservation.status === 429;
        results.push({ requestId, status: reservation.status >= 500 ? 'unknown' : 'failed' });
        continue;
      }
      const record = await reservation.json();
      if (record.status !== 'reserved') {
        results.push({ ...record, requestId });
        continue;
      }
      const res = gmail ? await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + parsed.googleToken,
        },
        body: JSON.stringify({ raw: gmailRaw(gmailFrom, to, subject, body) }),
      }) : await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + apiKey,
          'Idempotency-Key': requestId,
        },
        body: JSON.stringify({ from, to: [to], subject, text: body, reply_to: email }),
      });
      const providerId = res.ok ? (await res.json()).id : null;
      const messageId = providerId && gmail ? 'gmail:' + providerId : providerId;
      const status = messageId ? 'accepted' : res.status >= 400 && res.status < 500 ? 'failed' : 'unknown';
      const saved = await fetch(url + '/rest/v1/email_logs?request_id=eq.' + requestId, {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify({ status, provider_id: messageId }),
      });
      if (!saved.ok || !(await saved.json()).length) throw new Error('Unconfirmed result');
      results.push({ requestId, status, messageId });
      paused = status === 'unknown' || [401, 403, 429].includes(res.status);
    } catch {
      paused = true;
      results.push({ requestId, status: 'unknown' });
    }
  }
  return jsonResponse({ results, paused });
}
if (import.meta.main) Deno.serve(handler);
