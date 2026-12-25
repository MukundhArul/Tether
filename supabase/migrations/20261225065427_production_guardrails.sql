set local lock_timeout = '5s';

revoke truncate, references, trigger on public.organizations, public.profiles,
  public.organization_members, public.invitations, public.lead_snapshots, public.tasks,
  public.notifications, public.email_templates, public.email_logs from public, anon, authenticated;
revoke update, delete on public.email_logs from public, anon, authenticated;

-- Reserve negative IDs for the server sequences and delivery evidence for the provider.
alter policy "Users can insert org email logs" on public.email_logs with check (
  org_id in (select public.get_user_orgs()) and user_id = auth.uid() and id > 0
  and status = 'logged' and provider_id is null and provider_event is null
  and request_id is null and opened_at is null and bounced is not true
);
alter policy "Users can insert org email templates" on public.email_templates with check (
  org_id in (select public.get_user_orgs()) and user_id = auth.uid() and id > 0
);

-- Evaluate the session identity once per statement. Preserve row-dependent role checks.
do $$
declare p record;
begin
  for p in select * from pg_policies where schemaname = 'public'
    and tablename in ('organizations','profiles','organization_members','invitations',
      'lead_snapshots','tasks','notifications','email_templates','email_logs')
    and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    execute format('alter policy %I on public.%I', p.policyname, p.tablename)
      || coalesce(' using (' || replace(p.qual,'auth.uid()','(select auth.uid())') || ')','')
      || coalesce(' with check (' || replace(p.with_check,'auth.uid()','(select auth.uid())') || ')','');
  end loop;
end $$;

create index email_logs_sender_time on public.email_logs(user_id, sent_at desc);
create index email_logs_workspace_lead on public.email_logs(org_id, lead_id);
create index email_logs_lead on public.email_logs(lead_id);
create index email_templates_creator on public.email_templates(user_id);
create index invitations_creator on public.invitations(created_by);
create index invitations_workspace on public.invitations(org_id);
create index invitations_used_by on public.invitations(used_by);
create index leads_author on public.lead_snapshots(user_id);
create index leads_workspace_assignee on public.lead_snapshots(org_id, assignee_id);
create index notifications_creator on public.notifications(created_by);
create index notifications_recipient_id on public.notifications(recipient_user_id);
create index organizations_creator on public.organizations(created_by);
create index tasks_assignee on public.tasks(assigned_to);
create index tasks_creator on public.tasks(created_by);
create index tasks_lead on public.tasks(lead_id);
create index tasks_workspace_lead on public.tasks(org_id, lead_id);
create index tasks_workspace_assignee on public.tasks(org_id, assigned_to);
notify pgrst, 'reload schema';
