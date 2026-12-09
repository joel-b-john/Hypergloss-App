import { useQuery } from '@tanstack/react-query';
import { dashboardRepository } from '@/features/dashboard/data/dashboard.repository';

export const dashboardKeys = {
  summary: (date?: string) => ['dashboard', 'summary', date ?? 'today'] as const,
};

export function useDashboardSummaryQuery(date?: string) {
  return useQuery({
    queryKey: dashboardKeys.summary(date),
    queryFn: () => dashboardRepository.getSummary(date),
    staleTime: 15_000,
  });
}
