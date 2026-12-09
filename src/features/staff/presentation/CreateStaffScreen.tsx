import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppError } from '@/core/errors/app-error';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useCreateStaffMutation,
  useLinkExistingStaffMutation,
} from '@/features/staff/application/use-staff';
import {
  createStaffSchema,
  linkExistingStaffSchema,
  type CreateStaffInput,
} from '@/features/staff/domain/staff.types';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { ErrorState } from '@/shared/components/StateViews';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';

type ProvisionMode = 'create_new' | 'link_existing';

function notifyError(title: string, message: string) {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.alert === 'function'
  ) {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export function CreateStaffScreen() {
  const router = useRouter();
  const { permissions } = useAuth();
  const createMutation = useCreateStaffMutation();
  const linkMutation = useLinkExistingStaffMutation();
  const [mode, setMode] = useState<ProvisionMode>('create_new');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<CreateStaffInput>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      role: 'staff',
    },
  });

  if (!permissions.canManageStaff) {
    return (
      <AppScreen edges={['bottom']}>
        <ErrorState
          title="Owner Access Required"
          message="Only the shop owner can provision new staff accounts."
        />
      </AppScreen>
    );
  }

  const switchMode = (nextMode: ProvisionMode) => {
    setSubmitError(null);
    setMode(nextMode);
  };

  const onSubmitCreateNew = async (values: CreateStaffInput) => {
    setSubmitError(null);
    try {
      await createMutation.mutateAsync(values);
      router.back();
    } catch (err) {
      const msg =
        err instanceof AppError
          ? err.userMessage
          : err instanceof Error
            ? err.message
            : 'Please try again.';
      setSubmitError(msg);
      notifyError('Could Not Create Staff Account', msg);
    }
  };

  const onSubmitLinkExisting = async () => {
    setSubmitError(null);
    const raw = getValues();
    const parsed = linkExistingStaffSchema.safeParse({
      fullName: raw.fullName,
      email: raw.email,
      phone: raw.phone,
      role: raw.role,
      hourlyRate: raw.hourlyRate,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid input.';
      setSubmitError(msg);
      notifyError('Check Details', msg);
      return;
    }

    try {
      await linkMutation.mutateAsync(parsed.data);
      router.back();
    } catch (err) {
      const msg =
        err instanceof AppError
          ? err.userMessage
          : err instanceof Error
            ? err.message
            : 'Please try again.';
      setSubmitError(msg);
      notifyError('Could Not Link Account', msg);
    }
  };

  return (
    <AppScreen scroll edges={['bottom']} contentStyle={styles.container}>
      <View style={styles.modeRow}>
        <Pressable
          onPress={() => switchMode('create_new')}
          style={[styles.modeTab, mode === 'create_new' && styles.modeTabActive]}
        >
          <Text style={[styles.modeText, mode === 'create_new' && styles.modeTextActive]}>
            Create New Login
          </Text>
        </Pressable>
        <Pressable
          onPress={() => switchMode('link_existing')}
          style={[styles.modeTab, mode === 'link_existing' && styles.modeTabActive]}
        >
          <Text style={[styles.modeText, mode === 'link_existing' && styles.modeTextActive]}>
            Link Existing User
          </Text>
        </Pressable>
      </View>

      <AppCard style={styles.card}>
        <Text style={styles.modeHelp}>
          {mode === 'create_new'
            ? 'Creates a new Supabase login & profile via the staff-admin Edge Function.'
            : 'Links an account you already created in Supabase Dashboard -> Authentication -> Users (works without Edge Functions).'}
        </Text>

        {submitError ? (
          <View style={styles.errorBox}>
            <View style={styles.errorHeader}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
              <Text style={styles.errorText}>{submitError}</Text>
            </View>
            {mode === 'create_new' ? (
              <Pressable onPress={() => switchMode('link_existing')} style={styles.fallbackLink}>
                <Text style={styles.fallbackLinkText}>Switch to Link Existing User -&gt;</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <Controller
          control={control}
          name="fullName"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Full Name"
              placeholder="Alex Mercer"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.fullName?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Work Email"
              placeholder="alex@hypergloss.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.email?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="phone"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Phone (Optional)"
              keyboardType="phone-pad"
              value={value ?? ''}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.phone?.message}
            />
          )}
        />

        {mode === 'create_new' ? (
          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <AppInput
                label="Temporary Password"
                placeholder="Min 8 characters"
                secureTextEntry
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                error={errors.password?.message}
              />
            )}
          />
        ) : null}

        <Controller
          control={control}
          name="hourlyRate"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Hourly Rate in Rs. (Optional)"
              placeholder="e.g. 150"
              keyboardType="decimal-pad"
              value={value !== undefined ? String(value) : ''}
              onBlur={onBlur}
              onChangeText={(text) => {
                if (!text.trim()) {
                  onChange(undefined);
                  return;
                }
                const parsed = Number.parseFloat(text);
                onChange(Number.isFinite(parsed) ? parsed : undefined);
              }}
              error={errors.hourlyRate?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="role"
          render={({ field: { value, onChange } }) => (
            <View style={styles.roleBlock}>
              <Text style={styles.label}>Account Role</Text>
              <View style={styles.roleRow}>
                {(['staff', 'manager'] as const).map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => onChange(r)}
                    style={[styles.roleChip, value === r && styles.roleChipActive]}
                  >
                    <Text style={[styles.roleText, value === r && styles.roleTextActive]}>
                      {r === 'staff' ? 'STAFF / WASHER' : 'MANAGER'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        />

        {mode === 'create_new' ? (
          <AppButton
            title="Add Manager / Staff"
            loading={createMutation.isPending}
            onPress={() => void handleSubmit(onSubmitCreateNew)()}
          />
        ) : (
          <AppButton
            title="Link Existing Auth User"
            loading={linkMutation.isPending}
            onPress={() => void onSubmitLinkExisting()}
          />
        )}
      </AppCard>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  modeRow: { flexDirection: 'row', gap: spacing.sm },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeTabActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBright },
  modeText: { ...typography.label, color: colors.textSecondary },
  modeTextActive: { color: colors.primaryBright },
  modeHelp: { ...typography.caption, color: colors.textSecondary },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  errorHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  errorText: { ...typography.caption, color: colors.danger, flex: 1, fontWeight: '600' },
  fallbackLink: { alignSelf: 'flex-start' },
  fallbackLinkText: { ...typography.label, color: colors.primaryBright },
  card: { gap: spacing.lg },
  roleBlock: { gap: spacing.xs },
  label: { ...typography.label, color: colors.textSecondary },
  roleRow: { flexDirection: 'row', gap: spacing.sm },
  roleChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBright },
  roleText: { ...typography.label, color: colors.textSecondary },
  roleTextActive: { color: colors.primaryBright },
});
