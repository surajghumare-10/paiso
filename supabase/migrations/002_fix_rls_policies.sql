-- NUCLEAR FIX: Drop ALL policies, disable RLS on group_members, recreate everything
-- Run this ENTIRE file in Supabase SQL Editor

-- ============================================================
-- STEP 1: Drop every single policy on every table
-- ============================================================

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s" ON public.%s', r.policyname, r.tablename);
  END LOOP;
END $$;

-- ============================================================
-- STEP 2: Disable RLS on group_members
-- ============================================================

ALTER TABLE public.group_members DISABLE ROW LEVEL SECURITY;

-- ============================================================
-- STEP 3: Recreate policies
-- ============================================================

-- profiles: anyone auth'd can read, own write
CREATE POLICY "p_profiles_select"
  ON public.profiles FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "p_profiles_update"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "p_profiles_insert"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- groups
CREATE POLICY "p_groups_select"
  ON public.groups FOR SELECT
  USING (
    created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = public.groups.id AND user_id = auth.uid()
    )
  );

CREATE POLICY "p_groups_insert"
  ON public.groups FOR INSERT
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "p_groups_update"
  ON public.groups FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "p_groups_delete"
  ON public.groups FOR DELETE
  USING (created_by = auth.uid());

-- group_invites
CREATE POLICY "p_invites_select"
  ON public.group_invites FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = public.group_invites.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "p_invites_insert"
  ON public.group_invites FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = public.group_invites.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "p_invites_select_own"
  ON public.group_invites FOR SELECT
  USING (email = (SELECT email FROM auth.users WHERE id = auth.uid()));

CREATE POLICY "p_invites_delete"
  ON public.group_invites FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = public.group_invites.group_id AND user_id = auth.uid()
    )
  );

-- expenses
CREATE POLICY "p_expenses_select"
  ON public.expenses FOR SELECT
  USING (
    created_by = auth.uid()
    OR (
      group_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = public.expenses.group_id AND user_id = auth.uid()
      )
    )
  );

CREATE POLICY "p_expenses_insert"
  ON public.expenses FOR INSERT
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "p_expenses_update"
  ON public.expenses FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "p_expenses_delete"
  ON public.expenses FOR DELETE
  USING (created_by = auth.uid());

-- expense_splits
CREATE POLICY "p_splits_select"
  ON public.expense_splits FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_splits.expense_id
        AND (
          e.created_by = auth.uid()
          OR (
            e.group_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.group_members
              WHERE group_id = e.group_id AND user_id = auth.uid()
            )
          )
        )
    )
  );

CREATE POLICY "p_splits_insert"
  ON public.expense_splits FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_splits.expense_id AND e.created_by = auth.uid()
    )
  );

CREATE POLICY "p_splits_update"
  ON public.expense_splits FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_splits.expense_id
        AND (
          e.created_by = auth.uid()
          OR (
            e.group_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.group_members
              WHERE group_id = e.group_id AND user_id = auth.uid()
            )
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_splits.expense_id
        AND (
          e.created_by = auth.uid()
          OR (
            e.group_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.group_members
              WHERE group_id = e.group_id AND user_id = auth.uid()
            )
          )
        )
    )
  );

CREATE POLICY "p_splits_delete"
  ON public.expense_splits FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_splits.expense_id AND e.created_by = auth.uid()
    )
  );

-- settlements
CREATE POLICY "p_settlements_select"
  ON public.settlements FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = public.settlements.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "p_settlements_insert"
  ON public.settlements FOR INSERT
  WITH CHECK (
    from_user = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = public.settlements.group_id AND user_id = auth.uid()
    )
  );
