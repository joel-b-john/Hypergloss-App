import type { ExpenseCategory, PaymentMethod } from '@/core/supabase/database.types';

export interface TopServiceMetric {
  service_name: string;
  units_sold: number;
  total_revenue: number;
}

export interface ExpenseCategoryMetric {
  category: ExpenseCategory;
  total_amount: number;
}

export interface PaymentMethodMetric {
  method: PaymentMethod;
  total_amount: number;
  payment_count: number;
}

export interface FinancialReport {
  start_date: string;
  end_date: string;
  job_count: number;
  gross_billed: number;
  total_discounts: number;
  collected_revenue: number;
  outstanding_balance: number;
  total_expenses: number;
  net_cash_flow: number;
  top_services: TopServiceMetric[];
  expenses_by_category: ExpenseCategoryMetric[];
  payments_by_method: PaymentMethodMetric[];
}
