-- PostgreSQL 15+. Keep unmatched legacy names for manual review.
alter table public.lead_snapshots
  drop constraint if exists lead_snapshots_user_id_fkey,
  add foreign key (user_id) references auth.users(id) on delete set null,
  add column assignee_id uuid,
  add column closed_at timestamptz,
  add unique (org_id,id),
  add foreign key (org_id,assignee_id) references public.organization_members(org_id,user_id)
    on delete set null (assignee_id);

with matches as (
  select l.id, (array_agg(m.user_id))[1] as uid
  from public.lead_snapshots l join public.organization_members m using(org_id)
  join public.profiles p on p.id=m.user_id
  where lower(trim(l.assigned_to)) = lower(coalesce(nullif(trim(p.username),''),split_part(p.email,'@',1)))
    and lower(trim(l.assigned_to)) not in ('unassigned','')
  group by l.id having count(*)=1
)
update public.lead_snapshots l set assignee_id=matches.uid,assigned_to=null from matches where matches.id=l.id;

-- Legacy timelines are client-authored. Skip invalid dates without losing valid closures.
create function pg_temp.tether_event_time(raw text) returns timestamptz
language plpgsql strict as $$
begin
  return raw::timestamptz;
exception when data_exception then
  return null;
end $$;

update public.lead_snapshots l set closed_at=(
  select pg_temp.tether_event_time(event->>'createdAt')
  from jsonb_array_elements(case when jsonb_typeof(l.timeline)='array' then l.timeline else '[]' end) event
  where event->>'action'=case l.status when 'Bought' then 'Deal Closed' else 'Lead Marked Lost' end
    and event->>'createdAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
  order by 1 desc nulls last limit 1
) where status in ('Bought','Lost');

drop function pg_temp.tether_event_time(text);

-- Reject inconsistent legacy links rather than silently destroying data.
alter table public.tasks
  add foreign key (org_id,assigned_to) references public.organization_members(org_id,user_id)
    on delete set null (assigned_to),
  add foreign key (org_id,lead_id) references public.lead_snapshots(org_id,id) on delete cascade;
alter table public.email_logs
  add foreign key (org_id,lead_id) references public.lead_snapshots(org_id,id) on delete set null (lead_id);

alter policy "Users can view their own organizations" on public.organizations
  using (id in (select public.get_user_orgs()));
alter policy "Users can insert org leads" on public.lead_snapshots
  with check (org_id in (select public.get_user_orgs()) and user_id=auth.uid());
alter policy "Users can update org leads" on public.lead_snapshots
  using (org_id in (select public.get_user_orgs()) and
    (user_id=auth.uid() or assignee_id=auth.uid() or public.get_user_role(org_id) in ('admin','owner')))
  with check (org_id in (select public.get_user_orgs()));
alter policy "Users can insert org tasks" on public.tasks
  with check (org_id in (select public.get_user_orgs()) and created_by=auth.uid());
alter policy "Users can update org tasks" on public.tasks
  using (org_id in (select public.get_user_orgs()) and
    (created_by=auth.uid() or assigned_to=auth.uid() or public.get_user_role(org_id) in ('admin','owner')))
  with check (org_id in (select public.get_user_orgs()));
alter policy "Users can delete org tasks" on public.tasks
  using (org_id in (select public.get_user_orgs()) and
    (created_by=auth.uid() or public.get_user_role(org_id) in ('admin','owner')));

revoke update on public.lead_snapshots,public.tasks,public.email_templates,public.organization_members,public.organizations,public.profiles from authenticated;
grant update (name,email,phone,source,status,archived,archived_at,notes,timeline,lead_score,service_type,company_name,assignee_id,revenue,invoice_url,lost_reason) on public.lead_snapshots to authenticated;
grant update (title,description,status,priority,due_date,assigned_to,lead_id) on public.tasks to authenticated;
grant update (name,subject,body,category) on public.email_templates to authenticated;
grant update (username,settings) on public.profiles to authenticated;
grant update (name,industry) on public.organizations to authenticated;
grant update (role) on public.organization_members to authenticated;
revoke insert on public.organization_members,public.organizations from authenticated;
alter policy "Users can insert org email templates" on public.email_templates
  with check (org_id in (select public.get_user_orgs()) and user_id=auth.uid());

