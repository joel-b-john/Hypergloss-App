import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppError } from '@/core/errors/app-error';
import type { WashJobStatus } from '@/core/supabase/database.types';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useWashJobsQuery,
  useWashJobsRealtime,
  washJobKeys,
} from '@/features/wash-jobs/application/use-wash-jobs';
import { washJobRepository } from '@/features/wash-jobs/data/wash-job.repository';
import {
  PAYMENT_STATUS_META,
  WASH_JOB_STATUS_META,
  type WashJobSummary,
} from '@/features/wash-jobs/domain/wash-job.rules';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { ErrorState } from '@/shared/components/StateViews';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { formatCurrency } from '@/shared/utils/money';

const BOARD_COLUMNS: WashJobStatus[] = [
  'queued',
  'in_progress',
  'quality_check',
  'ready',
  'delivered',
];

const QUICK_NEXT_STAGE: Partial<Record<WashJobStatus, { next: WashJobStatus; label: string }>> = {
  queued: { next: 'in_progress', label: 'Start Wash' },
  in_progress: { next: 'quality_check', label: 'Move to QC' },
  quality_check: { next: 'ready', label: 'Mark Ready' },
  ready: { next: 'delivered', label: 'Deliver' },
};

export function WashJobsKanbanScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currencyConfig } = useAuth();
  const { data, isLoading, isRefetching, error, refetch } = useWashJobsQuery('all', '');
  useWashJobsRealtime(true);

  const quickAdvanceMutation = useMutation({
    mutationFn: (params: { washJobId: string; nextStatus: WashJobStatus }) =>
      washJobRepository.transitionStatus(params),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: washJobKeys.all });
      void queryClient.invalidateQueries({ queryKey: washJobKeys.detail(vars.washJobId) });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      Alert.alert(
        'Status Update Failed',
        err instanceof AppError ? err.userMessage : 'Could not advance wash job.',
      );
    },
  });

  const grouped = useMemo(() => {
    const map: Record<WashJobStatus, WashJobSummary[]> = {
      queued: [],
      in_progress: [],
      quality_check: [],
      ready: [],
      delivered: [],
      cancelled: [],
    };
    for (const job of data?.items ?? []) {
      map[job.status].push(job);
    }
    return map;
  }, [data]);

  return (
    <AppScreen edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Live Bay Board</Text>
          <Text style={styles.subtitle}>
            Swipe columns · Tap card for details or quick-advance stage
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => void refetch()}
            style={styles.refreshBtn}
            accessibilityLabel="Refresh board"
          >
            <Ionicons name="refresh" size={18} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/jobs/new')}
            style={styles.addBtn}
            accessibilityLabel="Create wash job"
          >
            <Ionicons name="add" size={20} color={colors.textOnHero} />
          </Pressable>
        </View>
      </View>

      {isLoading ? (
        <LoadingSkeleton count={3} height={140} />
      ) : error ? (
        <ErrorState
          message={
            error instanceof AppError
              ? error.userMessage
              : error instanceof Error
                ? error.message
                : 'Unable to load bay board.'
          }
          onRetry={() => void refetch()}
        />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.boardScroll}
          style={styles.boardContainer}
        >
          {BOARD_COLUMNS.map((status) => {
            const meta = WASH_JOB_STATUS_META[status];
            const jobs = grouped[status];
            return (
              <View key={status} style={styles.column}>
                <View style={styles.colHeader}>
                  <View style={[styles.colDot, { backgroundColor: meta.color }]} />
                  <Text style={styles.colTitle}>{meta.label}</Text>
                  <View style={styles.colBadge}>
                    <Text style={styles.colCount}>{jobs.length}</Text>
                  </View>
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.colCards}
                  refreshControl={
                    <RefreshControl
                      refreshing={isRefetching}
                      onRefresh={() => void refetch()}
                      tintColor={colors.primaryBright}
                    />
                  }
                >
                  {jobs.length === 0 ? (
                    <AppCard style={styles.emptyColCard}>
                      <Text style={styles.emptyColText}>No vehicles in {meta.label}</Text>
                    </AppCard>
                  ) : (
                    jobs.map((job) => {
                      const nextAction = QUICK_NEXT_STAGE[job.status];
                      const payMeta = PAYMENT_STATUS_META[job.payment_status];

                      return (
                        <Pressable key={job.id} onPress={() => router.push(`/jobs/${job.id}`)}>
                          <AppCard elevated style={styles.card}>
                            <View style={styles.cardTopRow}>
                              <Text style={styles.jobNum}>{job.job_number}</Text>
                              <StatusBadge label={payMeta.label} tone={payMeta.tone} />
                            </View>
                            <Text style={styles.plate}>
                              {job.vehicle?.plate_number ?? 'NO PLATE'}
                            </Text>
                            <Text style={styles.carModel} numberOfLines={1}>
                              {job.vehicle ? `${job.vehicle.make} ${job.vehicle.model}` : ''}
                            </Text>
                            <Text style={styles.customerName} numberOfLines={1}>
                              {job.customer?.full_name ?? ''}
                            </Text>

                            <View style={styles.cardBottomRow}>
                              <Text style={styles.amountText}>
                                {formatCurrency(
                                  Number(job.total_amount),
                                  currencyConfig.currencyCode,
                                  currencyConfig.locale,
                                )}
                              </Text>
                              {job.assigned_staff ? (
                                <View style={styles.assigneePill}>
                                  <Ionicons name="person-outline" size={11} color={colors.info} />
                                  <Text style={styles.assigneeText} numberOfLines={1}>
                                    {job.assigned_staff.full_name}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            {nextAction ? (
                              <Pressable
                                disabled={quickAdvanceMutation.isPending}
                                onPress={() =>
                                  quickAdvanceMutation.mutate({
                                    washJobId: job.id,
                                    nextStatus: nextAction.next,
                                  })
                                }
                                style={styles.advanceBtn}
                              >
                                <Text style={styles.advanceBtnText}>{nextAction.label}</Text>
                                <Ionicons
                                  name="arrow-forward"
                                  size={14}
                                  color={colors.primaryBright}
                                />
                              </Pressable>
                            ) : null}
                          </AppCard>
                        </Pressable>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  headerText: { flex: 1, paddingRight: spacing.sm },
  title: { ...typography.h1, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textSecondary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boardContainer: { flex: 1 },
  boardScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  column: {
    width: 268,
    gap: spacing.sm,
  },
  colHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  colDot: { width: 10, height: 10, borderRadius: 5 },
  colTitle: { ...typography.h3, color: colors.textPrimary, flex: 1 },
  colBadge: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  colCount: { ...typography.label, color: colors.textSecondary },
  colCards: { gap: spacing.sm, paddingBottom: spacing.xxxl },
  emptyColCard: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  emptyColText: { ...typography.caption, color: colors.textMuted },
  card: { gap: spacing.xs },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  jobNum: { ...typography.label, color: colors.primaryBright },
  plate: { ...typography.h3, color: colors.textPrimary },
  carModel: { ...typography.caption, color: colors.textSecondary },
  customerName: { ...typography.caption, color: colors.textMuted },
  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  amountText: { ...typography.h3, color: colors.success },
  assigneePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.infoSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    maxWidth: 120,
  },
  assigneeText: { ...typography.label, color: colors.info },
  advanceBtn: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBright,
  },
  advanceBtnText: { ...typography.label, color: colors.primaryBright },
});
