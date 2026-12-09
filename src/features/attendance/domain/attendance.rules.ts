import { z } from 'zod';
import type { AttendanceStatus, Database } from '@/core/supabase/database.types';
import type { BadgeTone } from '@/shared/components/StatusBadge';
import { formatDurationMinutes } from '@/shared/utils/date';
import { uuidSchema } from '@/shared/validation/common';

export type AttendanceRow = Database['public']['Tables']['attendance_records']['Row'];
export type AttendanceAuditRow = Database['public']['Tables']['attendance_audit_logs']['Row'];

export interface AttendanceWithStaff extends AttendanceRow {
  staff: { id: string; full_name: string; role: string } | null;
}

export type MarkAttendanceAction =
  'check_in' | 'check_out' | 'present_full_day' | 'half_day' | 'absent';

export const ATTENDANCE_STATUS_META: Record<AttendanceStatus, { label: string; tone: BadgeTone }> =
  {
    checked_in: { label: 'On Shift', tone: 'success' },
    checked_out: { label: 'Present', tone: 'info' },
    corrected: { label: 'Corrected', tone: 'warning' },
    absent: { label: 'Absent', tone: 'danger' },
  };

export function computeElapsedMinutes(checkInIso: string, checkOutIso?: string | null): number {
  const start = new Date(checkInIso).getTime();
  const end = checkOutIso ? new Date(checkOutIso).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }
  return Math.floor((end - start) / 60_000);
}

export function formatAttendanceDuration(record: AttendanceRow): string {
  if (record.status === 'absent') {
    return 'Absent';
  }
  if (typeof record.worked_minutes === 'number') {
    return formatDurationMinutes(record.worked_minutes);
  }
  if (!record.check_out_at) {
    return `${formatDurationMinutes(computeElapsedMinutes(record.check_in_at))} (live)`;
  }
  return formatDurationMinutes(computeElapsedMinutes(record.check_in_at, record.check_out_at));
}

export const correctAttendanceSchema = z
  .object({
    attendanceId: uuidSchema,
    newCheckInIso: z.string().datetime({ message: 'Valid check-in timestamp required' }),
    newCheckOutIso: z
      .string()
      .datetime({ message: 'Valid check-out timestamp required' })
      .nullable(),
    reason: z.string().trim().min(3, 'Enter a correction reason (min 3 characters)').max(300),
  })
  .refine(
    (data) => {
      if (!data.newCheckOutIso) return true;
      return new Date(data.newCheckOutIso).getTime() > new Date(data.newCheckInIso).getTime();
    },
    {
      message: 'Check-out time must be after check-in time',
      path: ['newCheckOutIso'],
    },
  );

export type CorrectAttendanceInput = z.infer<typeof correctAttendanceSchema>;
