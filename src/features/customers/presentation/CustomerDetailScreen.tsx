import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { VehicleType } from '@/core/supabase/database.types';
import { useCustomerDetailQuery } from '@/features/customers/application/use-customers';
import {
  useCreateVehicleMutation,
  useCustomerVehiclesQuery,
} from '@/features/vehicles/application/use-vehicles';
import { VEHICLE_TYPE_OPTIONS, vehicleFormSchema } from '@/features/vehicles/domain/vehicle.types';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { ErrorState } from '@/shared/components/StateViews';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';

export function CustomerDetailScreen({ customerId }: { customerId: string }) {
  const { data: customer, isLoading, error, refetch } = useCustomerDetailQuery(customerId);
  const { data: vehicles = [], refetch: refetchVehicles } = useCustomerVehiclesQuery(customerId);
  const createVehicleMutation = useCreateVehicleMutation();

  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [plateNumber, setPlateNumber] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('sedan');

  if (isLoading) {
    return (
      <AppScreen edges={['bottom']}>
        <LoadingSkeleton count={2} height={100} />
      </AppScreen>
    );
  }

  if (error || !customer) {
    return (
      <AppScreen edges={['bottom']}>
        <ErrorState
          message={error instanceof Error ? error.message : 'Customer not found.'}
          onRetry={() => void refetch()}
        />
      </AppScreen>
    );
  }

  const handleAddVehicle = async () => {
    const parsed = vehicleFormSchema.safeParse({
      customerId,
      plateNumber,
      make,
      model,
      color,
      vehicleType,
    });

    if (!parsed.success) {
      Alert.alert('Check Vehicle Details', parsed.error.issues[0]?.message ?? 'Invalid input.');
      return;
    }

    try {
      await createVehicleMutation.mutateAsync(parsed.data);
      setPlateNumber('');
      setMake('');
      setModel('');
      setColor('');
      setShowVehicleForm(false);
      void refetchVehicles();
    } catch (err) {
      Alert.alert(
        'Could Not Register Vehicle',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  return (
    <AppScreen scroll edges={['bottom']} contentStyle={styles.container}>
      <AppCard elevated style={styles.section}>
        <Text style={styles.name}>{customer.full_name}</Text>
        <Text style={styles.meta}>{customer.phone}</Text>
        {customer.email ? <Text style={styles.meta}>{customer.email}</Text> : null}
        {customer.notes ? <Text style={styles.notes}>{customer.notes}</Text> : null}
      </AppCard>

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Vehicle Numbers ({vehicles.length})</Text>
        <Pressable onPress={() => setShowVehicleForm((v) => !v)}>
          <Text style={styles.linkText}>{showVehicleForm ? 'Cancel' : '+ Add Vehicle Number'}</Text>
        </Pressable>
      </View>

      {showVehicleForm ? (
        <AppCard style={styles.section}>
          <AppInput
            label="Vehicle Number"
            placeholder="e.g. MH 12 AB 1234"
            autoCapitalize="characters"
            value={plateNumber}
            onChangeText={setPlateNumber}
          />
          <AppInput
            label="Make (Optional)"
            placeholder="Hyundai"
            value={make}
            onChangeText={setMake}
          />
          <AppInput
            label="Model (Optional)"
            placeholder="Creta"
            value={model}
            onChangeText={setModel}
          />
          <AppInput
            label="Color (Optional)"
            placeholder="White"
            value={color}
            onChangeText={setColor}
          />
          <View style={styles.typeWrap}>
            {VEHICLE_TYPE_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => setVehicleType(opt.value)}
                style={[styles.typeChip, vehicleType === opt.value && styles.typeChipActive]}
              >
                <Text style={[styles.typeText, vehicleType === opt.value && styles.typeTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <AppButton
            title="Save Vehicle Number"
            loading={createVehicleMutation.isPending}
            onPress={handleAddVehicle}
          />
        </AppCard>
      ) : null}

      {vehicles.map((v) => (
        <AppCard key={v.id} style={styles.vehicleCard}>
          <View style={styles.vehicleIcon}>
            <Ionicons name="car-sport-outline" size={20} color={colors.warning} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.plate}>{v.plate_number}</Text>
            <Text style={styles.meta}>
              {v.make} {v.model}
              {v.color ? ` · ${v.color}` : ''} ({v.vehicle_type.toUpperCase()})
            </Text>
          </View>
        </AppCard>
      ))}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  section: { gap: spacing.md },
  name: { ...typography.h2, color: colors.textPrimary },
  meta: { ...typography.body, color: colors.textSecondary },
  notes: { ...typography.caption, color: colors.textMuted },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { ...typography.h3, color: colors.textPrimary },
  linkText: { ...typography.label, color: colors.primaryBright },
  typeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  typeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBright },
  typeText: { ...typography.label, color: colors.textSecondary },
  typeTextActive: { color: colors.primaryBright },
  vehicleCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  vehicleIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  plate: { ...typography.h3, color: colors.textPrimary },
});
