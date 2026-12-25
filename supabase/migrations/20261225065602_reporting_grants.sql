-- Hosted default grants may include writes on newly created views.
revoke all on public.pipeline_totals from authenticated;
grant select on public.pipeline_totals to authenticated;
