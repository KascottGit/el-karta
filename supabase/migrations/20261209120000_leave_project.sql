-- A member who is not the owner may remove their own membership (leave the project).
create policy "members leave projects" on public.project_members for delete to authenticated
  using (user_id = (select auth.uid()) and role <> 'owner');
