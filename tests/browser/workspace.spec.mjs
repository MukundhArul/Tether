import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const real = !!process.env.LOCAL_SUPABASE_KEY;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const go = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
const screenshot = async (page, name) => {
  if (real || !process.env.REFRESH_SCREENSHOTS) return;
  await page.waitForTimeout(1100);
  await page.screenshot({ path: 'docs/screenshots/' + name + '.png', animations: 'disabled' });
};

// Exercise the same React app offline. CI repeats the flow with the Supabase stack.
async function fixture(page, gmail, extraDeals = 0) {
  if (gmail) {
    await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({
      contentType: 'application/javascript',
      body: `let grantCount = 0;
        window.google = { accounts: { oauth2: {
          initTokenClient: (options) => ({
            requestAccessToken() {
              if (options.scope !== 'email https://www.googleapis.com/auth/gmail.send' ||
                  options.include_granted_scopes !== false) throw Error('Unexpected OAuth scope');
              if (++grantCount === 1) options.error_callback({type:'popup_closed'});
              else options.callback({access_token:'fixture-gmail-token',expires_in:3600});
            }
          }),
          hasGrantedAllScopes: () => true,
          revoke: (_, done) => done(),
        }}};`,
    }));
    await page.route('https://www.googleapis.com/oauth2/v3/userinfo', route => route.fulfill({
      json: { email: 'alex@example.test', email_verified: true },
      headers: { 'Access-Control-Allow-Origin': '*' },
    }));
  }
  const user = {
    id: randomUUID(),
    email: 'alex@example.test',
    user_metadata: { username: 'Alex' },
    identities: [{}],
  };
  const org = { id: randomUUID(), name: 'Studio North' };
  const member = { id: randomUUID(), user_id: user.id, org_id: org.id, role: 'owner', organizations: org };
  const rows = {
    organization_members: [],
    profiles: [{ id: user.id, email: user.email, username: 'Alex', settings: {} }],
    tasks: [],
    notifications: [],
    email_templates: [],
    email_logs: [],
    lead_snapshots: [],
  };
  await page.route('http://127.0.0.1:54329/**', async (route) => {
    const req = route.request(), url = new URL(req.url()), table = url.pathname.split('/').at(-1);
    const json = (data) => route.fulfill({ json: data, headers: { 'Access-Control-Allow-Origin': '*' } });
    const body = req.postDataJSON();
    if (table === 'send-email') {
      expect(gmail).toBe(true);
      expect(body.provider).toBe('gmail');
      expect(body.sender).toBe('alex@example.test');
      expect(body.googleToken).toBe('fixture-gmail-token');
      expect(body.orgId).toBe(org.id);
      expect(body.emails).toHaveLength(1);
      const item = body.emails[0];
      expect(item.to).toBe('jamie@example.test');
      expect(item.body).toBe('Thanks for your time');
      return json({results:[{ requestId:item.requestId, status:'accepted', messageId:'gmail:offline' }]});
    }
    if (table === 'signup') {
      expect(url.searchParams.get('redirect_to')).toBe(new URL('/', page.url()).href);
      return json({
        user,
        access_token: 'fixture',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'fixture',
      });
    }
    if (table === 'user') return json(user);
    if (table === 'create_organization') {
      rows.organization_members = [member];
      rows.lead_snapshots = [
        'New',
        'Contacted',
        'Negotiating',
        'Bought',
        'Demo/Help Scheduled',
        'Lost',
        'Contacted',
      ].map((status, i) => {
        const created = new Date(Date.now() - [1, 2, 2, 2, 4, 5, 8][i] * 86400000).toISOString();
        return {
          id: i + 1,
          org_id: org.id,
          user_id: user.id,
          assignee_id: user.id,
          status,
          name:
            ['Sam Reed', 'Robin Lane', 'Chris Bell', 'Taylor Park', 'Dee Cole', 'River West', 'Ash Green'][i],
          company_name: ['Woven', 'Fieldwork', 'Atlas', 'Cove', 'Fern', 'Birch', 'Acorn'][i],
          phone: '202555010' + i,
          email: 'contact' + i + '@example.test',
          source: ['Website', 'Referral', 'LinkedIn'][i % 3],
          service_type: 'Consulting',
          lead_score: 9 - i,
          revenue: 12000 + i * 3500,
          created_at: created,
          closed_at: ['Lost', 'Bought'].includes(status) ? created : null,
          timeline: [{ action: 'Lead Created', createdAt: created }],
        };
      });
      for (let i = 0; i < extraDeals; i++) {
        rows.lead_snapshots.push({ ...rows.lead_snapshots[i % 4], id: 100 + i, name: 'Deal ' + i });
      }
      return json(org);
    }
    const list = rows[table] || [];
    if (req.method() === 'POST') {
      const items = [body].flat().map((x) => ({
        id: randomUUID(),
        created_at: new Date().toISOString(),
        ...x,
      }));
      list.unshift(...items);
      return json(items[0]);
    }
    if (req.method() === 'PATCH') {
      const record = list.find((x) => 'eq.' + x.id === url.searchParams.get('id'));
      return json(
        Object.assign(record, body, body.status === 'Bought' ? { closed_at: new Date().toISOString() } : {}),
      );
    }
    return json(list.slice(Number(url.searchParams.get('offset') || 0)));
  });
}

