import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { useAuthStore } from '@/features/auth/application/auth.store';
import { LoginScreen } from '@/features/auth/presentation/LoginScreen';
import * as dashboardHooks from '@/features/dashboard/application/use-dashboard';
import { DashboardScreen } from '@/features/dashboard/presentation/DashboardScreen';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { mockDashboardSummary, mockOwnerProfile } from '../fixtures/mock-data';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
}));

describe('UI Components and Screens', () => {
  beforeEach(() => {
    useAuthStore.setState({
      initialized: true,
      isLoading: false,
      profile: null,
      shopSettings: null,
      authError: null,
    });
  });

  it('renders StatusBadge with expected label', async () => {
    await render(<StatusBadge label="In Progress" tone="info" />);
    expect(screen.getByText('In Progress')).toBeTruthy();
  });

  it('validates LoginScreen email and password inputs before submitting', async () => {
    await render(<LoginScreen />);

    await fireEvent.press(screen.getByText('Sign In'));

    await waitFor(() => {
      expect(screen.getByText('Enter a valid staff email address')).toBeTruthy();
      expect(screen.getByText('Password must be at least 6 characters')).toBeTruthy();
    });
  });

  it('renders DashboardScreen KPI metrics and Today Pulse counts', async () => {
    useAuthStore.setState({
      initialized: true,
      isLoading: false,
      profile: mockOwnerProfile,
      shopSettings: {
        id: true,
        shop_name: 'Hypergloss Studio',
        currency_code: 'INR',
        locale: 'en-IN',
        timezone: 'Asia/Kolkata',
        tax_rate_pct: 0,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      authError: null,
    });

    jest.spyOn(dashboardHooks, 'useDashboardSummaryQuery').mockReturnValue({
      data: mockDashboardSummary,
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    } as never);

    const qc = new QueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <DashboardScreen />
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Noah/)).toBeTruthy();
    expect(screen.getByText('Rs. 4,850.00')).toBeTruthy();
    expect(screen.getByText('Create Wash Job')).toBeTruthy();
    expect(screen.getByText("Today's Pulse")).toBeTruthy();
  });
});
