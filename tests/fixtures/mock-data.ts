import type { StaffProfile } from '@/features/auth/domain/auth.types';
import type { DashboardSummary } from '@/features/dashboard/domain/dashboard.types';

export const mockOwnerProfile: StaffProfile = {
  id: '00000000-0000-4000-8000-000000000001',
  full_name: 'Noah Silva',
  email: 'noah@hypergloss.com',
  phone: '+1 555 010 0001',
  role: 'owner',
  is_active: true,
  avatar_url: null,
  created_at: '2026-06-01T08:00:00Z',
  updated_at: '2026-06-01T08:00:00Z',
};

export const mockStaffProfile: StaffProfile = {
  id: '00000000-0000-4000-8000-000000000002',
  full_name: 'Alex Washer',
  email: 'alex@hypergloss.com',
  phone: '+1 555 010 0002',
  role: 'staff',
  is_active: true,
  avatar_url: null,
  created_at: '2026-06-01T08:00:00Z',
  updated_at: '2026-06-01T08:00:00Z',
};

export const mockDashboardSummary: DashboardSummary = {
  date: '2026-12-07',
  today_revenue: 4850,
  previous_revenue: 3980,
  today_orders: 22,
  previous_orders: 18,
  today_customers: 20,
  previous_customers: 16,
  today_avg_ticket: 220.45,
  previous_avg_ticket: 210.0,
  pulse: {
    queued: 4,
    in_progress: 6,
    quality_check: 2,
    ready: 4,
    delivered: 5,
    cancelled: 1,
    total: 22,
  },
};
