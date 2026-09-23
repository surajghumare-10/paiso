-- NUCLEAR RESET: Drop every policy on every table, disable group_members RLS, recreate all
-- Run this ONE BLOCK in Supabase SQL Editor

-- ========== DROP ALL POLICIES ==========

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Members can view profiles in shared groups" ON public.profiles;
DROP POLICY IF EXISTS "Auth users can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "p_profiles_select" ON public.profiles;
DROP POLICY IF EXISTS "p_profiles_update" ON public.profiles;
DROP POLICY IF EXISTS "p_profiles_insert" ON public.profiles;

DROP POLICY IF EXISTS "Members can view own groups" ON public.groups;
DROP POLICY IF EXISTS "Authenticated users can create groups" ON public.groups;
DROP POLICY IF EXISTS "Creator can update group" ON public.groups;
DROP POLICY IF EXISTS "Creator can delete group" ON public.groups;
DROP POLICY IF EXISTS "p_groups_select" ON public.groups;
DROP POLICY IF EXISTS "p_groups_insert" ON public.groups;
DROP POLICY IF EXISTS "p_groups_update" ON public.groups;
DROP POLICY IF EXISTS "p_groups_delete" ON public.groups;

DROP POLICY IF EXISTS "Members can view group members" ON public.group_members;
DROP POLICY IF EXISTS "Creator can add members" ON public.group_members;
DROP POLICY IF EXISTS "Users can join groups" ON public.group_members;
DROP POLICY IF EXISTS "Creator can remove members" ON public.group_members;
DROP POLICY IF EXISTS "Users can leave groups" ON public.group_members;

DROP POLICY IF EXISTS "Members can view group invites" ON public.group_invites;
DROP POLICY IF EXISTS "Members can create invites" ON public.group_invites;
DROP POLICY IF EXISTS "Users can view own invites" ON public.group_invites;
DROP POLICY IF EXISTS "Members can delete invites" ON public.group_invites;
DROP POLICY IF EXISTS "p_invites_select" ON public.group_invites;
DROP POLICY IF EXISTS "p_invites_insert" ON public.group_invites;
DROP POLICY IF EXISTS "p_invites_select_own" ON public.group_invites;
DROP POLICY IF EXISTS "p_invites_delete" ON public.group_invites;

DROP POLICY IF EXISTS "Members can view group expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can create expenses" ON public.expenses;
DROP POLICY IF EXISTS "Creator can update expenses" ON public.expenses;
DROP POLICY IF EXISTS "Creator can delete expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can view expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can create expenses" ON public.expenses;
DROP POLICY IF EXISTS "p_expenses_select" ON public.expenses;
DROP POLICY IF EXISTS "p_expenses_insert" ON public.expenses;
DROP POLICY IF EXISTS "p_expenses_update" ON public.expenses;
DROP POLICY IF EXISTS "p_expenses_delete" ON public.expenses;

DROP POLICY IF EXISTS "Members can view expense splits" ON public.expense_splits;
DROP POLICY IF EXISTS "Members can create expense splits" ON public.expense_splits;
DROP POLICY IF EXISTS "Members can update expense splits" ON public.expense_splits;
DROP POLICY IF EXISTS "Members can delete expense splits" ON public.expense_splits;
DROP POLICY IF EXISTS "Expense owner can create splits" ON public.expense_splits;
DROP POLICY IF EXISTS "p_splits_select" ON public.expense_splits;
DROP POLICY IF EXISTS "p_splits_insert" ON public.expense_splits;
DROP POLICY IF EXISTS "p_splits_update" ON public.expense_splits;
DROP POLICY IF EXISTS "p_splits_delete" ON public.expense_splits;

DROP POLICY IF EXISTS "Members can view settlements" ON public.settlements;
DROP POLICY IF EXISTS "Members can create settlements" ON public.settlements;
DROP POLICY IF EXISTS "p_settlements_select" ON public.settlements;
DROP POLICY IF EXISTS "p_settlements_insert" ON public.settlements;

