import { z } from 'zod';
import type { Database, ExpenseCategory } from '@/core/supabase/database.types';
import { fromCents, toCents } from '@/shared/utils/money';
import { positiveMoneySchema } from '@/shared/validation/common';

export type ExpenseRow = Database['public']['Tables']['expenses']['Row'];

export const EXPENSE_CATEGORY_OPTIONS: { value: ExpenseCategory; label: string }[] = [
  { value: 'supplies', label: 'Detailing Supplies' },
  { value: 'water_electricity', label: 'Water & Electricity' },
  { value: 'rent', label: 'Rent' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'salaries', label: 'Salaries' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'other', label: 'Other' },
];

export function sumExpenses(items: Pick<ExpenseRow, 'amount'>[]): number {
  const cents = items.reduce((acc, item) => acc + toCents(Number(item.amount)), 0);
  return fromCents(cents);
}

export const expenseFormSchema = z.object({
  category: z.enum([
    'supplies',
    'water_electricity',
    'rent',
    'equipment',
    'salaries',
    'maintenance',
    'marketing',
    'other',
  ]),
  title: z.string().trim().min(2, 'Expense title is required').max(120),
  amount: positiveMoneySchema,
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  vendor: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(400).optional(),
});

export type ExpenseFormInput = z.infer<typeof expenseFormSchema>;
