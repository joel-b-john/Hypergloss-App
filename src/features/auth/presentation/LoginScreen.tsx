import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { isSupabaseConfigured } from '@/core/config/env';
import { useAuth } from '@/features/auth/application/use-auth';
import { signInSchema, type SignInInput } from '@/features/auth/domain/auth.types';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppInput } from '@/shared/components/AppInput';
import { AppScreen } from '@/shared/components/AppScreen';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';

export function LoginScreen() {
  const { signIn, isLoading, authError } = useAuth();
  const configured = isSupabaseConfigured();

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: SignInInput): Promise<void> => {
    try {
      await signIn(values);
    } catch {
      // Error surfaced via authError state
    }
  };

  return (
    <AppScreen edges={['top', 'bottom']} showOfflineBanner>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <LinearGradient
          colors={[...colors.heroGradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroHeader}
        >
          <View style={styles.brandRow}>
            <View style={styles.logoBadge}>
              <Ionicons name="car-sport" size={22} color={colors.textOnHero} />
            </View>
            <Text style={styles.brandText}>Hypergloss</Text>
          </View>
          <Text style={styles.heroTitle}>Studio Operations</Text>
          <Text style={styles.heroSubtitle}>
            Sign in with your staff credentials to manage wash jobs, payments, and attendance.
          </Text>
        </LinearGradient>

        <View style={styles.formContainer}>
          <AppCard elevated style={styles.card}>
            {!configured ? (
              <View style={styles.warningBox}>
                <Ionicons name="warning-outline" size={18} color={colors.warning} />
                <Text style={styles.warningText}>
                  Supabase keys are not configured. Copy .env.example to .env and add your project
                  URL and anon key.
                </Text>
              </View>
            ) : null}

            {authError ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                <Text style={styles.errorText}>{authError}</Text>
              </View>
            ) : null}

            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="Work Email"
                  placeholder="staff@hypergloss.com"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                  error={errors.email?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="Password"
                  placeholder="Enter your password"
                  secureTextEntry
                  textContentType="password"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                  error={errors.password?.message}
                />
              )}
            />

            <AppButton
              title="Sign In"
              loading={isLoading}
              onPress={() => void handleSubmit(onSubmit)()}
              style={styles.submitButton}
            />
          </AppCard>

          <Text style={styles.footerNote}>
            Staff accounts are provisioned by the shop owner. Contact your manager if your account
            is inactive.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroHeader: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.xxxl + 16,
    borderBottomLeftRadius: radii.xl + 4,
    borderBottomRightRadius: radii.xl + 4,
    gap: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    ...typography.h2,
    color: colors.textOnHero,
  },
  heroTitle: {
    ...typography.h1,
    color: colors.textOnHero,
  },
  heroSubtitle: {
    ...typography.body,
    color: colors.textOnHeroMuted,
  },
  formContainer: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    marginTop: -spacing.xl,
    gap: spacing.lg,
  },
  card: {
    gap: spacing.lg,
  },
  warningBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    padding: spacing.md,
    borderRadius: radii.md,
    alignItems: 'flex-start',
  },
  warningText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
  },
  errorBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.dangerSoft,
    padding: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
    fontWeight: '600',
  },
  submitButton: {
    marginTop: spacing.xs,
  },
  footerNote: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
});
