import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { VehicleType, WashJobPriority } from '@/core/supabase/database.types';
import { useAuth } from '@/features/auth/application/use-auth';
import { useCustomersQuery } from '@/features/customers/application/use-customers';
import { useServicesQuery } from '@/features/services/application/use-services';
import { useStaffListQuery } from '@/features/staff/application/use-staff';
import {
  useCreateVehicleMutation,
  useCustomerVehiclesQuery,
} from '@/features/vehicles/application/use-vehicles';
import { VEHICLE_TYPE_OPTIONS, vehicleFormSchema } from '@/features/vehicles/domain/vehicle.types';
import {
  useCreateWashJobMutation,
  washJobKeys,
} from '@/features/wash-jobs/application/use-wash-jobs';
import { washJobRepository } from '@/features/wash-jobs/data/wash-job.repository';
import {
  calculateJobPricing,
  validateDiscountAgainstRole,
} from '@/features/wash-jobs/domain/wash-job.rules';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { useDebounce } from '@/shared/hooks/use-debounce';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';
import { formatCurrency } from '@/shared/utils/money';
import {
  buildWashJobWhatsAppPayload,
  openWashJobWhatsApp,
  type WashJobWhatsAppPayload,
} from '@/shared/utils/whatsapp';

export function CreateWashJobScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currencyConfig, permissions } = useAuth();
  const createMutation = useCreateWashJobMutation();

  const [customerSearch, setCustomerSearch] = useState('');
  const debouncedSearch = useDebounce(customerSearch, 300);
  const { data: customersData } = useCustomersQuery(debouncedSearch, 0);

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedCustomerInfo, setSelectedCustomerInfo] = useState<{
    id: string;
    full_name: string;
    phone: string;
  } | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [priority, setPriority] = useState<WashJobPriority>('normal');
  const [selectedServiceIds, setSelectedServiceIds] = useState<Record<string, number>>({});
  const [discountText, setDiscountText] = useState('0');
  const [notes, setNotes] = useState('');
  const [sendWhatsAppOnCreate, setSendWhatsAppOnCreate] = useState(true);

  const { data: vehicles = [], refetch: refetchVehicles } =
    useCustomerVehiclesQuery(selectedCustomerId);
  const createVehicleMutation = useCreateVehicleMutation();
  const { data: services = [] } = useServicesQuery(false);
  const { data: staffList = [] } = useStaffListQuery(false);

  const [showQuickVehicle, setShowQuickVehicle] = useState(false);
  const [newPlateNumber, setNewPlateNumber] = useState('');
  const [newVehicleMake, setNewVehicleMake] = useState('');
  const [newVehicleModel, setNewVehicleModel] = useState('');
  const [newVehicleType, setNewVehicleType] = useState<VehicleType>('sedan');

  const selectedItems = useMemo(
    () =>
      services
        .filter((svc) => (selectedServiceIds[svc.id] ?? 0) > 0)
        .map((svc) => ({
          serviceId: svc.id,
          unitPrice: Number(svc.base_price),
          quantity: selectedServiceIds[svc.id] ?? 1,
        })),
    [selectedServiceIds, services],
  );

  const discountNumber = Number.parseFloat(discountText) || 0;
  const pricing = useMemo(
    () => calculateJobPricing(selectedItems, discountNumber, currencyConfig.taxRatePct),
    [currencyConfig.taxRatePct, discountNumber, selectedItems],
  );

  const toggleService = (serviceId: string) => {
    setSelectedServiceIds((prev) => {
      const next = { ...prev };
      if (next[serviceId]) {
        delete next[serviceId];
      } else {
        next[serviceId] = 1;
      }
      return next;
    });
  };

  const handleQuickAddVehicle = async () => {
    if (!selectedCustomerId) return;
    const parsed = vehicleFormSchema.safeParse({
      customerId: selectedCustomerId,
      plateNumber: newPlateNumber,
      make: newVehicleMake,
      model: newVehicleModel,
      vehicleType: newVehicleType,
    });
    if (!parsed.success) {
      Alert.alert('Invalid Vehicle Number', parsed.error.issues[0]?.message ?? 'Check input.');
      return;
    }

    try {
      const created = await createVehicleMutation.mutateAsync(parsed.data);
      setNewPlateNumber('');
      setNewVehicleMake('');
      setNewVehicleModel('');
      setShowQuickVehicle(false);
      setSelectedVehicleId(created.id);
      void refetchVehicles();
    } catch (err) {
      Alert.alert('Could Not Add Vehicle', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const selectedServiceDetails = useMemo(
    () =>
      services
        .filter((svc) => (selectedServiceIds[svc.id] ?? 0) > 0)
        .map((svc) => ({
          name: svc.name,
          quantity: selectedServiceIds[svc.id] ?? 1,
        })),
    [selectedServiceIds, services],
  );

  const buildFallbackWhatsAppPayload = (): WashJobWhatsAppPayload | null => {
    const customer =
      selectedCustomerInfo?.id === selectedCustomerId
        ? selectedCustomerInfo
        : (customersData?.items ?? []).find((c) => c.id === selectedCustomerId);
    if (!customer?.phone) {
      return null;
    }

    const vehicle = vehicles.find((v) => v.id === selectedVehicleId);
    const vehicleParts = [vehicle?.plate_number, vehicle?.make, vehicle?.model]
      .map((part) => part?.trim())
      .filter(Boolean);

    return {
      jobNumber: 'New Job',
      statusLabel: 'Queued',
      customerName: customer.full_name,
      customerPhone: customer.phone,
      vehicleLabel: vehicleParts.join(' · ') || 'Vehicle',
      services: selectedServiceDetails,
      totalAmount: pricing.total,
      balanceDue: pricing.total,
    };
  };

  const handleSubmit = async () => {
    if (!selectedCustomerId) {
      Alert.alert('Select Customer', 'Please choose a customer first.');
      return;
    }
    if (!selectedVehicleId) {
      Alert.alert('Select Vehicle', 'Please choose a vehicle for this customer.');
      return;
    }
    if (selectedItems.length === 0) {
      Alert.alert('Select Services', 'Choose at least one wash or detailing service.');
      return;
    }

    const discountErr = validateDiscountAgainstRole(
      pricing.subtotal,
      discountNumber,
      permissions.canApplyLargeDiscount,
    );
    if (discountErr) {
      Alert.alert('Invalid Discount', discountErr);
      return;
    }

    try {
      const jobId = await createMutation.mutateAsync({
        customerId: selectedCustomerId,
        vehicleId: selectedVehicleId,
        assignedStaffId: selectedStaffId || undefined,
        priority,
        discountAmount: discountNumber,
        notes,
        items: selectedItems.map((i) => ({ serviceId: i.serviceId, quantity: i.quantity })),
      });

      let whatsappPayload: WashJobWhatsAppPayload | null = null;
      if (sendWhatsAppOnCreate) {
        try {
          const createdJob = await queryClient.fetchQuery({
            queryKey: washJobKeys.detail(jobId),
            queryFn: () => washJobRepository.getById(jobId),
          });
          whatsappPayload = buildWashJobWhatsAppPayload(createdJob);
        } catch {
          whatsappPayload = buildFallbackWhatsAppPayload();
        }
        if (!whatsappPayload) {
          whatsappPayload = buildFallbackWhatsAppPayload();
        }
      }

      router.replace(`/jobs/${jobId}`);

      if (sendWhatsAppOnCreate && whatsappPayload) {
        const waResult = await openWashJobWhatsApp(whatsappPayload, currencyConfig);
        if (!waResult.ok) {
          Alert.alert('WhatsApp Not Opened', waResult.reason);
        }
      }
    } catch (err) {
      Alert.alert('Could Not Create Job', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  return (
    <AppScreen scroll edges={['bottom']} contentStyle={styles.container}>
      {/* Step 1: Customer */}
      <AppCard style={styles.section}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>1. Customer</Text>
          <Pressable onPress={() => router.push('/customers/new')}>
            <Text style={styles.linkText}>+ New Customer</Text>
          </Pressable>
        </View>
        <AppInput
          label="Search Customer"
          placeholder="Name or phone..."
          value={customerSearch}
          onChangeText={setCustomerSearch}
        />
        <View style={styles.chipWrap}>
          {(customersData?.items ?? []).slice(0, 8).map((c) => {
            const active = c.id === selectedCustomerId;
            return (
              <Pressable
                key={c.id}
                onPress={() => {
                  setSelectedCustomerId(c.id);
                  setSelectedCustomerInfo({ id: c.id, full_name: c.full_name, phone: c.phone });
                  setSelectedVehicleId('');
                }}
                style={[styles.selectChip, active && styles.selectChipActive]}
              >
                <Text style={[styles.chipTitle, active && styles.chipTitleActive]}>
                  {c.full_name}
                </Text>
                <Text style={styles.chipSub}>{c.phone}</Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {/* Step 2: Vehicle */}
      {selectedCustomerId ? (
        <AppCard style={styles.section}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>2. Vehicle Number</Text>
            <Pressable onPress={() => setShowQuickVehicle((v) => !v)}>
              <Text style={styles.linkText}>
                {showQuickVehicle ? 'Cancel' : '+ Add Vehicle Number'}
              </Text>
            </Pressable>
          </View>

          {showQuickVehicle ? (
            <View style={styles.quickVehicleBox}>
              <AppInput
                label="Vehicle Number"
                placeholder="e.g. MH 12 AB 1234"
                autoCapitalize="characters"
                value={newPlateNumber}
                onChangeText={setNewPlateNumber}
              />
              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <AppInput
                    label="Make (Optional)"
                    placeholder="Hyundai"
                    value={newVehicleMake}
                    onChangeText={setNewVehicleMake}
                  />
                </View>
                <View style={styles.flex}>
                  <AppInput
                    label="Model (Optional)"
                    placeholder="Creta"
                    value={newVehicleModel}
                    onChangeText={setNewVehicleModel}
                  />
                </View>
              </View>
              <View style={styles.chipWrap}>
                {VEHICLE_TYPE_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setNewVehicleType(opt.value)}
                    style={[
                      styles.selectChip,
                      newVehicleType === opt.value && styles.selectChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipTitle,
                        newVehicleType === opt.value && styles.chipTitleActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <AppButton
                title="Save & Select Vehicle"
                variant="secondary"
                loading={createVehicleMutation.isPending}
                onPress={() => void handleQuickAddVehicle()}
              />
            </View>
          ) : null}

          {vehicles.length === 0 ? (
            <Text style={styles.mutedText}>
              No vehicles registered for this customer yet. Tap &quot;+ Add Vehicle Number&quot;.
            </Text>
          ) : (
            <View style={styles.chipWrap}>
              {vehicles.map((v) => {
                const active = v.id === selectedVehicleId;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => setSelectedVehicleId(v.id)}
                    style={[styles.selectChip, active && styles.selectChipActive]}
                  >
                    <Text style={[styles.chipTitle, active && styles.chipTitleActive]}>
                      {v.plate_number}
                    </Text>
                    <Text style={styles.chipSub}>
                      {v.make} {v.model}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </AppCard>
      ) : null}

      {/* Step 3: Services */}
      <AppCard style={styles.section}>
        <Text style={styles.sectionTitle}>3. Select Services</Text>
        <View style={styles.serviceList}>
          {services.map((svc) => {
            const selected = Boolean(selectedServiceIds[svc.id]);
            return (
              <Pressable
                key={svc.id}
                onPress={() => toggleService(svc.id)}
                style={[styles.serviceRow, selected && styles.serviceRowActive]}
              >
                <Ionicons
                  name={selected ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={selected ? colors.primaryBright : colors.textMuted}
                />
                <View style={styles.serviceInfo}>
                  <Text style={styles.serviceName}>{svc.name}</Text>
                  <Text style={styles.serviceMeta}>
                    {svc.estimated_minutes} min · {svc.category.replace('_', ' ')}
                  </Text>
                </View>
                <Text style={styles.servicePrice}>
                  {formatCurrency(
                    Number(svc.base_price),
                    currencyConfig.currencyCode,
                    currencyConfig.locale,
                  )}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {/* Step 4: Assignment, Priority & Discount */}
      <AppCard style={styles.section}>
        <Text style={styles.sectionTitle}>4. Bay Assignment & Pricing</Text>
        <Text style={styles.subLabel}>Priority</Text>
        <View style={styles.priorityRow}>
          {(['normal', 'express', 'vip'] as const).map((p) => (
            <Pressable
              key={p}
              onPress={() => setPriority(p)}
              style={[styles.priorityPill, priority === p && styles.selectChipActive]}
            >
              <Text style={[styles.chipTitle, priority === p && styles.chipTitleActive]}>
                {p.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.subLabel}>Assign Washer (Optional)</Text>
        <View style={styles.chipWrap}>
          {staffList.map((member) => {
            const active = selectedStaffId === member.id;
            return (
              <Pressable
                key={member.id}
                onPress={() => setSelectedStaffId(active ? '' : member.id)}
                style={[styles.selectChip, active && styles.selectChipActive]}
              >
                <Text style={[styles.chipTitle, active && styles.chipTitleActive]}>
                  {member.full_name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <AppInput
          label={`Discount (${currencyConfig.currencyCode})`}
          keyboardType="decimal-pad"
          value={discountText}
          onChangeText={setDiscountText}
        />

        <AppInput
          label="Job Notes (Optional)"
          placeholder="Scratch notes, delicate trim, key tag..."
          value={notes}
          onChangeText={setNotes}
          multiline
        />
      </AppCard>

      {/* Pricing Summary */}
      <AppCard elevated style={styles.summaryCard}>
        <SummaryLine
          label="Subtotal"
          value={formatCurrency(
            pricing.subtotal,
            currencyConfig.currencyCode,
            currencyConfig.locale,
          )}
        />
        <SummaryLine
          label="Discount"
          value={`-${formatCurrency(pricing.discount, currencyConfig.currencyCode, currencyConfig.locale)}`}
        />
        {pricing.tax > 0 ? (
          <SummaryLine
            label={`Tax (${currencyConfig.taxRatePct}%)`}
            value={formatCurrency(pricing.tax, currencyConfig.currencyCode, currencyConfig.locale)}
          />
        ) : null}
        <View style={styles.totalDivider} />
        <SummaryLine
          label="Total Due"
          value={formatCurrency(pricing.total, currencyConfig.currencyCode, currencyConfig.locale)}
          bold
        />
      </AppCard>

      <Pressable
        onPress={() => setSendWhatsAppOnCreate((v) => !v)}
        style={[styles.whatsappToggle, sendWhatsAppOnCreate && styles.whatsappToggleActive]}
      >
        <Ionicons
          name={sendWhatsAppOnCreate ? 'checkbox' : 'square-outline'}
          size={22}
          color={sendWhatsAppOnCreate ? colors.success : colors.textMuted}
        />
        <Ionicons name="logo-whatsapp" size={20} color={colors.success} />
        <View style={styles.serviceInfo}>
          <Text style={styles.serviceName}>Open WhatsApp after creating job</Text>
          <Text style={styles.serviceMeta}>
            {selectedCustomerInfo?.id === selectedCustomerId
              ? `Pre-fill confirmation for ${selectedCustomerInfo.full_name} (${selectedCustomerInfo.phone})`
              : 'Send pre-filled job confirmation to customer'}
          </Text>
        </View>
      </Pressable>

      <AppButton
        title="Confirm & Create Wash Job"
        loading={createMutation.isPending}
        onPress={handleSubmit}
      />
    </AppScreen>
  );
}

function SummaryLine({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={bold ? styles.totalLabel : styles.summaryLabel}>{label}</Text>
      <Text style={bold ? styles.totalValue : styles.summaryValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  section: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { ...typography.h3, color: colors.textPrimary },
  linkText: { ...typography.label, color: colors.primaryBright },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  selectChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBright,
  },
  chipTitle: { ...typography.label, color: colors.textPrimary },
  chipTitleActive: { color: colors.primaryBright },
  chipSub: { ...typography.caption, color: colors.textSecondary },
  mutedText: { ...typography.caption, color: colors.textMuted },
  serviceList: { gap: spacing.sm },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  serviceRowActive: {
    borderColor: colors.primaryBright,
    backgroundColor: colors.primarySoft,
  },
  serviceInfo: { flex: 1 },
  serviceName: { ...typography.bodyMedium, color: colors.textPrimary },
  serviceMeta: { ...typography.caption, color: colors.textSecondary },
  servicePrice: { ...typography.h3, color: colors.textPrimary },
  subLabel: { ...typography.label, color: colors.textSecondary },
  priorityRow: { flexDirection: 'row', gap: spacing.sm },
  priorityPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryCard: { gap: spacing.sm },
  summaryLabel: { ...typography.body, color: colors.textSecondary },
  summaryValue: { ...typography.bodyMedium, color: colors.textPrimary },
  totalDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  totalLabel: { ...typography.h3, color: colors.textPrimary },
  totalValue: { ...typography.h2, color: colors.success },
  quickVehicleBox: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  whatsappToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  whatsappToggleActive: {
    backgroundColor: colors.successSoft,
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
});
