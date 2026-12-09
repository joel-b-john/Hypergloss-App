import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type { FinancialReport } from '@/features/reports/domain/report.types';

export const reportRepository = {
  async getFinancialReport(startDate: string, endDate: string): Promise<FinancialReport> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_financial_report', {
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (error || !data) {
      throw normalizeError(error, 'Failed to load financial report.');
    }

    return data as unknown as FinancialReport;
  },
};
