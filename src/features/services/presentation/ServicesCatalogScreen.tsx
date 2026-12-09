import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { ServiceCategory } from '@/core/supabase/database.types';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useCreateServiceMutation,
  useDeleteServiceMutation,
  useServicesQuery,
  useUpdateServiceMutation,
} from '@/features/services/application/use-services';
import {
  SERVICE_CATEGORY_OPTIONS,
  serviceFormSchema,
  type ServiceItem,
} from '@/features/services/domain/service.types';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { EmptyState, ErrorState } from '@/shared/components/StateViews';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { formatCurrency } from '@/shared/utils/money';

export function ServicesCatalogScreen() {
  const { profile, currencyConfig, permissions } = useAuth();
  const [showInactive, setShowInactive] = useState(false);
  const {
    data: services = [],
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useServicesQuery(permissions.canManageServices && showInactive);
  const createMutation = useCreateServiceMutation();
  const updateMutation = useUpdateServiceMutation();
  const deleteMutation = useDeleteServiceMutation();

  const [showForm, setShowForm] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('30');
  const [category, setCategory] = useState<ServiceCategory>('exterior');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const resetForm = () => {
    setEditingServiceId(null);
    setName('');
    setBasePrice('');
    setEstimatedMinutes('30');
    setCategory('exterior');
    setDescription('');
    setIsActive(true);
    setShowForm(false);
  };

  const openCreateForm = () => {
    if (showForm && !editingServiceId) {
      resetForm();
      return;
    }
    setEditingServiceId(null);
    setName('');
    setBasePrice('');
    setEstimatedMinutes('30');
    setCategory('exterior');
    setDescription('');
    setIsActive(true);
    setShowForm(true);
  };

  const openEditForm = (item: ServiceItem) => {
    setEditingServiceId(item.id);
    setName(item.name);
    setBasePrice(String(item.base_price));
    setEstimatedMinutes(String(item.estimated_minutes));
    setCategory(item.category);
    setDescription(item.description ?? '');
    setIsActive(item.is_active);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!permissions.canManageServices) {
      Alert.alert(
        'Owner Access Required',
        'Only the shop owner can add, edit, or delete services.',
      );
      return;
    }

    const parsed = serviceFormSchema.safeParse({
      name,
      basePrice,
      estimatedMinutes,
      category,
      description,
      isActive,
    });

    if (!parsed.success) {
      Alert.alert('Invalid Service', parsed.error.issues[0]?.message ?? 'Check your inputs.');
      return;
    }

    try {
      if (editingServiceId) {
        await updateMutation.mutateAsync({ id: editingServiceId, input: parsed.data });
      } else {
        await createMutation.mutateAsync(parsed.data);
      }
      resetForm();
    } catch (err) {
      Alert.alert('Could Not Save', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const confirmDelete = (item: ServiceItem) => {
    Alert.alert(
      'Delete Service',
      `Delete "${item.name}"? If past wash orders use this service, it will be deactivated instead so historical invoices remain accurate.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteMutation
              .mutateAsync(item.id)
              .then((outcome) => {
                if (editingServiceId === item.id) {
                  resetForm();
                }
                if (outcome === 'deactivated') {
                  Alert.alert(
                    'Service Deactivated',
                    `"${item.name}" is referenced by past wash jobs, so it was deactivated and hidden from new orders.`,
                  );
                }
              })
              .catch((err) => {
                Alert.alert(
                  'Delete Failed',
                  err instanceof Error ? err.message : 'Could not delete service.',
                );
              });
          },
        },
      ],
    );
  };

  const renderService = ({ item }: { item: ServiceItem }) => (
    <AppCard style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.meta}>
            {item.category.replace('_', ' ').toUpperCase()} · {item.estimated_minutes} min
          </Text>
        </View>
        <Text style={styles.price}>
          {formatCurrency(
            Number(item.base_price),
            currencyConfig.currencyCode,
            currencyConfig.locale,
          )}
        </Text>
      </View>
      {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}
      <View style={styles.cardFooter}>
        {!item.is_active ? <StatusBadge label="Inactive" tone="neutral" /> : <View />}
        {permissions.canManageServices ? (
          <View style={styles.cardActions}>
            <Pressable
              onPress={() => openEditForm(item)}
              style={styles.editBtn}
              accessibilityLabel={`Edit ${item.name}`}
            >
              <Ionicons name="create-outline" size={16} color={colors.primaryBright} />
              <Text style={styles.editText}>Edit</Text>
            </Pressable>
            <Pressable
              onPress={() => confirmDelete(item)}
              disabled={deleteMutation.isPending}
              style={styles.deleteBtn}
              accessibilityLabel={`Delete ${item.name}`}
            >
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
              <Text style={styles.deleteText}>Delete</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </AppCard>
  );

  return (
    <AppScreen edges={['bottom']}>
      {permissions.canManageServices ? (
        <View style={styles.topAction}>
          <AppButton
            title={showForm ? 'Close Form' : '+ Add New Service'}
            variant={showForm ? 'secondary' : 'primary'}
            icon={
              <Ionicons name={showForm ? 'close' : 'add'} size={18} color={colors.textOnHero} />
            }
            onPress={openCreateForm}
          />
          <View style={styles.filterRow}>
            <Text style={styles.switchMeta}>Show inactive services</Text>
            <Switch
              value={showInactive}
              onValueChange={setShowInactive}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>
        </View>
      ) : (
        <View style={styles.readOnlyNote}>
          <Ionicons name="lock-closed-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.readOnlyText}>
            Signed in as {profile?.role ?? 'staff'} — only the shop owner can add, edit, or delete
            services.
          </Text>
        </View>
      )}

      {showForm && permissions.canManageServices ? (
        <AppCard elevated style={styles.formCard}>
          <Text style={styles.formTitle}>
            {editingServiceId ? 'Edit Service' : 'Add New Service'}
          </Text>
          <AppInput
            label="Service Name"
            placeholder="Ceramic Foam Gloss"
            value={name}
            onChangeText={setName}
          />
          <AppInput
            label={`Price (${currencyConfig.currencyCode === 'INR' ? 'Rs.' : currencyConfig.currencyCode})`}
            keyboardType="decimal-pad"
            placeholder="499.00"
            value={basePrice}
            onChangeText={setBasePrice}
          />
          <AppInput
            label="Estimated Minutes"
            keyboardType="number-pad"
            value={estimatedMinutes}
            onChangeText={setEstimatedMinutes}
          />
          <View style={styles.catWrap}>
            {SERVICE_CATEGORY_OPTIONS.map((opt) => (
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
          <AppInput
            label="Description (Optional)"
            value={description}
            onChangeText={setDescription}
          />
          {editingServiceId ? (
            <View style={styles.rowBetween}>
              <Text style={styles.switchLabel}>Active in Service Catalog</Text>
              <Switch
                value={isActive}
                onValueChange={setIsActive}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>
          ) : null}
          <AppButton
            title={editingServiceId ? 'Update Service' : 'Save Service'}
            loading={createMutation.isPending || updateMutation.isPending}
            onPress={() => void handleSave()}
          />
        </AppCard>
      ) : null}

      {isLoading ? (
        <LoadingSkeleton count={4} height={84} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load services.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <FlatList
          data={services}
          keyExtractor={(item) => item.id}
          renderItem={renderService}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="sparkles-outline"
              title="No services configured"
              description="The shop owner can add wash packages and add-ons here."
            />
          }
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  topAction: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchMeta: { ...typography.caption, color: colors.textSecondary },
  readOnlyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  readOnlyText: { ...typography.caption, color: colors.textSecondary, flex: 1 },
  formCard: { marginHorizontal: spacing.lg, marginBottom: spacing.md, gap: spacing.md },
  formTitle: { ...typography.h3, color: colors.textPrimary },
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
  switchLabel: { ...typography.bodyMedium, color: colors.textPrimary },
  list: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  card: { gap: spacing.xs },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex: { flex: 1, paddingRight: spacing.md },
  name: { ...typography.h3, color: colors.textPrimary },
  meta: { ...typography.caption, color: colors.textSecondary },
  price: { ...typography.h3, color: colors.success },
  desc: { ...typography.caption, color: colors.textMuted },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.primarySoft,
  },
  editText: { ...typography.label, color: colors.primaryBright },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.dangerSoft,
  },
  deleteText: { ...typography.label, color: colors.danger },
});