test('signup, onboarding, lead, note, email log, task, win and reload', async ({ page }) => {
  const gmail = Boolean(test.info().config.metadata.gmail);
  if (!real) await fixture(page, gmail);
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const ownerEmail = 'alex' + Date.now() + '@example.com';
  await page.goto('/sign-in');
  await screenshot(page, 'signin');
  await expect(page.getByLabel('Email address')).toBeVisible();
  await button(page, 'Show password').click();
  await expect(page.getByLabel('Password', {exact:true})).toHaveAttribute('type', 'text');
  await page.goto('/sign-up');
  await page.getByPlaceholder('johndoe').fill('Alex');
  await page.locator('input[type=email]').fill(ownerEmail);
  await page.locator('input[type=password]').fill(randomUUID() + '1A!');
  await button(page, 'Create Account').click();
  await page.getByPlaceholder('e.g. Acme Corp').fill('Studio North');
  await page.getByPlaceholder('e.g. B2B SaaS, Consulting').fill('Consulting');
  await button(page, 'Create Workspace').click();
  await button(page, 'New Lead').click();
  await page.getByPlaceholder('Full name').fill('Jamie Rivers');
  await page.getByPlaceholder('+91 9876543210').fill('2025550199');
  await page.getByPlaceholder('email@company.com').fill('jamie@example.test');
  await page.getByPlaceholder('15000').fill('75000');
  await button(page, 'Add Lead').click();
  await expect(page.getByRole('row').filter({ hasText: 'Jamie Rivers' })).toBeVisible();
  await screenshot(page, 'leads');
  await go(page, 'Pipeline');
  await screenshot(page, 'pipeline');
  await page.getByLabel('Search deals').fill('no match');
  await expect(page.getByText('Jamie Rivers', { exact: true })).toHaveCount(0);
  await button(page, 'Clear filters').click();
  await page.getByTitle('Collapse sidebar').click();
  await page.getByTitle('Expand sidebar').click();
  await page.getByText('Jamie Rivers', { exact: true }).first().click();
  await page.getByPlaceholder(/Log a call/).fill('Confirm proposal');
  await button(page, 'Save Note').click();
  await expect(page.getByText('Confirm proposal', { exact: true }).first()).toBeVisible();
  await button(page, 'Compose').click();
  await button(page, 'Custom Email').click();
  await page.getByPlaceholder('Email subject').fill('Proposal');
  await page.getByPlaceholder('Write your email here...').fill('Thanks for your time');
  if (gmail) {
    const connect = button(page, 'Connect Gmail');
    const send = button(page, 'Send Email');
    await expect(send).toBeDisabled();
    await connect.click();
    await expect(page.getByText(/Gmail was not connected/)).toBeVisible();
    await expect(send).toBeDisabled();
    await connect.click();
    await expect(page.getByText('From alex@example.test')).toBeVisible();
    await button(page, 'Disconnect').click();
    await expect(send).toBeDisabled();
    await connect.click();
    await send.click();
    await expect(page.getByText('Email Accepted')).toBeVisible();
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('fixture-gmail-token');
  } else {
    await button(page, 'Log Email').click();
    await expect(page.getByText('Email Logged')).toBeVisible();
  }
  await page.reload();
  await expect(page.getByText('Confirm proposal', { exact: true }).first()).toBeVisible();
  if (real) {
    await button(page, 'Archive').click();
    await button(page, 'Restore Lead').click();
    await expect(button(page, 'Archive')).toBeVisible();
    await go(page, 'Email');
    await button(page, 'New Template').click();
    await page.getByPlaceholder('e.g., Follow-up Email').fill('Post-demo check-in');
    await page.getByPlaceholder('e.g., Following Up on Your Interest').fill('Next steps');
    await page.getByPlaceholder(/Write your template/).fill('Thanks {firstName}');
    await button(page, 'Save Template').click();
    await expect(page.getByText('Post-demo check-in').first()).toBeVisible();
    await expect(page.getByText(/Invalid Date/)).toHaveCount(0);
    await page.getByLabel('Search templates').fill('Post-demo');
    await expect(page.getByText('Post-demo check-in').first()).toBeVisible();
    await go(page, 'History');
    await page.getByLabel('Search email history').fill('Proposal');
    await expect(page.getByText('Logged', { exact: true }).last()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Proposal' })).toBeVisible();
  }
  await go(page, 'Tasks');
  await button(page, 'New Task').click();
  await page.getByPlaceholder('e.g., Follow up with decision maker').fill('Review quote');
  await button(page, 'Create Task').click();
  await expect(page.getByText('Review quote').first()).toBeVisible();
  await page.getByRole('button', {name:/^Overdue ·/}).click();
  await expect(page.getByText('Review quote', { exact: true })).toHaveCount(0);
  await page.getByRole('button', {name:/^All tasks ·/}).click();
  await expect(page.getByText('Review quote').first()).toBeVisible();
  await go(page, 'Pipeline');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Search workspace' });
  await search.fill('Review quote');
  await search.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Show all tasks')).toBeVisible();
  await expect(page.getByText('Review quote').first()).toBeVisible();
  await button(page, 'Show all tasks').click();
  await go(page, 'Pipeline');
  await page.getByLabel('Move Jamie Rivers to stage').selectOption('Bought');
  await button(page, 'Confirm Win').click();
  await expect(page.getByLabel('Move Jamie Rivers to stage')).toHaveValue('Bought');
  await page.reload();
  await expect(page.getByLabel('Move Jamie Rivers to stage')).toHaveValue('Bought');
  await go(page, 'Overview');
  await expect(button(page, 'New Lead')).toBeVisible();
  await screenshot(page, 'dashboard');
  await page.locator('.stage-summary button[data-stage="Negotiating"]').click();
  await expect(page.getByRole('heading', { name: 'Negotiating', exact: true })).toBeFocused();
  await button(page, 'New Lead').click();
  await expect(page.getByPlaceholder('Full name')).toBeVisible();
  await button(page, 'Cancel').click();
  await go(page, 'Overview');
  await expect(button(page, 'Export CSV')).toBeVisible();
  if (real) {
    const download = page.waitForEvent('download');
    await button(page, 'Export CSV').click();
    const stream = await (await download).createReadStream();
    let csv = '';
    for await (const chunk of stream) csv += chunk;
    expect(csv).toContain('Jamie Rivers');
    await go(page, 'Leads');
    await page.locator('input[type=file]').setInputFiles('docs/demo.csv');
    await button(page, 'Import 4 Leads').click();
    await expect(page.getByRole('row').filter({ hasText: 'Taylor Park' })).toBeVisible();
    await go(page, 'Pipeline');
    const stage = page.getByLabel('Move Taylor Park to stage');
    await stage.selectOption('Lost');
    await button(page, 'Timing / Not Ready').click();
    await button(page, 'Confirm Lost').click();
    await expect(stage).toHaveValue('Lost');
    await stage.selectOption('Contacted');
    await expect(stage).toHaveValue('Contacted');
  }
  await go(page, 'Settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await screenshot(page, 'settings');
  if (real) {
    await button(page, 'Team & Members').click();
    await button(page, 'Generate Code').click();
    const code = await page.locator('code').filter({ hasText: /^[a-f0-9]{32}$/ }).first().innerText();
    const teammate = await page.context().browser().newPage({ baseURL: 'http://127.0.0.1:4187' });
    try {
      await teammate.goto('/sign-up');
      await teammate.getByPlaceholder('johndoe').fill('Morgan');
      await teammate.locator('input[type=email]').fill('morgan' + Date.now() + '@example.com');
      await teammate.locator('input[type=password]').fill(randomUUID() + '1A!');
      await button(teammate, 'Create Account').click();
      await button(teammate, 'Join Org').click();
      await teammate.getByPlaceholder('Paste your invite code here').fill(code);
      await button(teammate, 'Join Workspace').click();
      await expect(button(teammate, 'New Lead')).toBeVisible();
      await go(teammate, 'Pipeline');
      await expect(teammate.getByText('Jamie Rivers', { exact: true })).toBeVisible();
      await expect(teammate.getByLabel('Move Jamie Rivers to stage')).toHaveCount(0);
      await page.reload();
      await go(page, 'Overview');
      await button(page, 'New Lead').click();
      await page.getByPlaceholder('Full name').fill('Lee Avery');
      await page.getByPlaceholder('+91 9876543210').fill('2025550188');
      await page.locator('select[name=assignedTo]').selectOption({ label: 'Morgan (member)' });
      await button(page, 'Add Lead').click();
      await expect(teammate.getByLabel('Move Lee Avery to stage')).toBeVisible({ timeout: 12000 });
      await teammate.getByLabel('Move Lee Avery to stage').selectOption('Contacted');
      await expect(teammate.getByLabel('Move Lee Avery to stage')).toHaveValue('Contacted');
      await teammate.getByTitle('Follow-ups & Alerts').click();
      await expect(teammate.getByText('Lead assigned: Lee Avery')).toBeVisible();
      await button(teammate, 'Mark all read').click();
      await teammate.goto('/onboarding');
      await button(teammate, 'Create Org').click();
      await teammate.getByPlaceholder('e.g. Acme Corp').fill('Separate workspace');
      await teammate.getByPlaceholder('e.g. B2B SaaS, Consulting').fill('Consulting');
      await button(teammate, 'Create Workspace').click();
      await expect(button(teammate, 'Separate workspace')).toBeVisible();
      await go(teammate, 'Pipeline');
      await expect(teammate.getByText('Jamie Rivers', { exact: true })).toHaveCount(0);
    } finally {
      await teammate.close();
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, 'Leads');
  await expect(page.getByRole('heading', { name: 'Lead directory' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTitle('Switch to dark mode').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  for (const section of ['Pipeline', 'Tasks', 'Overview', 'Email', 'Settings']) {
    await go(page, section);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: section }).toBeLessThanOrEqual(390);
    if (section === 'Pipeline') await screenshot(page, 'mobile-pipeline');
    if (section === 'Overview') {
      const revenue = page.getByRole('region', { name: 'Cumulative closed revenue' });
      await expect(revenue).toBeVisible();
      await revenue.getByRole('button', { name: '30D' }).click();
      await expect(revenue.getByRole('button', { name: '30D' })).toHaveAttribute('aria-pressed', 'true');
      await revenue.getByRole('button', { name: '7D' }).click();
      await screenshot(page, 'mobile-dashboard');
    }
  }
  await page.getByTitle('Switch to light mode').click();
  await go(page, 'Overview');
  for (const width of [320, 430]) {
    await page.setViewportSize({width, height: 820});
    await expect(page.getByRole('region', {name: 'Cumulative closed revenue'})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await button(page, 'Pipeline').click();
    await expect(page.getByRole('heading', {name: 'Sales pipeline'})).toBeVisible();
    await go(page, 'Overview');
  }
  await page.setViewportSize({width: 390, height: 844});
  await screenshot(page, 'mobile-light');
  if (real) await checkRecovery(page, ownerEmail);
  expect(errors).toEqual([]);
});

async function checkRecovery(page, email) {
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/tasks');
  await button(page, 'Forgot password?').click();
  await page.locator('input[type=email]').fill(email);
  await button(page, 'Send Reset Link').click();
  await expect(page.getByText(/a password reset link has been sent/)).toBeVisible();
  const inbox = process.env.TETHER_WSL ? 'http://127.0.0.1:14324/api/v1' : 'http://127.0.0.1:54324/api/v1';
  let message;
  await expect.poll(async () => {
    const result = await page.request.get(inbox + '/messages');
    const { messages } = await result.json();
    message = messages.find((m) => m.To.some((recipient) => recipient.Address === email));
    return Boolean(message);
  }, { timeout: 15000 }).toBeTruthy();
  const mail = await (await page.request.get(inbox + '/message/' + message.ID)).json();
  const link = mail.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/i)?.[1]?.replaceAll('&amp;', '&');
  if (!link || !['http://127.0.0.1:54321', 'http://localhost:54321'].includes(new URL(link).origin)) {
    throw Error('Missing local recovery link');
  }
  await page.goto(process.env.TETHER_WSL ? link.replace(new URL(link).origin, 'http://127.0.0.1:14321') : link);
  const password = randomUUID() + 'Z4!';
  await page.locator('input[type=password]').first().fill(password);
  await page.locator('input[type=password]').last().fill(password);
  await button(page, 'Update Password').click();
  await expect(page.getByText('Password updated')).toBeVisible();
  await expect(button(page, 'New Lead')).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/sign-in');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await button(page, 'Sign in').click();
  await expect(button(page, 'New Lead')).toBeVisible();
}

test('populated pipeline moves before the server replies and rolls back failed saves', async ({ page }) => {
  test.skip(real, 'Uses a controlled offline write response');
  await fixture(page, false, 100);
  await page.goto('/sign-up');
  await page.getByPlaceholder('johndoe').fill('Alex');
  await page.locator('input[type=email]').fill('board@example.com');
  await page.locator('input[type=password]').fill(randomUUID() + '1A!');
  await button(page, 'Create Account').click();
  await page.getByPlaceholder('e.g. Acme Corp').fill('Board QA');
  await page.getByPlaceholder('e.g. B2B SaaS, Consulting').fill('Consulting');
  await button(page, 'Create Workspace').click();
  await go(page, 'Pipeline');
  const stage = page.getByLabel('Move Sam Reed to stage');
  const card = page.getByRole('heading', { name: 'Sam Reed' });
  const target = page.getByRole('heading', { name: 'Robin Lane' });
  await expect(stage).toHaveValue('New');
  await expect(page.locator('.deal-board h4')).toHaveCount(107);
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  await page.route('**/rest/v1/lead_snapshots*', async route => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    await waiting;
    return route.fulfill({ status: 403, json: { message: 'Test write denied' },
      headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  try {
    await card.dragTo(target);
    await expect(stage).toHaveValue('Contacted');
    await expect(stage).toBeDisabled();
    await expect(page.locator('[data-drop-target], [data-dragging]')).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByText('Test write denied')).toBeVisible();
  await expect(stage).toHaveValue('New');
  await expect(stage).toBeEnabled();
  await page.unroute('**/rest/v1/lead_snapshots*');
  await card.dragTo(target);
  await expect(stage).toHaveValue('Contacted');
  await expect(stage).toBeEnabled();
  await page.reload();
  await expect(stage).toHaveValue('Contacted');

  await page.getByLabel('Search deals').fill('Sam Reed');
  await button(page, 'New Lead').click();
  await page.getByPlaceholder('Full name').fill('Casey Lane');
  await page.getByPlaceholder('+91 9876543210').fill('2025550167');
  await button(page, 'Add Lead').click();
  await expect(page.getByLabel('Search deals')).toHaveValue('');
  await expect(page.getByLabel('Move Casey Lane to stage')).toHaveValue('New');
});
