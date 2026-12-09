import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useAttendanceListQuery,
  useClockInMutation,
  useClockOutMutation,
  useCorrectAttendanceMutation,
  useMarkStaffAttendanceMutation,
  useMyTodayAttendanceQuery,
} from '@/features/attendance/application/use-attendance';
import {
  ATTENDANCE_STATUS_META,
  formatAttendanceDuration,
  type AttendanceWithStaff,
  type MarkAttendanceAction,
} from '@/features/attendance/domain/attendance.rules';
import { useStaffListQuery } from '@/features/staff/application/use-staff';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { EmptyState, ErrorState } from '@/shared/components/StateViews';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { formatTimeOnly, toIsoDateString } from '@/shared/utils/date';

function getOffsetDateString(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return toIsoDateString(date);
}

export function AttendanceScreen() {
  const { profile, permissions } = useAuth();
  const today = toIsoDateString(new Date());
  const yesterday = getOffsetDateString(-1);
  const [selectedDate, setSelectedDate] = useState(today);

  const {
    data: myShift,
    isLoading: loadingMyShift,
    refetch: refetchMy,
  } = useMyTodayAttendanceQuery();
  const {
    data: records = [],
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useAttendanceListQuery(selectedDate);
  const { data: teamMembers = [], refetch: refetchStaff } = useStaffListQuery(false);

  const clockInMutation = useClockInMutation();
  const clockOutMutation = useClockOutMutation();
  const correctMutation = useCorrectAttendanceMutation();
  const markMutation = useMarkStaffAttendanceMutation();

  const [editingRecord, setEditingRecord] = useState<AttendanceWithStaff | null>(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [checkInInput, setCheckInInput] = useState('');
  const [checkOutInput, setCheckOutInput] = useState('');

  const isClockedIn = Boolean(myShift && !myShift.check_out_at && myShift.status !== 'absent');
  const completedToday = Boolean(myShift && (myShift.check_out_at || myShift.status === 'absent'));

  const recordsByStaffId = useMemo(() => {
    const map = new Map<string, AttendanceWithStaff>();
    for (const rec of records) {
      map.set(rec.staff_id, rec);
    }
    return map;
  }, [records]);

  // Owner sees all active managers & staff; managers see active staff
  const rollCallMembers = useMemo(() => {
    if (!permissions.canCorrectAttendance) {
      return [];
    }
    return teamMembers.filter((m) => {
      if (profile?.role === 'owner') {
        return m.role === 'manager' || m.role === 'staff';
      }
      return m.role === 'staff';
    });
  }, [permissions.canCorrectAttendance, profile?.role, teamMembers]);

  const handleClockIn = async () => {
    try {
      await clockInMutation.mutateAsync(undefined);
    } catch (err) {
      Alert.alert('Clock-In Failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleClockOut = async () => {
    try {
      await clockOutMutation.mutateAsync(undefined);
    } catch (err) {
      Alert.alert('Clock-Out Failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleMarkAttendance = async (
    staffId: string,
    staffName: string,
    action: MarkAttendanceAction,
  ) => {
    try {
      await markMutation.mutateAsync({
        staffId,
        action,
        workDate: selectedDate,
      });
    } catch (err) {
      Alert.alert(
        `Could Not Mark ${staffName}`,
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const startCorrection = (record: AttendanceWithStaff) => {
    setEditingRecord(record);
    setCheckInInput(record.check_in_at);
    setCheckOutInput(record.check_out_at ?? '');
    setCorrectionReason('');
  };

  const submitCorrection = async () => {
    if (!editingRecord) return;
    try {
      await correctMutation.mutateAsync({
        attendanceId: editingRecord.id,
        newCheckInIso: checkInInput.trim(),
        newCheckOutIso: checkOutInput.trim() ? checkOutInput.trim() : null,
        reason: correctionReason,
      });
      setEditingRecord(null);
    } catch (err) {
      Alert.alert(
        'Correction Failed',
        err instanceof Error ? err.message : 'Check timestamps and reason.',
      );
    }
  };

  return (
    <AppScreen
      scroll
      refreshing={isRefetching}
      onRefresh={() => {
        void refetchMy();
        void refetch();
        void refetchStaff();
      }}
      edges={['top']}
      contentStyle={styles.container}
    >
      <Text style={styles.title}>Attendance & Shifts</Text>
      <Text style={styles.subtitle}>Daily roll call & shift tracking · {selectedDate}</Text>

      {/* Personal Shift Control Card */}
      <AppCard elevated style={styles.shiftCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>My Shift ({today})</Text>
          {myShift ? (
            <StatusBadge
              label={ATTENDANCE_STATUS_META[myShift.status].label}
              tone={ATTENDANCE_STATUS_META[myShift.status].tone}
            />
          ) : (
            <StatusBadge label="Not Clocked In" tone="neutral" />
          )}
        </View>

        {loadingMyShift ? (
          <LoadingSkeleton count={1} height={56} />
        ) : myShift ? (
          <View style={styles.shiftMeta}>
            <Text style={styles.metaText}>
              Check-In: {formatTimeOnly(myShift.check_in_at)} · Check-Out:{' '}
              {formatTimeOnly(myShift.check_out_at)}
            </Text>
            <Text style={styles.durationText}>Status: {formatAttendanceDuration(myShift)}</Text>
          </View>
        ) : (
          <Text style={styles.metaText}>Tap below when your shift starts.</Text>
        )}

        {!completedToday ? (
          isClockedIn ? (
            <AppButton
              title="Clock Out Now"
              variant="danger"
              icon={<Ionicons name="log-out-outline" size={18} color={colors.danger} />}
              loading={clockOutMutation.isPending}
              onPress={() => void handleClockOut()}
            />
          ) : (
            <AppButton
              title="Clock In Now"
              variant="primary"
              icon={<Ionicons name="time-outline" size={18} color={colors.textOnHero} />}
              loading={clockInMutation.isPending}
              onPress={() => void handleClockIn()}
            />
          )
        ) : null}
      </AppCard>

      {/* Manager/Owner Correction Modal Card */}
      {editingRecord && permissions.canCorrectAttendance ? (
        <AppCard elevated style={styles.shiftCard}>
          <Text style={styles.cardTitle}>
            Correct Attendance · {editingRecord.staff?.full_name ?? 'Staff'}
          </Text>
          <AppInput
            label="Check-In (ISO Timestamp)"
            value={checkInInput}
            onChangeText={setCheckInInput}
          />
          <AppInput
            label="Check-Out (ISO Timestamp or blank)"
            value={checkOutInput}
            onChangeText={setCheckOutInput}
          />
          <AppInput
            label="Audit Reason"
            placeholder="Forgot to clock out at closing"
            value={correctionReason}
            onChangeText={setCorrectionReason}
          />
          <View style={styles.rowGap}>
            <AppButton
              title="Cancel"
              variant="outline"
              onPress={() => setEditingRecord(null)}
              style={styles.flex}
            />
            <AppButton
              title="Save Correction"
              loading={correctMutation.isPending}
              onPress={() => void submitCorrection()}
              style={styles.flex}
            />
          </View>
        </AppCard>
      ) : null}

      {/* Owner / Manager Daily Team Roll Call */}
      {permissions.canCorrectAttendance ? (
        <View style={styles.rollCallSection}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Daily Team Roll Call</Text>
          </View>

          <View style={styles.dateRow}>
            <Pressable
              onPress={() => setSelectedDate(today)}
              style={[styles.dateChip, selectedDate === today && styles.dateChipActive]}
            >
              <Text style={[styles.dateText, selectedDate === today && styles.dateTextActive]}>
                Today
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSelectedDate(yesterday)}
              style={[styles.dateChip, selectedDate === yesterday && styles.dateChipActive]}
            >
              <Text style={[styles.dateText, selectedDate === yesterday && styles.dateTextActive]}>
                Yesterday
              </Text>
            </Pressable>
            <View style={styles.dateInputWrap}>
              <AppInput
                label=""
                placeholder="YYYY-MM-DD"
                value={selectedDate}
                onChangeText={setSelectedDate}
              />
            </View>
          </View>

          {isLoading ? (
            <LoadingSkeleton count={3} height={96} />
          ) : error ? (
            <ErrorState
              message={error instanceof Error ? error.message : 'Unable to load attendance.'}
              onRetry={() => void refetch()}
            />
          ) : rollCallMembers.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No managers or staff yet"
              description="Add managers or staff in Staff & Roles to mark their daily attendance here."
            />
          ) : (
            rollCallMembers.map((member) => {
              const rec = recordsByStaffId.get(member.id);
              const meta = rec ? ATTENDANCE_STATUS_META[rec.status] : null;
              const isOpen = Boolean(rec && !rec.check_out_at && rec.status !== 'absent');

              return (
                <AppCard key={member.id} style={styles.recordCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.staffName}>{member.full_name}</Text>
                      <Text style={styles.roleLabel}>{member.role.toUpperCase()}</Text>
                    </View>
                    {meta ? (
                      <StatusBadge label={meta.label} tone={meta.tone} />
                    ) : (
                      <StatusBadge label="Unmarked" tone="neutral" />
                    )}
                  </View>

                  {rec ? (
                    <View style={styles.rowBetween}>
                      <Text style={styles.metaText}>
                        {rec.status === 'absent'
                          ? 'Marked Absent'
                          : `In: ${formatTimeOnly(rec.check_in_at)} · Out: ${formatTimeOnly(rec.check_out_at)}`}
                      </Text>
                      <Text style={styles.durationText}>{formatAttendanceDuration(rec)}</Text>
                    </View>
                  ) : null}

                  <View style={styles.markActionsRow}>
                    {!rec || rec.status === 'absent' ? (
                      <>
                        {selectedDate === today ? (
                          <ActionPill
                            label="Check In"
                            tone="success"
                            disabled={markMutation.isPending}
                            onPress={() =>
                              void handleMarkAttendance(member.id, member.full_name, 'check_in')
                            }
                          />
                        ) : null}
                        <ActionPill
                          label="Full Day (8h)"
                          tone="info"
                          disabled={markMutation.isPending}
                          onPress={() =>
                            void handleMarkAttendance(
                              member.id,
                              member.full_name,
                              'present_full_day',
                            )
                          }
                        />
                        <ActionPill
                          label="Half Day (4h)"
                          tone="warning"
                          disabled={markMutation.isPending}
                          onPress={() =>
                            void handleMarkAttendance(member.id, member.full_name, 'half_day')
                          }
                        />
                        {!rec ? (
                          <ActionPill
                            label="Absent"
                            tone="danger"
                            disabled={markMutation.isPending}
                            onPress={() =>
                              void handleMarkAttendance(member.id, member.full_name, 'absent')
                            }
                          />
                        ) : null}
                      </>
                    ) : isOpen ? (
                      <>
                        <ActionPill
                          label="Check Out"
                          tone="info"
                          disabled={markMutation.isPending}
                          onPress={() =>
                            void handleMarkAttendance(member.id, member.full_name, 'check_out')
                          }
                        />
                        <ActionPill
                          label="Correct"
                          tone="neutral"
                          onPress={() => startCorrection(rec)}
                        />
                      </>
                    ) : (
                      <>
                        <ActionPill
                          label="Full Day"
                          tone="info"
                          disabled={markMutation.isPending}
                          onPress={() =>
                            void handleMarkAttendance(
                              member.id,
                              member.full_name,
                              'present_full_day',
                            )
                          }
                        />
                        <ActionPill
                          label="Half Day"
                          tone="warning"
                          disabled={markMutation.isPending}
                          onPress={() =>
                            void handleMarkAttendance(member.id, member.full_name, 'half_day')
                          }
                        />
                        <ActionPill
                          label="Absent"
                          tone="danger"
                          disabled={markMutation.isPending}
                          onPress={() =>
                            void handleMarkAttendance(member.id, member.full_name, 'absent')
                          }
                        />
                        <ActionPill
                          label="Correct"
                          tone="neutral"
                          onPress={() => startCorrection(rec)}
                        />
                      </>
                    )}
                  </View>
                </AppCard>
              );
            })
          )}
        </View>
      ) : (
        <>
          <Text style={styles.sectionTitle}>My Recent Shifts</Text>
          {isLoading ? (
            <LoadingSkeleton count={3} height={82} />
          ) : error ? (
            <ErrorState
              message={error instanceof Error ? error.message : 'Unable to load attendance.'}
              onRetry={() => void refetch()}
            />
          ) : records.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="No attendance entries for this date"
              description="Entries appear here once you clock in."
            />
          ) : (
            records.map((rec) => {
              const meta = ATTENDANCE_STATUS_META[rec.status];
              return (
                <AppCard key={rec.id} style={styles.recordCard}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={styles.staffName}>{rec.work_date}</Text>
                      <Text style={styles.metaText}>
                        In: {formatTimeOnly(rec.check_in_at)} · Out:{' '}
                        {formatTimeOnly(rec.check_out_at)}
                      </Text>
                    </View>
                    <StatusBadge label={meta.label} tone={meta.tone} />
                  </View>
                  <Text style={styles.durationText}>{formatAttendanceDuration(rec)}</Text>
                </AppCard>
              );
            })
          )}
        </>
      )}
    </AppScreen>
  );
}

function ActionPill({
  label,
  tone,
  disabled,
  onPress,
}: {
  label: string;
  tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral';
  disabled?: boolean;
  onPress: () => void;
}) {
  const palette = {
    success: { bg: colors.successSoft, fg: colors.success },
    info: { bg: colors.infoSoft, fg: colors.info },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    neutral: { bg: colors.surfaceElevated, fg: colors.textSecondary },
  }[tone];

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.actionPill,
        { backgroundColor: palette.bg, borderColor: palette.fg },
        disabled && styles.actionDisabled,
      ]}
    >
      <Text style={[styles.actionPillText, { color: palette.fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  title: { ...typography.h1, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.xs },
  shiftCard: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  cardTitle: { ...typography.h3, color: colors.textPrimary },
  shiftMeta: { gap: 4 },
  metaText: { ...typography.caption, color: colors.textSecondary },
  durationText: { ...typography.h3, color: colors.info },
  sectionTitle: { ...typography.h3, color: colors.textPrimary, marginTop: spacing.xs },
  rollCallSection: { gap: spacing.md, marginTop: spacing.xs },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dateChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBright },
  dateText: { ...typography.label, color: colors.textSecondary },
  dateTextActive: { color: colors.primaryBright },
  dateInputWrap: { flex: 1, marginTop: -spacing.md },
  recordCard: { gap: spacing.sm },
  staffName: { ...typography.h3, color: colors.textPrimary },
  roleLabel: { ...typography.caption, color: colors.primaryBright, fontWeight: '600' },
  markActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  actionPill: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  actionPillText: { ...typography.label },
  actionDisabled: { opacity: 0.5 },
});
