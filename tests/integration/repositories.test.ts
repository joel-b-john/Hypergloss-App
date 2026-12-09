import * as supabaseClientModule from '@/core/supabase/client';
import { attendanceRepository } from '@/features/attendance/data/attendance.repository';
import { authRepository } from '@/features/auth/data/auth.repository';
import { dashboardRepository } from '@/features/dashboard/data/dashboard.repository';
import { paymentRepository } from '@/features/payments/data/payment.repository';
import { reportRepository } from '@/features/reports/data/report.repository';
import { serviceRepository } from '@/features/services/data/service.repository';
import { staffRepository } from '@/features/staff/data/staff.repository';
import { washJobRepository } from '@/features/wash-jobs/data/wash-job.repository';
import { mockDashboardSummary, mockOwnerProfile } from '../fixtures/mock-data';

describe('Repository integration contracts with Supabase client', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects and signs out deactivated staff immediately on sign-in', async () => {
    const signOutMock = jest.fn(async () => ({ error: null }));
    const singleProfileMock = jest.fn(async () => ({
      data: { ...mockOwnerProfile, is_active: false },
      error: null,
    }));

    const fakeClient = {
      auth: {
        signInWithPassword: jest.fn(async () => ({
          data: { user: { id: mockOwnerProfile.id } },
          error: null,
        })),
        signOut: signOutMock,
      },
      from: jest.fn(() => ({
        select: () => ({
          eq: () => ({
            single: singleProfileMock,
          }),
        }),
      })),
    };

    jest.spyOn(supabaseClientModule, 'getSupabaseClient').mockReturnValue(fakeClient as never);

    await expect(
      authRepository.signIn({ email: 'noah@hypergloss.com', password: 'password123' }),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_ERROR' });

    expect(signOutMock).toHaveBeenCalledTimes(1);
  });

  it('forwards idempotency key and rounded amount to record_payment RPC', async () => {
    const rpcMock = jest.fn(async () => ({
      data: {
        id: 'pay-1',
        wash_job_id: 'job-1',
        idempotency_key: 'pay_12345678',
        amount: 50.25,
        method: 'card',
      },
      error: null,
    }));

    jest
      .spyOn(supabaseClientModule, 'getSupabaseClient')
      .mockReturnValue({ rpc: rpcMock } as never);

    const res = await paymentRepository.record({
      washJobId: '11111111-2222-4333-8444-555555555555',
      amount: 50.25,
      method: 'card',
      idempotencyKey: 'pay_12345678',
      referenceNumber: 'AUTH-99',
    });

    expect(res.id).toBe('pay-1');
    expect(rpcMock).toHaveBeenCalledWith('record_payment', {
      p_wash_job_id: '11111111-2222-4333-8444-555555555555',
      p_amount: 50.25,
      p_method: 'card',
      p_idempotency_key: 'pay_12345678',
      p_reference_number: 'AUTH-99',
      p_notes: null,
    });
  });

  it('calls create_wash_job RPC with structured service items', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'job-uuid-1', error: null }));

    jest
      .spyOn(supabaseClientModule, 'getSupabaseClient')
      .mockReturnValue({ rpc: rpcMock } as never);

    const id = await washJobRepository.create({
      customerId: '11111111-2222-4333-8444-555555555555',
      vehicleId: '22222222-2222-4333-8444-555555555555',
      priority: 'vip',
      discountAmount: 5,
      items: [{ serviceId: '33333333-2222-4333-8444-555555555555', quantity: 2 }],
    });

    expect(id).toBe('job-uuid-1');
    expect(rpcMock).toHaveBeenCalledWith('create_wash_job', {
      p_customer_id: '11111111-2222-4333-8444-555555555555',
      p_vehicle_id: '22222222-2222-4333-8444-555555555555',
      p_service_items: [{ service_id: '33333333-2222-4333-8444-555555555555', quantity: 2 }],
      p_assigned_staff_id: null,
      p_priority: 'vip',
      p_discount_amount: 5,
      p_notes: null,
      p_scheduled_for: null,
    });
  });

  it('calls database-level aggregation RPCs for dashboard and financial reports', async () => {
    const rpcMock = jest
      .fn()
      .mockResolvedValueOnce({ data: mockDashboardSummary, error: null })
      .mockResolvedValueOnce({
        data: {
          start_date: '2026-12-01',
          end_date: '2026-12-07',
          collected_revenue: 12000,
          total_expenses: 3000,
          net_cash_flow: 9000,
        },
        error: null,
      });

    jest
      .spyOn(supabaseClientModule, 'getSupabaseClient')
      .mockReturnValue({ rpc: rpcMock } as never);

    const dash = await dashboardRepository.getSummary();
    expect(dash.today_revenue).toBe(4850);

    const report = await reportRepository.getFinancialReport('2026-12-01', '2026-12-07');
    expect(report.net_cash_flow).toBe(9000);
  });

  it('calls mark_staff_attendance RPC for owner daily roll call', async () => {
    const rpcMock = jest.fn(async () => ({
      data: {
        id: 'att-1',
        staff_id: 'staff-1',
        work_date: '2026-12-09',
        status: 'checked_out',
        worked_minutes: 480,
      },
      error: null,
    }));

    jest
      .spyOn(supabaseClientModule, 'getSupabaseClient')
      .mockReturnValue({ rpc: rpcMock } as never);

    const record = await attendanceRepository.markStaffAttendance({
      staffId: '11111111-2222-4333-8444-555555555555',
      action: 'present_full_day',
      workDate: '2026-12-09',
    });

    expect(record.worked_minutes).toBe(480);
    expect(rpcMock).toHaveBeenCalledWith('mark_staff_attendance', {
      p_staff_id: '11111111-2222-4333-8444-555555555555',
      p_action: 'present_full_day',
      p_work_date: '2026-12-09',
      p_notes: null,
    });
  });

  it('deletes unused services and falls back to deactivation when referenced by wash jobs', async () => {
    const deleteEqMock = jest
      .fn()
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code: '23503', message: 'fk violation' } });
    const updateEqMock = jest.fn(async () => ({ error: null }));

    jest.spyOn(supabaseClientModule, 'getSupabaseClient').mockReturnValue({
      from: jest.fn(() => ({
        delete: () => ({ eq: deleteEqMock }),
        update: () => ({ eq: updateEqMock }),
      })),
    } as never);

    expect(await serviceRepository.deleteOrDeactivate('svc-1')).toBe('deleted');
    expect(await serviceRepository.deleteOrDeactivate('svc-2')).toBe('deactivated');
    expect(updateEqMock).toHaveBeenCalledWith('id', 'svc-2');
  });

  it('falls back to create_staff_user RPC when staff-admin Edge Function returns 404 and supports linkExistingByEmail', async () => {
    const invokeMock = jest.fn(async () => ({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: {
          status: 404,
          text: async () => JSON.stringify({ code: 'NOT_FOUND', message: 'Not found' }),
        },
      },
    }));
    const rpcMock = jest
      .fn()
      .mockResolvedValueOnce({
        data: { id: 'user-new', email: 'newmgr@hypergloss.com', role: 'manager', is_active: true },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { id: 'user-2', email: 'mgr@hypergloss.com', role: 'manager', is_active: true },
        error: null,
      });

    jest.spyOn(supabaseClientModule, 'getSupabaseClient').mockReturnValue({
      functions: { invoke: invokeMock },
      rpc: rpcMock,
    } as never);

    const created = await staffRepository.createStaff({
      fullName: 'Manager One',
      email: 'newmgr@hypergloss.com',
      password: 'password123',
      role: 'manager',
      hourlyRate: 200,
    });
    expect(created.id).toBe('user-new');
    expect(rpcMock).toHaveBeenNthCalledWith(1, 'create_staff_user', {
      p_email: 'newmgr@hypergloss.com',
      p_password: 'password123',
      p_full_name: 'Manager One',
      p_role: 'manager',
      p_phone: null,
      p_hourly_rate: 200,
    });

    const linked = await staffRepository.linkExistingByEmail({
      fullName: 'Manager One',
      email: 'mgr@hypergloss.com',
      role: 'manager',
      hourlyRate: 250,
    });
    expect(linked.role).toBe('manager');
    expect(rpcMock).toHaveBeenNthCalledWith(2, 'link_staff_profile_by_email', {
      p_email: 'mgr@hypergloss.com',
      p_full_name: 'Manager One',
      p_role: 'manager',
      p_phone: null,
      p_hourly_rate: 250,
    });
  });
});
