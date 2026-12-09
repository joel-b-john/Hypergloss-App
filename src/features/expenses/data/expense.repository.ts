import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type { ExpenseFormInput, ExpenseRow } from '@/features/expenses/domain/expense.types';

export const expenseRepository = {
  async list(page = 0, pageSize = 40): Promise<ExpenseRow[]> {
    const supabase = getSupabaseClient();
    const from = page * pageSize;
    const to = from + pageSize - 1;

    const { data, error } = await supabase
      .from('expenses')
      .select(
        'id, category, title, amount, expense_date, vendor, receipt_path, notes, is_archived, recorded_by, created_at, updated_at',
      )
      .eq('is_archived', false)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw normalizeError(error, 'Failed to load expenses.');
    }
    return data ?? [];
  },

  async create(input: ExpenseFormInput, actorId: string): Promise<ExpenseRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('expenses')
      .insert({
        category: input.category,
        title: input.title.trim(),
        amount: Number(input.amount.toFixed(2)),
        expense_date: input.expenseDate,
        vendor: input.vendor?.trim() || null,
        notes: input.notes?.trim() || null,
        recorded_by: actorId,
      })
      .select()
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Could not save expense.');
    }
    return data;
  },

  async archive(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('expenses').update({ is_archived: true }).eq('id', id);
    if (error) {
      throw normalizeError(error, 'Could not archive expense.');
    }
  },
};