-- ========== DISABLE RLS ON group_members ==========

ALTER TABLE public.group_members DISABLE ROW LEVEL SECURITY;

-- ========== VERIFY CLEAN STATE ==========

SELECT 'group_members policies' AS check_item, count(*) AS cnt FROM pg_policies WHERE schemaname = 'public' AND tablename = 'group_members';
SELECT 'group_members rls' AS check_item, relrowsecurity AS enabled FROM pg_class WHERE relname = 'group_members';

-- ========== RECREATE POLICIES ==========

-- profiles
CREATE POLICY "px_profiles_select" ON public.profiles FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "px_profiles_update" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "px_profiles_insert" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- groups
CREATE POLICY "px_groups_select" ON public.groups FOR SELECT USING (
  created_by = auth.uid()
  OR EXISTS (SELECT 1 FROM public.group_members WHERE group_id = public.groups.id AND user_id = auth.uid())
);
CREATE POLICY "px_groups_insert" ON public.groups FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "px_groups_update" ON public.groups FOR UPDATE USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "px_groups_delete" ON public.groups FOR DELETE USING (created_by = auth.uid());

-- group_invites
CREATE POLICY "px_invites_select" ON public.group_invites FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.group_members WHERE group_id = public.group_invites.group_id AND user_id = auth.uid())
);
CREATE POLICY "px_invites_insert" ON public.group_invites FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.group_members WHERE group_id = public.group_invites.group_id AND user_id = auth.uid())
);
CREATE POLICY "px_invites_select_own" ON public.group_invites FOR SELECT USING (email = (SELECT email FROM auth.users WHERE id = auth.uid()));
CREATE POLICY "px_invites_delete" ON public.group_invites FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.group_members WHERE group_id = public.group_invites.group_id AND user_id = auth.uid())
);

-- expenses
CREATE POLICY "px_expenses_select" ON public.expenses FOR SELECT USING (
  created_by = auth.uid()
  OR (group_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.group_members WHERE group_id = public.expenses.group_id AND user_id = auth.uid()))
);
CREATE POLICY "px_expenses_insert" ON public.expenses FOR INSERT WITH CHECK (created_by = auth.uid());
CREATE POLICY "px_expenses_update" ON public.expenses FOR UPDATE USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "px_expenses_delete" ON public.expenses FOR DELETE USING (created_by = auth.uid());

-- expense_splits
CREATE POLICY "px_splits_select" ON public.expense_splits FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_splits.expense_id AND (e.created_by = auth.uid() OR (e.group_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.group_members WHERE group_id = e.group_id AND user_id = auth.uid()))))
);
CREATE POLICY "px_splits_insert" ON public.expense_splits FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_splits.expense_id AND e.created_by = auth.uid())
);
CREATE POLICY "px_splits_update" ON public.expense_splits FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_splits.expense_id AND (e.created_by = auth.uid() OR (e.group_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.group_members WHERE group_id = e.group_id AND user_id = auth.uid()))))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_splits.expense_id AND (e.created_by = auth.uid() OR (e.group_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.group_members WHERE group_id = e.group_id AND user_id = auth.uid()))))
);
CREATE POLICY "px_splits_delete" ON public.expense_splits FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_splits.expense_id AND e.created_by = auth.uid())
);

-- settlements
CREATE POLICY "px_settlements_select" ON public.settlements FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.group_members WHERE group_id = public.settlements.group_id AND user_id = auth.uid())
);
CREATE POLICY "px_settlements_insert" ON public.settlements FOR INSERT WITH CHECK (
  from_user = auth.uid() AND EXISTS (SELECT 1 FROM public.group_members WHERE group_id = public.settlements.group_id AND user_id = auth.uid())
);

-- ========== FINAL VERIFY ==========

SELECT tablename, count(*) AS policy_count FROM pg_policies WHERE schemaname = 'public' GROUP BY tablename ORDER BY tablename;
