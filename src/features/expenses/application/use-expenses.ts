import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/application/use-auth';
import { expenseRepository } from '@/features/expenses/data/expense.repository';
import type { ExpenseFormInput } from '@/features/expenses/domain/expense.types';

export const expenseKeys = {
  all: ['expenses'] as const,
  list: (page: number) => ['expenses', 'list', page] as const,
};

export function useExpensesQuery(page = 0, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.list(page),
    queryFn: () => expenseRepository.list(page),
    enabled,
  });
}

export function useCreateExpenseMutation() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: (input: ExpenseFormInput) => {
      if (!profile) throw new Error('Not authenticated');
      return expenseRepository.create(input, profile.id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: expenseKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

export function useArchiveExpenseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => expenseRepository.archive(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: expenseKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}
