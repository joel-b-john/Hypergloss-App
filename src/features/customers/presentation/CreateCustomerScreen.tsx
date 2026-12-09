import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { VehicleType } from '@/core/supabase/database.types';
import { useCreateCustomerMutation } from '@/features/customers/application/use-customers';
import {
  customerFormSchema,
  customerVehicleDraftSchema,
  normalizeVehiclePlateKey,
  type CustomerFormInput,
  type CustomerVehicleDraft,
} from '@/features/customers/domain/customer.types';
import { VEHICLE_TYPE_OPTIONS } from '@/features/vehicles/domain/vehicle.types';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';

interface VehicleDraftRow extends CustomerVehicleDraft {
  key: string;
}

function createEmptyVehicleRow(): VehicleDraftRow {
  return {
    key: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    plateNumber: '',
    make: '',
    model: '',
    vehicleType: 'sedan',
  };
}

export function CreateCustomerScreen() {
  const router = useRouter();
  const createMutation = useCreateCustomerMutation();
  const [vehicleRows, setVehicleRows] = useState<VehicleDraftRow[]>([createEmptyVehicleRow()]);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerFormInput>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: { fullName: '', phone: '', email: '', notes: '' },
  });

  const updateVehicleRow = <K extends keyof VehicleDraftRow>(
    key: string,
    field: K,
    value: VehicleDraftRow[K],
  ) => {
    setVehicleRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  };

  const addVehicleRow = () => {
    setVehicleRows((prev) => [...prev, createEmptyVehicleRow()]);
  };

  const removeVehicleRow = (key: string) => {
    setVehicleRows((prev) => (prev.length > 1 ? prev.filter((row) => row.key !== key) : prev));
  };

  const onSubmit = async (values: CustomerFormInput) => {
    const nonEmptyVehicles = vehicleRows.filter(
      (row) => row.plateNumber.trim().length > 0 || (row.make ?? '').trim().length > 0,
    );

    const validatedVehicles: CustomerVehicleDraft[] = [];
    const seenPlates = new Set<string>();

    for (let i = 0; i < nonEmptyVehicles.length; i += 1) {
      const row = nonEmptyVehicles[i]!;
      const parsed = customerVehicleDraftSchema.safeParse({
        plateNumber: row.plateNumber,
        make: row.make,
        model: row.model,
        vehicleType: row.vehicleType,
      });
      if (!parsed.success) {
        Alert.alert(
          `Vehicle #${i + 1}`,
          parsed.error.issues[0]?.message ?? 'Enter a valid vehicle number.',
        );
        return;
      }

      const normalizedKey = normalizeVehiclePlateKey(parsed.data.plateNumber);
      if (seenPlates.has(normalizedKey)) {
        Alert.alert(
          'Duplicate Vehicle Number',
          `Vehicle number ${parsed.data.plateNumber.toUpperCase()} was entered more than once.`,
        );
        return;
      }
      seenPlates.add(normalizedKey);
      validatedVehicles.push(parsed.data);
    }

    try {
      const customer = await createMutation.mutateAsync({
        customer: values,
        vehicles: validatedVehicles,
      });
      router.replace(`/customers/${customer.id}`);
    } catch (err) {
      Alert.alert(
        'Could Not Save Customer',
        err instanceof Error ? err.message : 'Please review your inputs.',
      );
    }
  };

  return (
    <AppScreen scroll edges={['bottom']} contentStyle={styles.container}>
      <AppCard style={styles.card}>
        <Text style={styles.sectionTitle}>Customer Details</Text>
        <Controller
          control={control}
          name="fullName"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Full Name"
              placeholder="e.g. Rahul Sharma"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.fullName?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="phone"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Phone Number"
              placeholder="+91 98765 43210"
              keyboardType="phone-pad"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.phone?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Email (Optional)"
              placeholder="rahul@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={value ?? ''}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.email?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="notes"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Preferences / Notes"
              placeholder="Prefers matte trim dressing..."
              multiline
              value={value ?? ''}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.notes?.message}
            />
          )}
        />
      </AppCard>

      <AppCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.sectionTitle}>Vehicle Numbers</Text>
            <Text style={styles.helperSub}>Add one or multiple vehicles for this customer</Text>
          </View>
        </View>

        {vehicleRows.map((row, idx) => (
          <View key={row.key} style={styles.vehicleBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.vehicleHeader}>Vehicle #{idx + 1}</Text>
              {vehicleRows.length > 1 ? (
                <Pressable onPress={() => removeVehicleRow(row.key)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              ) : null}
            </View>

            <AppInput
              label="Vehicle Number"
              placeholder="e.g. MH 12 AB 1234"
              autoCapitalize="characters"
              value={row.plateNumber}
              onChangeText={(text) => updateVehicleRow(row.key, 'plateNumber', text)}
            />

            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <AppInput
                  label="Make (Optional)"
                  placeholder="Hyundai"
                  value={row.make ?? ''}
                  onChangeText={(text) => updateVehicleRow(row.key, 'make', text)}
                />
              </View>
              <View style={styles.flex}>
                <AppInput
                  label="Model (Optional)"
                  placeholder="Creta"
                  value={row.model ?? ''}
                  onChangeText={(text) => updateVehicleRow(row.key, 'model', text)}
                />
              </View>
            </View>

            <View style={styles.typeWrap}>
              {VEHICLE_TYPE_OPTIONS.map((opt) => {
                const active = row.vehicleType === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() =>
                      updateVehicleRow(row.key, 'vehicleType', opt.value as VehicleType)
                    }
                    style={[styles.typeChip, active && styles.typeChipActive]}
                  >
                    <Text style={[styles.typeText, active && styles.typeTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}

        <AppButton title="+ Add Another Vehicle Number" variant="outline" onPress={addVehicleRow} />
      </AppCard>

      <AppButton
        title="Save Customer"
        loading={createMutation.isPending}
        onPress={() => void handleSubmit(onSubmit)()}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  card: { gap: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.textPrimary },
  helperSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vehicleBox: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  vehicleHeader: { ...typography.label, color: colors.primaryBright },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  typeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  typeChip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBright },
  typeText: { ...typography.caption, color: colors.textSecondary },
  typeTextActive: { color: colors.primaryBright, fontWeight: '600' },
});
