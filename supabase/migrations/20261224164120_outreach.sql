alter table public.email_logs add column request_id uuid unique, add column provider_id text, add column provider_event text;
create index mail_limits on public.email_logs (org_id,sent_at desc);
alter policy "Users can insert org email logs" on public.email_logs
  with check (org_id in (select public.get_user_orgs()) and user_id=auth.uid()
    and status='logged' and provider_id is null and provider_event is null and request_id is null);
grant select,update on public.email_logs to service_role;
create sequence private.mail_id start 1;
-- Negative IDs keep server-generated rows separate from existing positive JS IDs.
create function public.reserve_mail(workspace uuid, sender uuid, request uuid, lead bigint,
  recipient text, subject_line text, content text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item public.email_logs;
  contact public.lead_snapshots;
begin
  perform pg_advisory_xact_lock(hashtext(sender::text));
  perform pg_advisory_xact_lock(1,hashtext(workspace::text));
  if not exists(select from public.organization_members where org_id=workspace and user_id=sender) then
    raise exception 'Membership required';
  end if;
  select * into item from public.email_logs where request_id=request;
  if found then
    if (item.org_id,item.user_id,item.lead_id,item.recipient_email,item.subject,item.body)
        is distinct from (workspace,sender,lead,recipient,subject_line,content) then raise exception 'Request mismatch'; end if;
    return jsonb_build_object('status',item.status,'messageId',item.provider_id);
  end if;
  select * into contact from public.lead_snapshots
    where id=lead and org_id=workspace and lower(trim(email))=lower(recipient) and not archived;
  if not found then raise exception 'Invalid contact'; end if;
  if (select count(*) from public.email_logs where request_id is not null and user_id=sender and sent_at>now()-interval '1 hour')>=100
    or (select count(*) from public.email_logs where request_id is not null and org_id=workspace and sent_at>now()-interval '1 hour')>=250
    then raise exception 'Hourly sending limit reached'; end if;
  insert into public.email_logs(id,org_id,user_id,lead_id,lead_name,recipient_email,subject,body,status,request_id)
    values(-nextval('private.mail_id'),workspace,sender,lead,contact.name,recipient,subject_line,content,'unknown',request);
  return '{"status":"reserved"}'::jsonb;
end $$;
revoke all on function public.reserve_mail(uuid,uuid,uuid,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.reserve_mail(uuid,uuid,uuid,bigint,text,text,text) to service_role;

-- Starter content is created once. Emptying a workspace's templates stays intentional.
create sequence private.template_id start 1;
create function private.starter_templates() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.email_templates(id,org_id,user_id,name,subject,body,category) values
    (-nextval('private.template_id'),new.id,new.created_by,'Follow-up','Following up on {service}','Hi {firstName}, how can I help with your questions about {service}?','follow-up'),
    (-nextval('private.template_id'),new.id,new.created_by,'Introduction','{service} for {company}','Hi {firstName}, would you like to schedule a short conversation about {service}?','introduction');
  return new;
end $$;
create trigger starter_templates after insert on public.organizations for each row execute function private.starter_templates();

do $$
begin
  if exists(select from pg_publication where pubname='supabase_realtime') then
    if not exists(select from pg_publication_tables where pubname='supabase_realtime' and tablename='email_logs') then
      alter publication supabase_realtime add table public.email_logs;
    end if;
    if not exists(select from pg_publication_tables where pubname='supabase_realtime' and tablename='email_templates') then
      alter publication supabase_realtime add table public.email_templates;
    end if;
  end if;
end $$;
