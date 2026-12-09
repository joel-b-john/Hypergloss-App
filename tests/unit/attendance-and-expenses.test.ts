import {
  computeElapsedMinutes,
  correctAttendanceSchema,
} from '@/features/attendance/domain/attendance.rules';
import { sumExpenses } from '@/features/expenses/domain/expense.types';
import { formatDurationMinutes } from '@/shared/utils/date';

describe('Attendance calculations, correction validation, and expense sums', () => {
  it('computes worked minutes and formats durations accurately', () => {
    const mins = computeElapsedMinutes('2026-12-07T08:00:00Z', '2026-12-07T16:35:00Z');
    expect(mins).toBe(515);
    expect(formatDurationMinutes(mins)).toBe('8h 35m');
    expect(formatDurationMinutes(45)).toBe('45m');
  });

  it('rejects attendance corrections where check-out is before check-in', () => {
    const invalid = correctAttendanceSchema.safeParse({
      attendanceId: '11111111-2222-4333-8444-555555555555',
      newCheckInIso: '2026-12-07T17:00:00Z',
      newCheckOutIso: '2026-12-07T09:00:00Z',
      reason: 'Time fix',
    });
    expect(invalid.success).toBe(false);

    const valid = correctAttendanceSchema.safeParse({
      attendanceId: '11111111-2222-4333-8444-555555555555',
      newCheckInIso: '2026-12-07T09:00:00Z',
      newCheckOutIso: '2026-12-07T17:00:00Z',
      reason: 'Forgot to clock out',
    });
    expect(valid.success).toBe(true);
  });

  it('sums expense amounts without floating-point rounding drift', () => {
    expect(sumExpenses([{ amount: 12.1 }, { amount: 0.2 }, { amount: 87.7 }])).toBe(100);
  });
});
