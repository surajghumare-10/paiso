-- Fix group expense insert + add expense type + add edit support

-- Add type column: 'expense' or 'income'
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'expense' CHECK (type IN ('expense', 'income'));

-- Drop broken expense_splits INSERT policy (references group_members recursively)
DROP POLICY IF EXISTS "Members can create expense splits" ON public.expense_splits;
DROP POLICY IF EXISTS "Expense owner can create splits" ON public.expense_splits;

-- New: expense owner can insert splits
CREATE POLICY "fix_splits_insert" ON public.expense_splits FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = expense_splits.expense_id AND e.created_by = auth.uid()
  )
);

-- Drop broken expense_splits UPDATE policy
DROP POLICY IF EXISTS "Members can update expense splits" ON public.expense_splits;

-- New: expense owner or group member can update splits
CREATE POLICY "fix_splits_update" ON public.expense_splits FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = expense_splits.expense_id
      AND (
        e.created_by = auth.uid()
        OR (e.group_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.group_members
          WHERE group_id = e.group_id AND user_id = auth.uid()
        ))
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = expense_splits.expense_id
      AND (
        e.created_by = auth.uid()
        OR (e.group_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.group_members
          WHERE group_id = e.group_id AND user_id = auth.uid()
        ))
      )
  )
);

-- Drop broken expense_splits DELETE policy
DROP POLICY IF EXISTS "Members can delete expense splits" ON public.expense_splits;

CREATE POLICY "fix_splits_delete" ON public.expense_splits FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = expense_splits.expense_id AND e.created_by = auth.uid()
  )
);
