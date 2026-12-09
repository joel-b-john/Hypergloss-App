import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type {
  AttendanceAuditRow,
  AttendanceRow,
  AttendanceWithStaff,
  CorrectAttendanceInput,
  MarkAttendanceAction,
} from '@/features/attendance/domain/attendance.rules';

export const attendanceRepository = {
  async getOpenOrTodayShift(staffId: string, todayDate: string): Promise<AttendanceRow | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('attendance_records')
      .select(
        'id, staff_id, work_date, check_in_at, check_out_at, worked_minutes, status, notes, created_at, updated_at',
      )
      .eq('staff_id', staffId)
      .or(`check_out_at.is.null,work_date.eq.${todayDate}`)
      .order('check_in_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw normalizeError(error, 'Failed to check attendance status.');
    }
    return data;
  },

  async listRecords(params: {
    workDate?: string;
    page?: number;
    pageSize?: number;
  }): Promise<AttendanceWithStaff[]> {
    const supabase = getSupabaseClient();
    const page = params.page ?? 0;
    const pageSize = params.pageSize ?? 40;
    const from = page * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('attendance_records')
      .select(
        `
          id, staff_id, work_date, check_in_at, check_out_at, worked_minutes, status, notes, created_at, updated_at,
          staff:staff_profiles!attendance_records_staff_id_fkey(id, full_name, role)
        `,
      )
      .order('work_date', { ascending: false })
      .order('check_in_at', { ascending: false })
      .range(from, to);

    if (params.workDate) {
      query = query.eq('work_date', params.workDate);
    }

    const { data, error } = await query;
    if (error) {
      throw normalizeError(error, 'Failed to load attendance records.');
    }
    return (data ?? []) as unknown as AttendanceWithStaff[];
  },

  async listAuditLogs(attendanceId: string): Promise<AttendanceAuditRow[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('attendance_audit_logs')
      .select(
        'id, attendance_id, corrected_by, previous_check_in, previous_check_out, new_check_in, new_check_out, reason, created_at',
      )
      .eq('attendance_id', attendanceId)
      .order('created_at', { ascending: false });

    if (error) {
      throw normalizeError(error, 'Failed to load attendance correction history.');
    }
    return data ?? [];
  },

  async clockIn(notes?: string): Promise<AttendanceRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('clock_in_staff', {
      p_notes: notes?.trim() || null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not clock in.');
    }
    return data;
  },

  async clockOut(notes?: string): Promise<AttendanceRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('clock_out_staff', {
      p_notes: notes?.trim() || null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not clock out.');
    }
    return data;
  },

  async correctAttendance(input: CorrectAttendanceInput): Promise<AttendanceRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('correct_attendance', {
      p_attendance_id: input.attendanceId,
      p_new_check_in: input.newCheckInIso,
      p_new_check_out: input.newCheckOutIso,
      p_reason: input.reason.trim(),
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not save attendance correction.');
    }
    return data;
  },

  async markStaffAttendance(params: {
    staffId: string;
    action: MarkAttendanceAction;
    workDate?: string;
    notes?: string;
  }): Promise<AttendanceRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('mark_staff_attendance', {
      p_staff_id: params.staffId,
      p_action: params.action,
      p_work_date: params.workDate ?? null,
      p_notes: params.notes?.trim() || null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not mark staff attendance.');
    }
    return data;
  },
};
