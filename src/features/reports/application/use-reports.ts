import { useQuery } from '@tanstack/react-query';
import { reportRepository } from '@/features/reports/data/report.repository';

export const reportKeys = {
  financial: (startDate: string, endDate: string) =>
    ['reports', 'financial', startDate, endDate] as const,
};

export function useFinancialReportQuery(startDate: string, endDate: string, enabled = true) {
  return useQuery({
    queryKey: reportKeys.financial(startDate, endDate),
    queryFn: () => reportRepository.getFinancialReport(startDate, endDate),
    enabled: Boolean(startDate && endDate && enabled),
  });
}
