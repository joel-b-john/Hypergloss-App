import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { paymentRepository } from '@/features/payments/data/payment.repository';
import type {
  RecordPaymentInput,
  VoidPaymentInput,
} from '@/features/payments/domain/payment.types';
import { washJobKeys } from '@/features/wash-jobs/application/use-wash-jobs';

export const paymentKeys = {
  all: ['payments'] as const,
  recent: (page: number) => ['payments', 'recent', page] as const,
  byJob: (washJobId: string) => ['payments', 'job', washJobId] as const,
};

export function useRecentPaymentsQuery(page = 0) {
  return useQuery({
    queryKey: paymentKeys.recent(page),
    queryFn: () => paymentRepository.listRecent(page),
  });
}

export function useJobPaymentsQuery(washJobId: string) {
  return useQuery({
    queryKey: paymentKeys.byJob(washJobId),
    queryFn: () => paymentRepository.listByWashJob(washJobId),
    enabled: Boolean(washJobId),
  });
}

export function useRecordPaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordPaymentInput) => paymentRepository.record(input),
    onSuccess: (payment) => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      void queryClient.invalidateQueries({ queryKey: paymentKeys.byJob(payment.wash_job_id) });
      void queryClient.invalidateQueries({ queryKey: washJobKeys.all });
      void queryClient.invalidateQueries({ queryKey: washJobKeys.detail(payment.wash_job_id) });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

export function useVoidPaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: VoidPaymentInput) => paymentRepository.voidPayment(input),
    onSuccess: (payment) => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      void queryClient.invalidateQueries({ queryKey: paymentKeys.byJob(payment.wash_job_id) });
      void queryClient.invalidateQueries({ queryKey: washJobKeys.all });
      void queryClient.invalidateQueries({ queryKey: washJobKeys.detail(payment.wash_job_id) });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}
