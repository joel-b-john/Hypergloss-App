import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/features/auth/application/use-auth';
import { useDashboardSummaryQuery } from '@/features/dashboard/application/use-dashboard';
import { useWashJobsRealtime } from '@/features/wash-jobs/application/use-wash-jobs';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { ErrorState } from '@/shared/components/StateViews';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { formatFriendlyTodayHeader, getGreetingForHour } from '@/shared/utils/date';
import { calculatePercentageDelta, formatCurrency } from '@/shared/utils/money';

function DeltaBadge({ current, previous }: { current: number; previous: number }) {
  const delta = calculatePercentageDelta(current, previous);
  if (delta === null) {
    return null;
  }
  const positive = delta >= 0;
  return (
    <View style={[styles.deltaPill, positive ? styles.deltaPositive : styles.deltaNegative]}>
      <Ionicons
        name={positive ? 'trending-up' : 'trending-down'}
        size={12}
        color={positive ? colors.success : colors.danger}
      />
      <Text style={[styles.deltaText, { color: positive ? colors.success : colors.danger }]}>
        {positive ? `+${delta}%` : `${delta}%`}
      </Text>
    </View>
  );
}

export function DashboardScreen() {
  const router = useRouter();
  const { profile, currencyConfig, permissions } = useAuth();
  const { data, isLoading, isRefetching, error, refetch } = useDashboardSummaryQuery();
  useWashJobsRealtime(true);

  const firstName = profile?.full_name.split(' ')[0] ?? 'Team';
  const greeting = getGreetingForHour();
  const todayLabel = formatFriendlyTodayHeader(currencyConfig.locale);

  const pulse = data?.pulse ?? {
    queued: 0,
    in_progress: 0,
    quality_check: 0,
    ready: 0,
    delivered: 0,
    cancelled: 0,
    total: 0,
  };
  const safeTotal = Math.max(1, pulse.total);
  const doneCount = pulse.ready + pulse.delivered;

  return (
    <AppScreen scroll refreshing={isRefetching} onRefresh={() => void refetch()} edges={['top']}>
      {/* Hero Revenue Header */}
      <LinearGradient
        colors={[...colors.heroGradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.brandRow}>
            <View style={styles.brandIcon}>
              <Ionicons name="car-sport" size={18} color={colors.textOnHero} />
            </View>
            <Text style={styles.brandName}>Hypergloss</Text>
          </View>
          <View style={styles.heroActions}>
            <Pressable
              onPress={() => router.push('/(tabs)/attendance')}
              style={styles.iconPill}
              accessibilityLabel="Attendance check-in"
            >
              <Ionicons name="time-outline" size={20} color={colors.textOnHero} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/(tabs)/more')}
              style={styles.avatarCircle}
              accessibilityLabel="Account and settings"
            >
              <Text style={styles.avatarText}>{firstName.slice(0, 2).toUpperCase()}</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.greeting}>
          {greeting}, {firstName}
        </Text>
        <Text style={styles.dateSubtitle}>
          {todayLabel} · {currencyConfig.shopName}
        </Text>

        <View style={styles.revenueSection}>
          <Text style={styles.revenueLabel}>Today&apos;s Revenue</Text>
          <View style={styles.revenueRow}>
            <Text style={styles.revenueAmount}>
              {formatCurrency(
                data?.today_revenue ?? 0,
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
            </Text>
            {data ? (
              <DeltaBadge current={data.today_revenue} previous={data.previous_revenue} />
            ) : null}
          </View>
        </View>
      </LinearGradient>

      {isLoading ? (
        <LoadingSkeleton count={3} height={104} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Could not load dashboard metrics.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <View style={styles.body}>
          {/* Horizontal KPI Strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.kpiRow}
          >
            <AppCard style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <View style={[styles.kpiIcon, { backgroundColor: colors.infoSoft }]}>
                  <Ionicons name="receipt-outline" size={18} color={colors.info} />
                </View>
                <DeltaBadge
                  current={data?.today_orders ?? 0}
                  previous={data?.previous_orders ?? 0}
                />
              </View>
              <Text style={styles.kpiValue}>{data?.today_orders ?? 0}</Text>
              <Text style={styles.kpiTitle}>Today&apos;s Orders</Text>
            </AppCard>

            <AppCard style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <View style={[styles.kpiIcon, { backgroundColor: colors.purpleSoft }]}>
                  <Ionicons name="people-outline" size={18} color={colors.purple} />
                </View>
                <DeltaBadge
                  current={data?.today_customers ?? 0}
                  previous={data?.previous_customers ?? 0}
                />
              </View>
              <Text style={styles.kpiValue}>{data?.today_customers ?? 0}</Text>
              <Text style={styles.kpiTitle}>Customers Served</Text>
            </AppCard>

            <AppCard style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <View style={[styles.kpiIcon, { backgroundColor: colors.successSoft }]}>
                  <Ionicons name="wallet-outline" size={18} color={colors.success} />
                </View>
              </View>
              <Text style={styles.kpiValue}>
                {formatCurrency(
                  data?.today_avg_ticket ?? 0,
                  currencyConfig.currencyCode,
                  currencyConfig.locale,
                )}
              </Text>
              <Text style={styles.kpiTitle}>Avg. Ticket</Text>
            </AppCard>
          </ScrollView>

          {/* Primary Create Wash Job CTA */}
          <Pressable
            onPress={() => router.push('/jobs/new')}
            style={({ pressed }) => [styles.ctaWrap, pressed && styles.pressed]}
          >
            <LinearGradient
              colors={[...colors.ctaGradient]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.ctaCard}
            >
              <View style={styles.ctaPlusBox}>
                <Ionicons name="add" size={24} color={colors.textOnHero} />
              </View>
              <View style={styles.ctaTextCol}>
                <Text style={styles.ctaTitle}>Create Wash Job</Text>
                <Text style={styles.ctaSubtitle}>Register a new service order in seconds</Text>
              </View>
              <Ionicons name="arrow-forward" size={20} color={colors.textOnHero} />
            </LinearGradient>
          </Pressable>

          {/* 4 Quick Action Tiles */}
          <View style={styles.quickGrid}>
            <QuickTile
              icon="people"
              label="Customer"
              color={colors.purple}
              softColor={colors.purpleSoft}
              onPress={() => router.push('/customers')}
            />
            <QuickTile
              icon="car-sport"
              label="New Job"
              color={colors.warning}
              softColor={colors.warningSoft}
              onPress={() => router.push('/jobs/new')}
            />
            <QuickTile
              icon="sparkles"
              label="Services"
              color={colors.success}
              softColor={colors.successSoft}
              onPress={() => router.push('/services')}
            />
            <QuickTile
              icon={permissions.canViewFinancialReports ? 'bar-chart' : 'card'}
              label={permissions.canViewFinancialReports ? 'Reports' : 'Payments'}
              color={colors.pink}
              softColor={colors.pinkSoft}
              onPress={() =>
                router.push(permissions.canViewFinancialReports ? '/reports' : '/payments')
              }
            />
          </View>

          {/* Today's Pulse Card */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Today&apos;s Pulse</Text>
            <View style={styles.liveRow}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>live</Text>
            </View>
          </View>

          <Pressable onPress={() => router.push('/(tabs)/kanban')}>
            <AppCard style={styles.pulseCard}>
              <View style={styles.pulseTopRow}>
                <View style={styles.pulseLeft}>
                  <View style={styles.pulseIconBox}>
                    <Ionicons name="pie-chart" size={20} color={colors.info} />
                  </View>
                  <View>
                    <View style={styles.pulseCountRow}>
                      <Text style={styles.pulseCount}>{pulse.total}</Text>
                      <Text style={styles.pulseCountLabel}>orders</Text>
                    </View>
                    <Text style={styles.pulseSubLabel}>scheduled for today</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
              </View>

              {/* Segmented Status Progress Bar */}
              <View style={styles.pulseBarTrack}>
                {pulse.in_progress > 0 ? (
                  <View
                    style={[
                      styles.pulseSegment,
                      { flex: pulse.in_progress / safeTotal, backgroundColor: colors.info },
                    ]}
                  />
                ) : null}
                {pulse.queued + pulse.quality_check > 0 ? (
                  <View
                    style={[
                      styles.pulseSegment,
                      {
                        flex: (pulse.queued + pulse.quality_check) / safeTotal,
                        backgroundColor: colors.warning,
                      },
                    ]}
                  />
                ) : null}
                {doneCount > 0 ? (
                  <View
                    style={[
                      styles.pulseSegment,
                      { flex: doneCount / safeTotal, backgroundColor: colors.success },
                    ]}
                  />
                ) : null}
                {pulse.cancelled > 0 ? (
                  <View
                    style={[
                      styles.pulseSegment,
                      { flex: pulse.cancelled / safeTotal, backgroundColor: colors.danger },
                    ]}
                  />
                ) : null}
              </View>

              <View style={styles.pulseLegendGrid}>
                <LegendItem color={colors.info} label="In Progress" count={pulse.in_progress} />
                <LegendItem
                  color={colors.warning}
                  label="Waiting / QC"
                  count={pulse.queued + pulse.quality_check}
                />
                <LegendItem color={colors.success} label="Ready / Done" count={doneCount} />
                <LegendItem color={colors.danger} label="Cancelled" count={pulse.cancelled} />
              </View>
            </AppCard>
          </Pressable>
        </View>
      )}
    </AppScreen>
  );
}

function QuickTile({
  icon,
  label,
  color,
  softColor,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  softColor: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.quickTile, pressed && styles.pressed]}
    >
      <View style={[styles.quickIconBox, { backgroundColor: softColor }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={styles.quickLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function LegendItem({ color, label, count }: { color: string; label: string; count: number }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
      <Text style={styles.legendCount}>{count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    ...typography.h2,
    color: colors.textOnHero,
  },
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...typography.label,
    color: colors.textOnHero,
  },
  greeting: {
    ...typography.h1,
    color: colors.textOnHero,
  },
  dateSubtitle: {
    ...typography.caption,
    color: colors.textOnHeroMuted,
    marginTop: spacing.xs,
  },
  revenueSection: {
    marginTop: spacing.xl,
    gap: spacing.xs,
  },
  revenueLabel: {
    ...typography.caption,
    color: colors.textOnHeroMuted,
  },
  revenueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  revenueAmount: {
    ...typography.heroAmount,
    color: colors.textOnHero,
  },
  deltaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  deltaPositive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  deltaNegative: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  deltaText: {
    ...typography.label,
  },
  body: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  kpiRow: {
    gap: spacing.md,
    paddingRight: spacing.lg,
  },
  kpiCard: {
    width: 158,
    gap: spacing.sm,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    ...typography.h2,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  kpiTitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  ctaWrap: {
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  ctaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  ctaPlusBox: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaTextCol: {
    flex: 1,
    gap: 2,
  },
  ctaTitle: {
    ...typography.h3,
    color: colors.textOnHero,
  },
  ctaSubtitle: {
    ...typography.caption,
    color: colors.textOnHeroMuted,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quickTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    gap: spacing.sm,
  },
  quickIconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    ...typography.label,
    color: colors.textPrimary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  liveText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  pulseCard: {
    gap: spacing.md,
  },
  pulseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pulseLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pulseIconBox: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseCountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  pulseCount: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  pulseCountLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  pulseSubLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  pulseBarTrack: {
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceElevated,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  pulseSegment: {
    height: '100%',
  },
  pulseLegendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendItem: {
    width: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  legendCount: {
    ...typography.label,
    color: colors.textPrimary,
  },
  pressed: {
    opacity: 0.85,
  },
});
