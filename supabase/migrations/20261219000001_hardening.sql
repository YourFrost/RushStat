-- Trigger functions must not be callable through the API.
revoke execute on function public.handle_new_user() from authenticated, anon, public;
revoke execute on function public.add_owner_as_member() from authenticated, anon, public;

-- INSERT ... RETURNING checks the SELECT policy before the AFTER trigger adds the
-- owner as member, so the owner must be able to read their own group directly.
drop policy groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_group_member(id));
