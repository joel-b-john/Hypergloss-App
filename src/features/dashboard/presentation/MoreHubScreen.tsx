import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/features/auth/application/use-auth';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';

export function MoreHubScreen() {
  const router = useRouter();
  const { profile, permissions, signOut } = useAuth();

  return (
    <AppScreen scroll edges={['top']} contentStyle={styles.container}>
      <Text style={styles.title}>Operations & Admin</Text>

      <AppCard elevated style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(profile?.full_name ?? 'HG').slice(0, 2).toUpperCase()}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.name}>{profile?.full_name ?? 'Staff Member'}</Text>
          <Text style={styles.email}>{profile?.email ?? ''}</Text>
        </View>
        <StatusBadge label={profile?.role ?? 'staff'} tone="info" />
      </AppCard>

      <View style={styles.menuGroup}>
        <MenuRow
          icon="people-outline"
          title="Customers & Vehicles"
          subtitle="Search customer profiles and license plates"
          onPress={() => router.push('/customers')}
        />
        <MenuRow
          icon="sparkles-outline"
          title="Service Catalog"
          subtitle="Packages, pricing, and durations"
          onPress={() => router.push('/services')}
        />
        <MenuRow
          icon="card-outline"
          title="Payments Ledger"
          subtitle="Recent transactions and receipts"
          onPress={() => router.push('/payments')}
        />
        {permissions.canViewExpenses ? (
          <MenuRow
            icon="receipt-outline"
            title="Expenses"
            subtitle="Supplies, utilities, and operating costs"
            onPress={() => router.push('/expenses')}
          />
        ) : null}
        {permissions.canViewFinancialReports ? (
          <MenuRow
            icon="bar-chart-outline"
            title="Financial Reports"
            subtitle="Cash flow, top services, and receivables"
            onPress={() => router.push('/reports')}
          />
        ) : null}
        {permissions.canManageStaff ? (
          <MenuRow
            icon="shield-checkmark-outline"
            title="Staff & Roles"
            subtitle="Provision accounts, roles, and active status"
            onPress={() => router.push('/staff')}
          />
        ) : null}
      </View>

      <AppButton
        title="Sign Out"
        variant="danger"
        icon={<Ionicons name="log-out-outline" size={18} color={colors.danger} />}
        onPress={() => void signOut()}
      />
    </AppScreen>
  );
}

function MenuRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress}>
      <AppCard style={styles.menuCard}>
        <View style={styles.menuIcon}>
          <Ionicons name={icon} size={20} color={colors.primaryBright} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.menuTitle}>{title}</Text>
          <Text style={styles.menuSub}>{subtitle}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </AppCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  title: { ...typography.h1, color: colors.textPrimary },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.h3, color: colors.primaryBright },
  flex: { flex: 1 },
  name: { ...typography.h3, color: colors.textPrimary },
  email: { ...typography.caption, color: colors.textSecondary },
  menuGroup: { gap: spacing.sm },
  menuCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { ...typography.h3, color: colors.textPrimary },
  menuSub: { ...typography.caption, color: colors.textSecondary },
});
