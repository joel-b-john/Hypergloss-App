import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type { DashboardSummary } from '@/features/dashboard/domain/dashboard.types';

export const dashboardRepository = {
  async getSummary(date?: string): Promise<DashboardSummary> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_dashboard_summary', {
      p_date: date ?? null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Failed to load dashboard metrics.');
    }

    return data as unknown as DashboardSummary;
  },
};
