import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PaymentMethod, WashJobStatus } from '@/core/supabase/database.types';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useJobPaymentsQuery,
  useRecordPaymentMutation,
} from '@/features/payments/application/use-payments';
import { PAYMENT_METHOD_OPTIONS } from '@/features/payments/domain/payment.types';
import {
  useTransitionWashJobMutation,
  useWashJobDetailQuery,
} from '@/features/wash-jobs/application/use-wash-jobs';
import {
  getAvailableNextStatuses,
  PAYMENT_STATUS_META,
  WASH_JOB_STATUS_META,
} from '@/features/wash-jobs/domain/wash-job.rules';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { ErrorState } from '@/shared/components/StateViews';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { formatShortDateTime } from '@/shared/utils/date';
import { createIdempotencyKey } from '@/shared/utils/idempotency';
import { formatCurrency } from '@/shared/utils/money';
import { buildWashJobWhatsAppPayload, openWashJobWhatsApp } from '@/shared/utils/whatsapp';

export function WashJobDetailScreen({ jobId }: { jobId: string }) {
  const { currencyConfig, permissions } = useAuth();
  const { data: job, isLoading, isRefetching, error, refetch } = useWashJobDetailQuery(jobId);
  const { data: payments = [] } = useJobPaymentsQuery(jobId);

  const transitionMutation = useTransitionWashJobMutation(jobId);
  const recordPaymentMutation = useRecordPaymentMutation();

  const [showPayForm, setShowPayForm] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payReference, setPayReference] = useState('');
  // Persist one idempotency key per payment attempt until confirmed or reset
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey('pay'),
  );

  if (isLoading) {
    return (
      <AppScreen edges={['bottom']}>
        <LoadingSkeleton count={3} height={120} />
      </AppScreen>
    );
  }

  if (error || !job) {
    return (
      <AppScreen edges={['bottom']}>
        <ErrorState
          message={error instanceof Error ? error.message : 'Wash job not found.'}
          onRetry={() => void refetch()}
        />
      </AppScreen>
    );
  }

  const statusMeta = WASH_JOB_STATUS_META[job.status];
  const payMeta = PAYMENT_STATUS_META[job.payment_status];
  const nextStatuses = getAvailableNextStatuses(job.status, permissions.canCancelInProgressJob);
  const balanceDue = Number(job.balance_due);

  const handleTransition = async (nextStatus: WashJobStatus) => {
    try {
      await transitionMutation.mutateAsync({ nextStatus });
    } catch (err) {
      Alert.alert(
        'Status Update Failed',
        err instanceof Error ? err.message : 'Could not update status.',
      );
    }
  };

  const handleSendWhatsApp = async () => {
    const payload = buildWashJobWhatsAppPayload(job);
    if (!payload) {
      Alert.alert('No Phone Number', 'This customer does not have a phone number on file.');
      return;
    }
    const result = await openWashJobWhatsApp(payload, currencyConfig);
    if (!result.ok) {
      Alert.alert('WhatsApp Not Opened', result.reason);
    }
  };

  const handlePayment = async () => {
    const amountNum = Number.parseFloat(payAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive payment amount.');
      return;
    }
    if (amountNum > balanceDue) {
      Alert.alert('Overpayment Blocked', `Remaining balance is ${balanceDue.toFixed(2)}.`);
      return;
    }

    try {
      await recordPaymentMutation.mutateAsync({
        washJobId: job.id,
        amount: amountNum,
        method: payMethod,
        idempotencyKey: pendingIdempotencyKey,
        referenceNumber: payReference || undefined,
      });
      setPendingIdempotencyKey(createIdempotencyKey('pay'));
      setPayAmount('');
      setPayReference('');
      setShowPayForm(false);
    } catch (err) {
      Alert.alert(
        'Payment Not Recorded',
        err instanceof Error ? err.message : 'Please check your connection and retry.',
      );
    }
  };

  return (
    <AppScreen
      scroll
      refreshing={isRefetching}
      onRefresh={() => void refetch()}
      edges={['bottom']}
      contentStyle={styles.container}
    >
      {/* Header Summary */}
      <AppCard elevated style={styles.section}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.jobNumber}>{job.job_number}</Text>
            <Text style={styles.subtitle}>{formatShortDateTime(job.created_at)}</Text>
          </View>
          <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
        </View>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <Ionicons name="car-sport-outline" size={18} color={colors.primaryBright} />
          <Text style={styles.infoText}>
            {job.vehicle
              ? `${job.vehicle.plate_number} · ${job.vehicle.make} ${job.vehicle.model}`
              : 'Vehicle'}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="person-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.infoText}>
            {job.customer ? `${job.customer.full_name} (${job.customer.phone})` : 'Customer'}
          </Text>
        </View>
        {job.notes ? <Text style={styles.notes}>Notes: {job.notes}</Text> : null}
        {job.customer?.phone ? (
          <AppButton
            title="Send WhatsApp Update"
            variant="secondary"
            icon={<Ionicons name="logo-whatsapp" size={18} color={colors.success} />}
            onPress={() => void handleSendWhatsApp()}
          />
        ) : null}
      </AppCard>

      {/* Workflow Transitions */}
      {nextStatuses.length > 0 ? (
        <AppCard style={styles.section}>
          <Text style={styles.sectionTitle}>Workflow Actions</Text>
          <View style={styles.actionStack}>
            {nextStatuses.map((next) => {
              const meta = WASH_JOB_STATUS_META[next];
              const isCancel = next === 'cancelled';
              return (
                <AppButton
                  key={next}
                  title={isCancel ? 'Cancel Job' : `Move to ${meta.label}`}
                  variant={isCancel ? 'danger' : 'primary'}
                  loading={transitionMutation.isPending}
                  onPress={() => void handleTransition(next)}
                />
              );
            })}
          </View>
        </AppCard>
      ) : null}

      {/* Snapshotted Services */}
      <AppCard style={styles.section}>
        <Text style={styles.sectionTitle}>Services (Locked Pricing)</Text>
        {job.items.map((item) => (
          <View key={item.id} style={styles.rowBetween}>
            <Text style={styles.itemName}>
              {item.service_name_snapshot} × {item.quantity}
            </Text>
            <Text style={styles.itemPrice}>
              {formatCurrency(
                Number(item.line_total),
                currencyConfig.currencyCode,
                currencyConfig.locale,
              )}
            </Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.rowBetween}>
          <Text style={styles.subtitle}>Total</Text>
          <Text style={styles.totalText}>
            {formatCurrency(
              Number(job.total_amount),
              currencyConfig.currencyCode,
              currencyConfig.locale,
            )}
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <StatusBadge label={payMeta.label} tone={payMeta.tone} />
          <Text style={styles.balanceText}>
            Balance:{' '}
            {formatCurrency(balanceDue, currencyConfig.currencyCode, currencyConfig.locale)}
          </Text>
        </View>

        {balanceDue > 0 && job.status !== 'cancelled' ? (
          <AppButton
            title={showPayForm ? 'Hide Payment Form' : 'Record Payment'}
            variant="success"
            onPress={() => {
              if (!payAmount) {
                setPayAmount(balanceDue.toFixed(2));
              }
              setShowPayForm((v) => !v);
            }}
          />
        ) : null}

        {showPayForm ? (
          <View style={styles.payForm}>
            <AppInput
              label="Amount"
              keyboardType="decimal-pad"
              value={payAmount}
              onChangeText={setPayAmount}
            />
            <View style={styles.methodRow}>
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value}
                  onPress={() => setPayMethod(opt.value)}
                  style={[styles.methodChip, payMethod === opt.value && styles.methodChipActive]}
                >
                  <Text
                    style={[styles.methodText, payMethod === opt.value && styles.methodTextActive]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <AppInput
              label="Reference # (Optional)"
              placeholder="Card auth / transfer ID"
              value={payReference}
              onChangeText={setPayReference}
            />
            <AppButton
              title="Confirm Payment"
              loading={recordPaymentMutation.isPending}
              onPress={handlePayment}
            />
          </View>
        ) : null}
      </AppCard>

      {/* Payment Ledger */}
      {payments.length > 0 ? (
        <AppCard style={styles.section}>
          <Text style={styles.sectionTitle}>Payments</Text>
          {payments.map((p) => (
            <View key={p.id} style={styles.rowBetween}>
              <View>
                <Text style={[styles.itemName, p.is_voided && styles.voided]}>
                  {p.method.toUpperCase()} {p.is_voided ? '(VOIDED)' : ''}
                </Text>
                <Text style={styles.subtitle}>{formatShortDateTime(p.paid_at)}</Text>
              </View>
              <Text style={[styles.itemPrice, p.is_voided && styles.voided]}>
                {formatCurrency(
                  Number(p.amount),
                  currencyConfig.currencyCode,
                  currencyConfig.locale,
                )}
              </Text>
            </View>
          ))}
        </AppCard>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  section: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  jobNumber: { ...typography.h2, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textSecondary },
  divider: { height: 1, backgroundColor: colors.borderSubtle },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  infoText: { ...typography.bodyMedium, color: colors.textPrimary },
  notes: { ...typography.caption, color: colors.textSecondary },
  sectionTitle: { ...typography.h3, color: colors.textPrimary },
  actionStack: { gap: spacing.sm },
  itemName: { ...typography.body, color: colors.textPrimary },
  itemPrice: { ...typography.bodyMedium, color: colors.textPrimary },
  totalText: { ...typography.h3, color: colors.textPrimary },
  balanceText: { ...typography.h3, color: colors.warning },
  payForm: {
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  methodChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  methodChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBright,
  },
  methodText: { ...typography.label, color: colors.textSecondary },
  methodTextActive: { color: colors.primaryBright },
  voided: { textDecorationLine: 'line-through', color: colors.textMuted },
});
