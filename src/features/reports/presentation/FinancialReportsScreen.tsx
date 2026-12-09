import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/features/auth/application/use-auth';
import { useFinancialReportQuery } from '@/features/reports/application/use-reports';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { ErrorState } from '@/shared/components/StateViews';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { getDateRangeForPreset } from '@/shared/utils/date';
import { formatCurrency } from '@/shared/utils/money';

type Preset = 'today' | 'week' | 'month';

export function FinancialReportsScreen() {
  const { currencyConfig, permissions } = useAuth();
  const [preset, setPreset] = useState<Preset>('month');
  const range = useMemo(() => getDateRangeForPreset(preset), [preset]);

  const { data, isLoading, isRefetching, error, refetch } = useFinancialReportQuery(
    range.startDate,
    range.endDate,
    permissions.canViewFinancialReports,
  );

  if (!permissions.canViewFinancialReports) {
    return (
      <AppScreen edges={['bottom']}>
        <ErrorState
          title="Restricted Report"
          message="Financial reports require manager or owner authorization."
        />
      </AppScreen>
    );
  }

  return (
    <AppScreen
      scroll
      refreshing={isRefetching}
      onRefresh={() => void refetch()}
      edges={['bottom']}
      contentStyle={styles.container}
    >
      <View style={styles.presetRow}>
        {(['today', 'week', 'month'] as const).map((p) => (
          <Pressable
            key={p}
            onPress={() => setPreset(p)}
            style={[styles.presetChip, preset === p && styles.presetActive]}
          >
            <Text style={[styles.presetText, preset === p && styles.presetTextActive]}>
              {p === 'today' ? 'Today' : p === 'week' ? 'Last 7 Days' : 'This Month'}
            </Text>
          </Pressable>
        ))}
      </View>

      {isLoading ? (
        <LoadingSkeleton count={3} height={110} />
      ) : error || !data ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load report.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <AppCard elevated style={styles.section}>
            <Text style={styles.sectionTitle}>
              Cash Flow ({data.start_date} to {data.end_date})
            </Text>
            <MetricRow
              label="Collected Revenue"
              value={formatCurrency(
                data.collected_revenue,
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
              color={colors.success}
            />
            <MetricRow
              label="Total Expenses"
              value={formatCurrency(
                data.total_expenses,
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
              color={colors.danger}
            />
            <View style={styles.divider} />
            <MetricRow
              label="Net Cash Flow"
              value={formatCurrency(
                data.net_cash_flow,
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
              color={data.net_cash_flow >= 0 ? colors.success : colors.danger}
              bold
            />
          </AppCard>

          <AppCard style={styles.section}>
            <Text style={styles.sectionTitle}>Billing Overview ({data.job_count} Jobs)</Text>
            <MetricRow
              label="Gross Billed"
              value={formatCurrency(
                data.gross_billed,
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
            />
            <MetricRow
              label="Discounts Given"
              value={formatCurrency(
                data.total_discounts,
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
            />
            <MetricRow
              label="Outstanding Receivables"
              value={formatCurrency(
                data.outstanding_balance,
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
              color={colors.warning}
            />
          </AppCard>

          <AppCard style={styles.section}>
            <Text style={styles.sectionTitle}>Top Services</Text>
            {data.top_services.length === 0 ? (
              <Text style={styles.muted}>No completed service items in this range.</Text>
            ) : (
              data.top_services.map((svc) => (
                <MetricRow
                  key={svc.service_name}
                  label={`${svc.service_name} (${svc.units_sold})`}
                  value={formatCurrency(
                    svc.total_revenue,
                    currencyConfig.currencyCode,
                    currencyConfig.locale,
                  )}
                />
              ))
            )}
          </AppCard>
        </>
      )}
    </AppScreen>
  );
}

function MetricRow({
  label,
  value,
  color,
  bold,
}: {
  label: string;
  value: string;
  color?: string;
  bold?: boolean;
}) {
  return (
    <View style={styles.metricRow}>
      <Text style={bold ? styles.metricLabelBold : styles.metricLabel}>{label}</Text>
      <Text style={[bold ? styles.metricValBold : styles.metricVal, color ? { color } : null]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  presetRow: { flexDirection: 'row', gap: spacing.sm },
  presetChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBright },
  presetText: { ...typography.label, color: colors.textSecondary },
  presetTextActive: { color: colors.primaryBright },
  section: { gap: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.textPrimary },
  divider: { height: 1, backgroundColor: colors.border },
  metricRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metricLabel: { ...typography.body, color: colors.textSecondary, flex: 1 },
  metricLabelBold: { ...typography.h3, color: colors.textPrimary, flex: 1 },
  metricVal: { ...typography.bodyMedium, color: colors.textPrimary },
  metricValBold: { ...typography.h2, color: colors.textPrimary },
  muted: { ...typography.caption, color: colors.textMuted },
});
