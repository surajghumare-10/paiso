-- Fix: Allow users to read their own personal expenses AND group expenses
-- The old "Members can view group expenses" policy doesn't match group_id = null

-- Drop the broken expenses SELECT policy
DROP POLICY IF EXISTS "Members can view group expenses" ON public.expenses;

-- New SELECT policy: own expenses OR group member
CREATE POLICY "fix_expenses_select" ON public.expenses FOR SELECT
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

-- Same fix for expense_splits SELECT
DROP POLICY IF EXISTS "Members can view expense splits" ON public.expense_splits;

CREATE POLICY "fix_splits_select" ON public.expense_splits FOR SELECT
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

-- Also fix profiles — old policy uses group_members subquery which recurses
DROP POLICY IF EXISTS "Members can view profiles in shared groups" ON public.profiles;

CREATE POLICY "fix_profiles_select" ON public.profiles FOR SELECT
USING (auth.uid() IS NOT NULL);
