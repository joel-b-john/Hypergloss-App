import { useRouter } from 'expo-router';
import React from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useRecentPaymentsQuery,
  useVoidPaymentMutation,
} from '@/features/payments/application/use-payments';
import type { PaymentWithJob } from '@/features/payments/domain/payment.types';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { EmptyState, ErrorState } from '@/shared/components/StateViews';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { colors, spacing, typography } from '@/shared/theme/tokens';
import { formatShortDateTime } from '@/shared/utils/date';
import { formatCurrency } from '@/shared/utils/money';

export function PaymentsLedgerScreen() {
  const router = useRouter();
  const { currencyConfig, permissions } = useAuth();
  const {
    data: payments = [],
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useRecentPaymentsQuery(0);
  const voidMutation = useVoidPaymentMutation();

  const handleVoid = (item: PaymentWithJob) => {
    Alert.alert(
      'Void Payment',
      `Void ${formatCurrency(Number(item.amount), currencyConfig.currencyCode, currencyConfig.locale)} for ${item.wash_job?.job_number ?? 'this job'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Void Payment',
          style: 'destructive',
          onPress: () => {
            void voidMutation.mutateAsync({
              paymentId: item.id,
              reason: 'Voided by manager/owner from Payments Ledger',
            });
          },
        },
      ],
    );
  };

  const renderItem = ({ item }: { item: PaymentWithJob }) => (
    <Pressable
      onPress={() => {
        if (item.wash_job?.id) {
          router.push(`/jobs/${item.wash_job.id}`);
        }
      }}
    >
      <AppCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.jobNum}>{item.wash_job?.job_number ?? 'Wash Order'}</Text>
            <Text style={styles.meta}>
              {item.wash_job?.customer?.full_name ?? 'Customer'} ·{' '}
              {formatShortDateTime(item.paid_at)}
            </Text>
          </View>
          <Text style={[styles.amount, item.is_voided && styles.voided]}>
            {formatCurrency(
              Number(item.amount),
              currencyConfig.currencyCode,
              currencyConfig.locale,
            )}
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <StatusBadge
            label={item.is_voided ? 'Voided' : item.method.replace('_', ' ')}
            tone={item.is_voided ? 'danger' : 'success'}
          />
          {!item.is_voided && permissions.canVoidPayments ? (
            <Pressable onPress={() => handleVoid(item)}>
              <Text style={styles.voidLink}>Void</Text>
            </Pressable>
          ) : null}
        </View>
      </AppCard>
    </Pressable>
  );

  return (
    <AppScreen edges={['bottom']}>
      {isLoading ? (
        <LoadingSkeleton count={4} height={84} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load payments.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <FlatList
          data={payments}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="card-outline"
              title="No payments recorded yet"
              description="Payments recorded on wash jobs appear here."
            />
          }
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  card: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  jobNum: { ...typography.h3, color: colors.textPrimary },
  meta: { ...typography.caption, color: colors.textSecondary },
  amount: { ...typography.h3, color: colors.success },
  voided: { textDecorationLine: 'line-through', color: colors.textMuted },
  voidLink: { ...typography.label, color: colors.danger },
});