create schema if not exists private;
create function private.stamp_record() returns trigger language plpgsql set search_path='' as $$
begin
  new.updated_at=clock_timestamp();
  if tg_table_name='lead_snapshots' then
    if tg_op='INSERT' or new.status is distinct from old.status then
      new.closed_at=case when new.status in ('Bought','Lost') then new.updated_at end;
    end if;
    if new.status is distinct from 'Lost' then new.lost_reason=null; end if;
    if tg_op='INSERT' or new.assignee_id is distinct from old.assignee_id then new.assigned_to=null; end if;
  end if;
  return new;
end $$;
create trigger stamp_lead before insert or update on public.lead_snapshots for each row execute function private.stamp_record();
create trigger stamp_task before insert or update on public.tasks for each row execute function private.stamp_record();

-- Replace shared read flags with recipient-specific rows, including old broadcasts.
insert into public.notifications(org_id,recipient_user_id,type,title,body,link_path,read_at,created_by,created_at)
select n.org_id,m.user_id,n.type,n.title,n.body,n.link_path,n.read_at,n.created_by,n.created_at
from public.notifications n join public.organization_members m using(org_id) where n.recipient_user_id is null;
delete from public.notifications where recipient_user_id is null;
alter table public.notifications alter column recipient_user_id set not null;
revoke insert,update,delete on public.notifications from authenticated;
grant update(read_at) on public.notifications to authenticated;
alter policy "Users can update org notifications" on public.notifications
  using (recipient_user_id=auth.uid() and org_id in (select public.get_user_orgs()))
  with check (recipient_user_id=auth.uid() and org_id in (select public.get_user_orgs()));
create index notifications_recipient on public.notifications(org_id,recipient_user_id,created_at desc);

create function private.notify_team() returns trigger language plpgsql security definer set search_path='' as $$
declare
  recipient uuid;
  kind text;
  label text;
  link text;
begin
  if tg_table_name='tasks' then
    if tg_op='UPDATE' and old.assigned_to is not distinct from new.assigned_to then return new; end if;
    recipient=new.assigned_to;
    kind='task_assigned';
    label='Task assigned: '||new.title;
    link='/tasks';
  else
    link='/leads/'||new.id;
    if tg_op='INSERT' or (new.status='Bought' and old.status is distinct from new.status) then
      kind=case when tg_op='INSERT' then 'new_lead' else 'deal_closed' end;
      insert into public.notifications(org_id,recipient_user_id,type,title,link_path)
        select new.org_id,m.user_id,kind,(case kind when 'new_lead' then 'New lead: ' else 'Deal closed: ' end)||coalesce(new.name,'Lead'),link
        from public.organization_members m where m.org_id=new.org_id
          and (kind<>'new_lead' or m.user_id is distinct from new.assignee_id or m.user_id=auth.uid());
    end if;
    if tg_op='UPDATE' and old.assignee_id is not distinct from new.assignee_id then return new; end if;
    recipient=new.assignee_id;
    kind='lead_assigned';
    label='Lead assigned: '||coalesce(new.name,'Lead');
  end if;
  if recipient is not null and recipient is distinct from auth.uid() then
    insert into public.notifications(org_id,recipient_user_id,type,title,link_path)
      values(new.org_id,recipient,kind,label,link);
  end if;
  return new;
end $$;
create trigger notify_lead after insert or update of status,assignee_id on public.lead_snapshots for each row execute function private.notify_team();
create trigger notify_task after insert or update of assigned_to on public.tasks for each row execute function private.notify_team();
