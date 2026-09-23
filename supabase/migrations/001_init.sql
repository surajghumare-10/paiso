-- PAISO Expense Splitting App - Database Schema
-- Run this in the Supabase SQL Editor

-- ============================================================
-- TABLES
-- ============================================================

create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create table public.groups (
  id uuid not null default gen_random_uuid() primary key,
  name text not null,
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.groups enable row level security;

-- RLS intentionally DISABLED on group_members.
-- Other tables query group_members in subqueries to check access.
-- Enabling RLS here causes infinite recursion.
create table public.group_members (
  group_id uuid references public.groups(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.expenses (
  id uuid not null default gen_random_uuid() primary key,
  group_id uuid references public.groups(id) on delete cascade,
  description text not null default '',
  amount numeric(12,2) not null check (amount > 0),
  paid_by uuid references public.profiles(id) on delete set null,
  category text not null default 'general',
  date date not null default current_date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.expenses enable row level security;

create table public.expense_splits (
  id uuid not null default gen_random_uuid() primary key,
  expense_id uuid references public.expenses(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  amount_owed numeric(12,2) not null check (amount_owed >= 0),
  settled boolean not null default false
);
alter table public.expense_splits enable row level security;

create table public.group_invites (
  id uuid not null default gen_random_uuid() primary key,
  group_id uuid references public.groups(id) on delete cascade not null,
  email text not null,
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, email)
);
alter table public.group_invites enable row level security;

create table public.settlements (
  id uuid not null default gen_random_uuid() primary key,
  group_id uuid references public.groups(id) on delete cascade not null,
  from_user uuid references public.profiles(id) on delete set null not null,
  to_user uuid references public.profiles(id) on delete set null not null,
  amount numeric(12,2) not null check (amount > 0),
  date date not null default current_date,
  created_at timestamptz not null default now()
);
alter table public.settlements enable row level security;

-- ============================================================
-- INDEXES
-- ============================================================

create index idx_group_members_user on public.group_members(user_id);
create index idx_group_members_group on public.group_members(group_id);
create index idx_expenses_group on public.expenses(group_id);
create index idx_expenses_created_by on public.expenses(created_by);
create index idx_expense_splits_expense on public.expense_splits(expense_id);
create index idx_expense_splits_user on public.expense_splits(user_id);
create index idx_group_invites_email on public.group_invites(email);
create index idx_settlements_group on public.settlements(group_id);

-- ============================================================
-- TRIGGER: Auto-create profile on signup
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', null)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- RLS POLICIES
-- ============================================================

-- profiles
create policy "Auth users can read profiles"
  on public.profiles for select
  using (auth.uid() is not null);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- groups
create policy "Members can view own groups"
  on public.groups for select
  using (
    created_by = auth.uid()
    or exists (
      select 1 from public.group_members gm
      where gm.group_id = public.groups.id and gm.user_id = auth.uid()
    )
  );

create policy "Authenticated users can create groups"
  on public.groups for insert
  with check (auth.uid() = created_by);

create policy "Creator can update group"
  on public.groups for update
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

create policy "Creator can delete group"
  on public.groups for delete
  using (created_by = auth.uid());

-- group_invites
create policy "Members can view group invites"
  on public.group_invites for select
  using (
    exists (
      select 1 from public.group_members gm
      where gm.group_id = public.group_invites.group_id and gm.user_id = auth.uid()
    )
  );

create policy "Members can create invites"
  on public.group_invites for insert
  with check (
    exists (
      select 1 from public.group_members gm
      where gm.group_id = public.group_invites.group_id and gm.user_id = auth.uid()
    )
  );

create policy "Users can view own invites"
  on public.group_invites for select
  using (email = (select email from auth.users where id = auth.uid()));

create policy "Members can delete invites"
  on public.group_invites for delete
  using (
    exists (
      select 1 from public.group_members gm
      where gm.group_id = public.group_invites.group_id and gm.user_id = auth.uid()
    )
  );

-- expenses
create policy "Members can view expenses"
  on public.expenses for select
  using (
    created_by = auth.uid()
    or (
      group_id is not null
      and exists (
        select 1 from public.group_members gm
        where gm.group_id = public.expenses.group_id and gm.user_id = auth.uid()
      )
    )
  );

create policy "Users can create expenses"
  on public.expenses for insert
  with check (created_by = auth.uid());

create policy "Creator can update expenses"
  on public.expenses for update
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

create policy "Creator can delete expenses"
  on public.expenses for delete
  using (created_by = auth.uid());

-- expense_splits
create policy "Members can view expense splits"
  on public.expense_splits for select
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and (
          e.created_by = auth.uid()
          or (
            e.group_id is not null
            and exists (
              select 1 from public.group_members gm
              where gm.group_id = e.group_id and gm.user_id = auth.uid()
            )
          )
        )
    )
  );

create policy "Expense owner can create splits"
  on public.expense_splits for insert
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id and e.created_by = auth.uid()
    )
  );

create policy "Members can update expense splits"
  on public.expense_splits for update
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and (
          e.created_by = auth.uid()
          or (
            e.group_id is not null
            and exists (
              select 1 from public.group_members gm
              where gm.group_id = e.group_id and gm.user_id = auth.uid()
            )
          )
        )
    )
  )
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and (
          e.created_by = auth.uid()
          or (
            e.group_id is not null
            and exists (
              select 1 from public.group_members gm
              where gm.group_id = e.group_id and gm.user_id = auth.uid()
            )
          )
        )
    )
  );

create policy "Creator can delete expense splits"
  on public.expense_splits for delete
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id and e.created_by = auth.uid()
    )
  );

-- settlements
create policy "Members can view settlements"
  on public.settlements for select
  using (
    exists (
      select 1 from public.group_members gm
      where gm.group_id = public.settlements.group_id and gm.user_id = auth.uid()
    )
  );

create policy "Members can create settlements"
  on public.settlements for insert
  with check (
    from_user = auth.uid()
    and exists (
      select 1 from public.group_members gm
      where gm.group_id = public.settlements.group_id and gm.user_id = auth.uid()
    )
  );

-- ============================================================
-- RPC: Get simplified balances for a group
-- ============================================================

create or replace function public.get_group_balances(target_group_id uuid)
returns table (
  from_user uuid,
  from_name text,
  to_user uuid,
  to_name text,
  amount numeric
)
language sql
security definer
stable
as $$
  with net_balances as (
    select
      es.user_id as debtor,
      e.paid_by as creditor,
      sum(es.amount_owed) as owed
    from public.expense_splits es
    join public.expenses e on e.id = es.expense_id
    where e.group_id = target_group_id
      and es.settled = false
      and es.user_id != e.paid_by
    group by es.user_id, e.paid_by
  ),
  netted as (
    select
      nb1.debtor as from_user,
      nb1.creditor as to_user,
      greatest(nb1.owed - coalesce(nb2.owed, 0), 0) as amount
    from net_balances nb1
    left join net_balances nb2
      on nb1.debtor = nb2.creditor and nb1.creditor = nb2.debtor
    where nb1.debtor < nb2.creditor or nb2.creditor is null
  )
  select
    n.from_user,
    pf.name as from_name,
    n.to_user,
    pt.name as to_name,
    n.amount
  from netted n
  join public.profiles pf on pf.id = n.from_user
  join public.profiles pt on pt.id = n.to_user
  where n.amount > 0.01
  order by n.amount desc;
$$;
