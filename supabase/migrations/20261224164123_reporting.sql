alter table public.organizations
  add column currency text not null default 'INR' check(currency in ('INR','USD','EUR','GBP','CAD','AUD')),
  add column stage_labels jsonb not null default '{}' check(jsonb_typeof(stage_labels)='object');
grant update(currency,stage_labels) on public.organizations to authenticated;

-- A currency is a unit of account. Existing numbers must never be silently relabelled.
create function private.check_currency() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.currency is distinct from old.currency and exists(select from public.lead_snapshots where org_id=old.id)
    then raise exception 'Choose the currency before adding leads. Existing amounts require a conversion migration.';
  end if;
  return new;
end $$;
create trigger check_currency before update of currency on public.organizations
  for each row execute function private.check_currency();

create view public.pipeline_totals with (security_invoker=true) as
  select org_id,status,count(*) as deals,sum(coalesce(revenue,0)) as amount
  from public.lead_snapshots where not coalesce(archived,false) group by org_id,status;
revoke all on public.pipeline_totals from public,anon;
grant select on public.pipeline_totals to authenticated;

create table public.workspace_history(
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  actor uuid default auth.uid(),
  entity text not null,
  record_id text not null,
  operation text not null,
  created_at timestamptz not null default now()
);
create index history_org_time on public.workspace_history(org_id,created_at desc);
alter table public.workspace_history enable row level security;
revoke all on public.workspace_history from public,anon,authenticated;
grant select on public.workspace_history to authenticated;
create policy history_read on public.workspace_history for select
  using(public.get_user_role(org_id) in ('owner','admin'));
create function private.log_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
  row_data jsonb;
  workspace uuid;
begin
  row_data=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  workspace=(row_data->>'org_id')::uuid;
  if exists(select from public.organizations where id=workspace) then
    insert into public.workspace_history(org_id,entity,record_id,operation)
      values(workspace,tg_table_name,row_data->>'id',tg_op);
  end if;
  return null;
end $$;
create trigger lead_history after insert or update or delete on public.lead_snapshots for each row execute function private.log_change();
create trigger task_history after insert or update or delete on public.tasks for each row execute function private.log_change();
create trigger team_history after insert or update or delete on public.organization_members for each row execute function private.log_change();
create trigger template_history after insert or update or delete on public.email_templates for each row execute function private.log_change();
notify pgrst,'reload schema';
