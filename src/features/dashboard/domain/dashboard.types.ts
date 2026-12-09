export interface DashboardPulse {
  queued: number;
  in_progress: number;
  quality_check: number;
  ready: number;
  delivered: number;
  cancelled: number;
  total: number;
}

export interface DashboardSummary {
  date: string;
  today_revenue: number;
  previous_revenue: number;
  today_orders: number;
  previous_orders: number;
  today_customers: number;
  previous_customers: number;
  today_avg_ticket: number;
  previous_avg_ticket: number;
  pulse: DashboardPulse;
}
