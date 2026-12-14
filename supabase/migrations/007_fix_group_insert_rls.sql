alter table public.group_members disable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'groups'
      and policyname = 'groups_insert_owner'
  ) then
    execute $sql$create policy "groups_insert_owner" on public.groups for insert to authenticated with check (created_by = auth.uid())$sql$;
  end if;
end $$;
