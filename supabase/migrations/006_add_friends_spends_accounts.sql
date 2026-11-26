create table if not exists public.friends (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  created_at timestamptz not null default now()
);
alter table public.friends enable row level security;

create table if not exists public.store_spends (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid references public.friends(id) on delete set null,
  store_name text not null default '',
  description text not null default '',
  amount numeric(12,2) not null check (amount > 0),
  date date not null default current_date,
  paid_by_me boolean not null default true,
  payment_method text not null default 'other',
  note text,
  settled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.store_spends enable row level security;

create table if not exists public.account_balances (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  credit_card_bill numeric(12,2) not null default 0,
  sbi numeric(12,2) not null default 0,
  airtel numeric(12,2) not null default 0,
  slice_savings numeric(12,2) not null default 0,
  cash numeric(12,2) not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.account_balances enable row level security;

create index if not exists idx_friends_user on public.friends(user_id);
create index if not exists idx_store_spends_user_date on public.store_spends(user_id, date desc);
create index if not exists idx_store_spends_friend on public.store_spends(friend_id);

do $$
declare
  p record;
begin
  for p in
    select * from (values
      ('friends', 'friends_owner_select', $sql$create policy "friends_owner_select" on public.friends for select using (auth.uid() = user_id)$sql$),
      ('friends', 'friends_owner_insert', $sql$create policy "friends_owner_insert" on public.friends for insert with check (auth.uid() = user_id)$sql$),
      ('friends', 'friends_owner_update', $sql$create policy "friends_owner_update" on public.friends for update using (auth.uid() = user_id) with check (auth.uid() = user_id)$sql$),
      ('friends', 'friends_owner_delete', $sql$create policy "friends_owner_delete" on public.friends for delete using (auth.uid() = user_id)$sql$),
      ('store_spends', 'store_spends_owner_select', $sql$create policy "store_spends_owner_select" on public.store_spends for select using (auth.uid() = user_id)$sql$),
      ('store_spends', 'store_spends_owner_insert', $sql$create policy "store_spends_owner_insert" on public.store_spends for insert with check (auth.uid() = user_id)$sql$),
      ('store_spends', 'store_spends_owner_update', $sql$create policy "store_spends_owner_update" on public.store_spends for update using (auth.uid() = user_id) with check (auth.uid() = user_id)$sql$),
      ('store_spends', 'store_spends_owner_delete', $sql$create policy "store_spends_owner_delete" on public.store_spends for delete using (auth.uid() = user_id)$sql$),
      ('account_balances', 'accounts_owner_select', $sql$create policy "accounts_owner_select" on public.account_balances for select using (auth.uid() = user_id)$sql$),
      ('account_balances', 'accounts_owner_insert', $sql$create policy "accounts_owner_insert" on public.account_balances for insert with check (auth.uid() = user_id)$sql$),
      ('account_balances', 'accounts_owner_update', $sql$create policy "accounts_owner_update" on public.account_balances for update using (auth.uid() = user_id) with check (auth.uid() = user_id)$sql$)
    ) as v(tbl, policy_name, sql)
  loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = p.tbl and policyname = p.policy_name
    ) then
      execute p.sql;
    end if;
  end loop;
end $$;
