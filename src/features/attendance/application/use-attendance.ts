import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/application/use-auth';
import { attendanceRepository } from '@/features/attendance/data/attendance.repository';
import type {
  CorrectAttendanceInput,
  MarkAttendanceAction,
} from '@/features/attendance/domain/attendance.rules';
import { toIsoDateString } from '@/shared/utils/date';

export const attendanceKeys = {
  all: ['attendance'] as const,
  myToday: (staffId: string, date: string) => ['attendance', 'my', staffId, date] as const,
  list: (workDate?: string) => ['attendance', 'list', workDate ?? 'all'] as const,
  audit: (attendanceId: string) => ['attendance', 'audit', attendanceId] as const,
};

export function useMyTodayAttendanceQuery() {
  const { profile } = useAuth();
  const today = toIsoDateString(new Date());

  return useQuery({
    queryKey: attendanceKeys.myToday(profile?.id ?? '', today),
    queryFn: () => attendanceRepository.getOpenOrTodayShift(profile!.id, today),
    enabled: Boolean(profile?.id),
  });
}

export function useAttendanceListQuery(workDate?: string) {
  return useQuery({
    queryKey: attendanceKeys.list(workDate),
    queryFn: () => attendanceRepository.listRecords({ workDate }),
  });
}

export function useAttendanceAuditQuery(attendanceId: string, enabled: boolean) {
  return useQuery({
    queryKey: attendanceKeys.audit(attendanceId),
    queryFn: () => attendanceRepository.listAuditLogs(attendanceId),
    enabled: Boolean(attendanceId) && enabled,
  });
}

export function useClockInMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notes?: string) => attendanceRepository.clockIn(notes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
    },
  });
}

export function useClockOutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notes?: string) => attendanceRepository.clockOut(notes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
    },
  });
}

export function useCorrectAttendanceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CorrectAttendanceInput) => attendanceRepository.correctAttendance(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
    },
  });
}

export function useMarkStaffAttendanceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      staffId: string;
      action: MarkAttendanceAction;
      workDate?: string;
      notes?: string;
    }) => attendanceRepository.markStaffAttendance(params),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
    },
  });
}
