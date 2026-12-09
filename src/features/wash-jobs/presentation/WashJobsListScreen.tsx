import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppError } from '@/core/errors/app-error';
import type { WashJobStatus } from '@/core/supabase/database.types';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useWashJobsQuery,
  useWashJobsRealtime,
} from '@/features/wash-jobs/application/use-wash-jobs';
import {
  PAYMENT_STATUS_META,
  WASH_JOB_STATUS_META,
  type WashJobSummary,
} from '@/features/wash-jobs/domain/wash-job.rules';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { EmptyState, ErrorState } from '@/shared/components/StateViews';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useDebounce } from '@/shared/hooks/use-debounce';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { formatShortDateTime } from '@/shared/utils/date';
import { formatCurrency } from '@/shared/utils/money';

const FILTER_TABS: { key: WashJobStatus | 'all' | 'active'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'queued', label: 'Queued' },
  { key: 'in_progress', label: 'Washing' },
  { key: 'quality_check', label: 'QC' },
  { key: 'ready', label: 'Ready' },
  { key: 'delivered', label: 'Delivered' },
];

export function WashJobsListScreen() {
  const router = useRouter();
  const { currencyConfig } = useAuth();
  const [filter, setFilter] = useState<WashJobStatus | 'all' | 'active'>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading, isRefetching, error, refetch } = useWashJobsQuery(
    filter,
    debouncedSearch,
  );
  useWashJobsRealtime(true);

  const renderJobItem = ({ item }: { item: WashJobSummary }) => {
    const statusMeta = WASH_JOB_STATUS_META[item.status];
    const payMeta = PAYMENT_STATUS_META[item.payment_status];

    return (
      <Pressable onPress={() => router.push(`/jobs/${item.id}`)}>
        <AppCard style={styles.jobCard}>
          <View style={styles.jobTopRow}>
            <View style={styles.jobTitleWrap}>
              <Text style={styles.jobNumber}>{item.job_number}</Text>
              <Text style={styles.jobTime}>{formatShortDateTime(item.created_at)}</Text>
            </View>
            <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
          </View>

          <View style={styles.vehicleRow}>
            <Ionicons name="car-outline" size={16} color={colors.primaryBright} />
            <Text style={styles.vehicleText} numberOfLines={1}>
              {item.vehicle
                ? `${item.vehicle.plate_number} · ${item.vehicle.make} ${item.vehicle.model}`
                : 'Vehicle'}
            </Text>
          </View>

          <Text style={styles.customerText} numberOfLines={1}>
            {item.customer?.full_name ?? 'Customer'}
            {item.assigned_staff ? ` · Assigned: ${item.assigned_staff.full_name}` : ''}
          </Text>

          <View style={styles.jobFooter}>
            <StatusBadge label={payMeta.label} tone={payMeta.tone} />
            <View style={styles.amountCol}>
              <Text style={styles.totalAmount}>
                {formatCurrency(
                  Number(item.total_amount),
                  currencyConfig.currencyCode,
                  currencyConfig.locale,
                )}
              </Text>
              {Number(item.balance_due) > 0 ? (
                <Text style={styles.balanceText}>
                  Due:{' '}
                  {formatCurrency(
                    Number(item.balance_due),
                    currencyConfig.currencyCode,
                    currencyConfig.locale,
                  )}
                </Text>
              ) : null}
            </View>
          </View>
        </AppCard>
      </Pressable>
    );
  };

  return (
    <AppScreen edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Wash Orders</Text>
          <Text style={styles.subtitle}>{data?.totalCount ?? 0} jobs</Text>
        </View>
        <Pressable
          onPress={() => router.push('/jobs/new')}
          style={styles.addBtn}
          accessibilityLabel="Create wash job"
        >
          <Ionicons name="add" size={20} color={colors.textOnHero} />
          <Text style={styles.addBtnText}>New Job</Text>
        </Pressable>
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search job #, customer, or vehicle #..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />
        {search ? (
          <Pressable onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        style={styles.filterScroll}
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setFilter(tab.key)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {isLoading ? (
        <LoadingSkeleton count={4} height={126} />
      ) : error ? (
        <ErrorState
          message={
            error instanceof AppError
              ? error.userMessage
              : error instanceof Error
                ? error.message
                : 'Unable to load wash jobs.'
          }
          onRetry={() => void refetch()}
        />
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderJobItem}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          ListEmptyComponent={
            <EmptyState
              icon="car-sport-outline"
              title="No wash jobs found"
              description="Create a new wash job to start tracking vehicles through your bays."
              actionLabel="Create Wash Job"
              onAction={() => router.push('/jobs/new')}
            />
          }
        />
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
    paddingBottom: spacing.sm,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
  },
  addBtnText: {
    ...typography.label,
    color: colors.textOnHero,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    marginHorizontal: spacing.lg,
    marginVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    ...typography.body,
  },
  filterScroll: {
    maxHeight: 46,
  },
  filterRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
    paddingBottom: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBright,
  },
  filterText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: colors.primaryBright,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  jobCard: {
    gap: spacing.sm,
  },
  jobTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  jobTitleWrap: {
    gap: 2,
  },
  jobNumber: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  jobTime: {
    ...typography.caption,
    color: colors.textMuted,
  },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  vehicleText: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    flex: 1,
  },
  customerText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  jobFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  amountCol: {
    alignItems: 'flex-end',
  },
  totalAmount: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  balanceText: {
    ...typography.caption,
    color: colors.warning,
  },
});
