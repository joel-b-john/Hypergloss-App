import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ExpenseCategory } from '@/core/supabase/database.types';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useCreateExpenseMutation,
  useExpensesQuery,
} from '@/features/expenses/application/use-expenses';
import {
  EXPENSE_CATEGORY_OPTIONS,
  expenseFormSchema,
  sumExpenses,
  type ExpenseRow,
} from '@/features/expenses/domain/expense.types';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { EmptyState, ErrorState } from '@/shared/components/StateViews';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { toIsoDateString } from '@/shared/utils/date';
import { formatCurrency } from '@/shared/utils/money';

export function ExpensesScreen() {
  const { currencyConfig, permissions } = useAuth();
  const {
    data: expenses = [],
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useExpensesQuery(0, permissions.canViewExpenses);
  const createMutation = useCreateExpenseMutation();

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [vendor, setVendor] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [expenseDate, setExpenseDate] = useState(() => toIsoDateString(new Date()));

  const totalRecent = useMemo(() => sumExpenses(expenses), [expenses]);

  if (!permissions.canViewExpenses) {
    return (
      <AppScreen edges={['bottom']}>
        <ErrorState
          title="Restricted Module"
          message="Expenses are restricted to shop managers and owners."
        />
      </AppScreen>
    );
  }

  const availableCategories = EXPENSE_CATEGORY_OPTIONS.filter(
    (c) => permissions.canViewSalaryExpenses || c.value !== 'salaries',
  );

  const handleSave = async () => {
    const parsed = expenseFormSchema.safeParse({
      category,
      title,
      amount,
      expenseDate,
      vendor,
    });

    if (!parsed.success) {
      Alert.alert('Invalid Expense', parsed.error.issues[0]?.message ?? 'Check your inputs.');
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      setTitle('');
      setAmount('');
      setVendor('');
      setShowForm(false);
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const renderExpense = ({ item }: { item: ExpenseRow }) => (
    <AppCard style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.meta}>
            {item.category.replace('_', ' ').toUpperCase()} · {item.expense_date}
            {item.vendor ? ` · ${item.vendor}` : ''}
          </Text>
        </View>
        <Text style={styles.amount}>
          {formatCurrency(Number(item.amount), currencyConfig.currencyCode, currencyConfig.locale)}
        </Text>
      </View>
    </AppCard>
  );

  return (
    <AppScreen edges={['bottom']}>
      <View style={styles.headerCard}>
        <AppCard elevated style={styles.summary}>
          <View>
            <Text style={styles.meta}>Recent Tracked Expenses</Text>
            <Text style={styles.total}>
              {formatCurrency(totalRecent, currencyConfig.currencyCode, currencyConfig.locale)}
            </Text>
          </View>
          <AppButton
            title={showForm ? 'Close' : '+ Log Expense'}
            variant={showForm ? 'secondary' : 'primary'}
            icon={
              <Ionicons name={showForm ? 'close' : 'add'} size={18} color={colors.textOnHero} />
            }
            onPress={() => setShowForm((v) => !v)}
          />
        </AppCard>
      </View>

      {showForm ? (
        <AppCard elevated style={styles.formCard}>
          <AppInput
            label="Title"
            placeholder="Snow Foam 20L Drum"
            value={title}
            onChangeText={setTitle}
          />
          <AppInput
            label="Amount"
            keyboardType="decimal-pad"
            placeholder="65.00"
            value={amount}
            onChangeText={setAmount}
          />
          <AppInput label="Date (YYYY-MM-DD)" value={expenseDate} onChangeText={setExpenseDate} />
          <AppInput label="Vendor (Optional)" value={vendor} onChangeText={setVendor} />
          <View style={styles.catWrap}>
            {availableCategories.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => setCategory(opt.value)}
                style={[styles.catChip, category === opt.value && styles.catChipActive]}
              >
                <Text style={[styles.catText, category === opt.value && styles.catTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <AppButton title="Save Expense" loading={createMutation.isPending} onPress={handleSave} />
        </AppCard>
      ) : null}

      {isLoading ? (
        <LoadingSkeleton count={4} height={74} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load expenses.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <FlatList
          data={expenses}
          keyExtractor={(item) => item.id}
          renderItem={renderExpense}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title="No expenses logged"
              description="Track supplies, utilities, rent, and maintenance costs here."
            />
          }
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  headerCard: { padding: spacing.lg, paddingBottom: spacing.sm },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  total: { ...typography.h2, color: colors.danger, marginTop: 2 },
  formCard: { marginHorizontal: spacing.lg, marginBottom: spacing.md, gap: spacing.md },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBright },
  catText: { ...typography.label, color: colors.textSecondary },
  catTextActive: { color: colors.primaryBright },
  list: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  card: { gap: spacing.xs },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex: { flex: 1, paddingRight: spacing.md },
  title: { ...typography.h3, color: colors.textPrimary },
  meta: { ...typography.caption, color: colors.textSecondary },
  amount: { ...typography.h3, color: colors.danger },
});
