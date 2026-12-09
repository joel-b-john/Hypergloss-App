import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId } from 'react';
import { isSupabaseConfigured } from '@/core/config/env';
import { getSupabaseClient } from '@/core/supabase/client';
import type { WashJobStatus } from '@/core/supabase/database.types';
import { washJobRepository } from '@/features/wash-jobs/data/wash-job.repository';
import type { CreateWashJobInput } from '@/features/wash-jobs/domain/wash-job.rules';

export const washJobKeys = {
  all: ['wash-jobs'] as const,
  list: (status: string, search: string, page: number) =>
    ['wash-jobs', 'list', status, search, page] as const,
  detail: (id: string) => ['wash-jobs', 'detail', id] as const,
};

export function useWashJobsQuery(
  status: WashJobStatus | 'all' | 'active' = 'all',
  search = '',
  page = 0,
) {
  return useQuery({
    queryKey: washJobKeys.list(status, search, page),
    queryFn: () => washJobRepository.list({ status, search, page, pageSize: 30 }),
  });
}

export function useWashJobDetailQuery(id: string) {
  return useQuery({
    queryKey: washJobKeys.detail(id),
    queryFn: () => washJobRepository.getById(id),
    enabled: Boolean(id),
  });
}

export function useCreateWashJobMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWashJobInput) => washJobRepository.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: washJobKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

export function useTransitionWashJobMutation(washJobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      nextStatus: WashJobStatus;
      note?: string;
      assignedStaffId?: string | null;
    }) =>
      washJobRepository.transitionStatus({
        washJobId,
        nextStatus: params.nextStatus,
        note: params.note,
        assignedStaffId: params.assignedStaffId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: washJobKeys.all });
      void queryClient.invalidateQueries({ queryKey: washJobKeys.detail(washJobId) });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

/**
 * Subscribes to live wash_jobs changes and invalidates cached queries cleanly on unmount.
 */
export function useWashJobsRealtime(enabled = true): void {
  const queryClient = useQueryClient();
  const channelId = useId();

  useEffect(() => {
    if (!enabled || !isSupabaseConfigured()) {
      return;
    }

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`wash_jobs_live_${channelId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wash_jobs' }, () => {
        void queryClient.invalidateQueries({ queryKey: washJobKeys.all });
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [channelId, enabled, queryClient]);
}
