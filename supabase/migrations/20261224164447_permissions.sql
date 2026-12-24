-- Auth invokes the signup trigger internally. Only signed-in users need the RLS helpers.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.get_user_orgs(), public.get_user_role(uuid) from public, anon;
grant execute on function public.get_user_orgs(), public.get_user_role(uuid) to authenticated;
notify pgrst, 'reload schema';
