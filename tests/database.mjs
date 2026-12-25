import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const db = new PGlite();
const [owner, member, other, outsider] = Array.from({ length: 4 }, () => randomUUID());
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const login = async (user) =>
  db.exec("reset role; set role authenticated; set request.jwt.claim.sub='" + user + "'");
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
    $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
  `);
  const [baseline, ...upgrades] = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort();
  const migrate = (file) => db.exec(readFileSync('supabase/migrations/' + file, 'utf8'));
  await migrate(baseline);
  await db.exec('grant truncate, references, trigger on public.email_logs to authenticated');
  await db.exec('begin');
  const legacy = randomUUID();
  for (const [id, username] of [[owner, 'Owner'], [member, 'Sam'], [other, 'Sam']]) {
    await query(
      "insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,jsonb_build_object('username',$3::text))",
      [id, id + '@example.test', username],
    );
  }
  await query("insert into organizations(id,name) values ($1,'Legacy')", [legacy]);
  await query(
    "insert into organization_members(org_id,user_id,role) values ($1,$2,'owner'),($1,$3,'member'),($1,$4,'member')",
    [legacy, owner, member, other],
  );
  await query(
    `insert into lead_snapshots(id,org_id,assigned_to,status,timeline) values
    (1,$1,' Owner ','Bought',$2),(2,$1,'Sam','Lost','[]'),(3,$1,'Former member','Bought','[]')`,
    [
      legacy,
      JSON.stringify([
        { action: 'Deal Closed', createdAt: '2026-01-20T12:00:00Z' },
        { action: 'Deal Closed', createdAt: '2026-11-10T09:00:00Z' },
        { action: 'Note Added', createdAt: '2026-12-01T08:00:00Z' },
        { action: 'Deal Closed', createdAt: '2026-13-10T09:00:00Z' },
      ]),
    ],
  );
  await query("insert into notifications(org_id,type,title) values ($1,'new_lead','Legacy alert')", [legacy]);
  for (const file of upgrades) await migrate(file);
  assert.deepEqual(await query(`
    select proname from pg_proc where pronamespace='public'::regnamespace and prosecdef
    and (has_function_privilege('anon',oid,'EXECUTE') or
      (proname='handle_new_user' and has_function_privilege('authenticated',oid,'EXECUTE')))
  `), []);
  const old = await query('select assignee_id,assigned_to,closed_at from lead_snapshots order by id');
  assert.equal(old[0].assignee_id, owner);
  assert.equal(old[0].closed_at.toISOString(), '2026-11-10T09:00:00.000Z');
  assert.deepEqual(old.slice(1).map((row) => [row.assignee_id, row.assigned_to]), [[null, 'Sam'], [
    null,
    'Former member',
  ]]);
  assert.equal((await query('select distinct recipient_user_id from notifications')).length, 3);
  await db.exec('rollback');
  console.log('Existing workspace upgrade passed');
  for (const file of upgrades) await migrate(file);
  for (const user of [owner, member, other, outsider]) {
    await query('insert into auth.users(id,email) values ($1,$2)', [user, user + '@example.test']);
  }
  await login(owner);
  const [{ id: org }] = await query("select id from create_organization('Example')");
  for (const user of [member, other]) {
    await login(owner);
    const token = randomUUID();
    await query("insert into invitations(org_id,role,token,created_by) values ($1,'member',$2,auth.uid())", [
      org,
      token,
    ]);
    await login(user);
    await query('select accept_invitation($1)', [token]);
    await assert.rejects(query('select accept_invitation($1)', [token]), /already been used/);
  }
  await login(owner);
  await query("update organizations set currency='USD' where id=$1", [org]);
  await login(other);
  await query(
    "insert into lead_snapshots(id,org_id,user_id,assignee_id,name,status) values (1,$1,auth.uid(),$2,'Demo','New')",
    [org, member],
  );
  await query("insert into tasks(org_id,created_by,title,lead_id) values ($1,auth.uid(),'Call',1)", [org]);
  await login(owner);
  await assert.rejects(
    query("update organizations set currency='EUR' where id=$1", [org]),
    /conversion migration/,
  );
  assert.ok((await query('select * from workspace_history')).length);
  await login(member);
  assert.deepEqual(await query('select * from workspace_history'), []);
  assert.equal((await query("select * from notifications where type='lead_assigned'")).length, 1);
  assert.equal((await query("update tasks set status='completed' returning id")).length, 0);
  assert.equal((await query('delete from lead_snapshots returning id')).length, 0);
  await assert.rejects(query('update lead_snapshots set user_id=auth.uid()'), /permission denied/);
  const [win] = await query("update lead_snapshots set status='Bought' returning closed_at,updated_at");
  assert.ok(win.closed_at);
  await query("update lead_snapshots set notes='[{}]'");
  assert.deepEqual((await query('select closed_at from lead_snapshots'))[0].closed_at, win.closed_at);
  assert.equal(
    (await query("update lead_snapshots set status='Lost' where updated_at=$1 returning id", [
      win.updated_at,
    ])).length,
    0,
  );
  await query('update notifications set read_at=now()');
  await login(owner);
  assert.equal(
    (await query("select id from notifications where type='deal_closed' and read_at is null")).length,
    1,
  );
  await query("update lead_snapshots set status='Lost', lost_reason='Timing'");
  assert.deepEqual(
    (await query("update lead_snapshots set status='New' returning lost_reason,closed_at"))[0],
    { lost_reason: null, closed_at: null },
  );
  await assert.rejects(query('update tasks set assigned_to=$1', [outsider]), /foreign key/);
  await query("update lead_snapshots set email='test@example.test'");
  const requestId = randomUUID();
  assert.equal((await query("select has_table_privilege('email_logs','truncate, references, trigger') as extra"))[0].extra, false);
  const log = "insert into email_logs(id,org_id,user_id,lead_id,recipient_email,subject,body,status,bounced) values ($1,$2,auth.uid(),1,'test@example.test','Intro','Hello','logged',$3)";
  await assert.rejects(query(log, [-1, org, false]), /row-level security/);
  await assert.rejects(query(log, [1, org, true]), /row-level security/);
  await query(log, [1, org, false]);
  const reserve = "select reserve_mail($1,$2,$3,1,'test@example.test','Intro','Hello') as result";
  await assert.rejects(query(reserve, [org, member, requestId]), /permission denied/);
  await db.exec('reset role; set role service_role');
  assert.equal((await query(reserve, [org, member, requestId]))[0].result.status, 'reserved');
  assert.equal((await query(reserve, [org, member, requestId]))[0].result.status, 'unknown');
  await assert.rejects(query(reserve, [org, outsider, randomUUID()]), /Membership required/);
  await login(outsider);
  assert.deepEqual(await query('select * from pipeline_totals'), []);
  assert.deepEqual(await query('select * from lead_snapshots'), []);
  const [{ id: second }] = await query("select id from create_organization('Other')");
  await assert.rejects(
    query("insert into tasks(org_id,created_by,title,lead_id) values ($1,auth.uid(),'Cross',1)", [second]),
    /foreign key/,
  );
  await login(owner);
  await query('select transfer_organization_ownership($1,$2)', [org, member]);
  assert.equal((await query('select get_user_role($1) as role', [org]))[0].role, 'admin');
  await db.exec("reset role; delete from auth.users where id='" + other + "'");
  assert.equal((await query('select user_id from lead_snapshots'))[0].user_id, null);
  console.log('Database migrations and workspace policy checks passed');
} catch (e) {
  console.error(e.message, e.detail, e.where, e.stack?.split('\n').at(-1));
  process.exitCode = 1;
} finally {
  await db.close();
}
