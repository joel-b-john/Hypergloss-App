import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/features/auth/application/use-auth';
import {
  useStaffListQuery,
  useUpdateStaffAccountMutation,
} from '@/features/staff/application/use-staff';
import type { StaffMember } from '@/features/staff/domain/staff.types';
import { AppButton } from '@/shared/components/AppButton';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { EmptyState, ErrorState } from '@/shared/components/StateViews';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { colors, spacing, typography } from '@/shared/theme/tokens';

export function StaffManagementScreen() {
  const router = useRouter();
  const { profile: me, permissions } = useAuth();
  const { data: staff = [], isLoading, isRefetching, error, refetch } = useStaffListQuery(true);
  const updateMutation = useUpdateStaffAccountMutation();

  if (!permissions.canManageStaff) {
    return (
      <AppScreen edges={['bottom']}>
        <ErrorState
          title="Owner Access Required"
          message="Only the shop owner can manage staff accounts and permissions."
        />
      </AppScreen>
    );
  }

  const toggleActive = (member: StaffMember) => {
    if (member.id === me?.id) {
      Alert.alert('Action Blocked', 'You cannot deactivate your own owner account.');
      return;
    }

    Alert.alert(
      member.is_active ? 'Deactivate Staff Account' : 'Reactivate Staff Account',
      `Are you sure you want to ${member.is_active ? 'deactivate' : 'activate'} ${member.full_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: member.is_active ? 'destructive' : 'default',
          onPress: () => {
            void updateMutation.mutateAsync({
              staffId: member.id,
              role: member.role,
              isActive: !member.is_active,
            });
          },
        },
      ],
    );
  };

  const cycleRole = (member: StaffMember) => {
    if (member.id === me?.id) {
      Alert.alert('Action Blocked', 'Owners cannot demote their own account.');
      return;
    }
    const nextRole = member.role === 'staff' ? 'manager' : 'staff';
    void updateMutation.mutateAsync({
      staffId: member.id,
      role: nextRole,
      isActive: member.is_active,
    });
  };

  const renderMember = ({ item }: { item: StaffMember }) => (
    <AppCard style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <Text style={styles.name}>{item.full_name}</Text>
          <Text style={styles.email}>{item.email}</Text>
        </View>
        <StatusBadge
          label={item.is_active ? item.role : 'Deactivated'}
          tone={!item.is_active ? 'danger' : item.role === 'owner' ? 'purple' : 'info'}
        />
      </View>

      {item.id !== me?.id ? (
        <View style={styles.actionsRow}>
          <Pressable onPress={() => cycleRole(item)} style={styles.actionLink}>
            <Text style={styles.linkText}>
              Set as {item.role === 'staff' ? 'Manager' : 'Staff'}
            </Text>
          </Pressable>
          <Pressable onPress={() => toggleActive(item)} style={styles.actionLink}>
            <Text
              style={[styles.linkText, { color: item.is_active ? colors.danger : colors.success }]}
            >
              {item.is_active ? 'Deactivate' : 'Reactivate'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </AppCard>
  );

  return (
    <AppScreen edges={['bottom']}>
      <View style={styles.topAction}>
        <AppButton
          title="+ Add Manager or Staff"
          icon={<Ionicons name="person-add" size={18} color={colors.textOnHero} />}
          onPress={() => router.push('/staff/new')}
        />
      </View>

      {isLoading ? (
        <LoadingSkeleton count={4} height={90} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load staff.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <FlatList
          data={staff}
          keyExtractor={(item) => item.id}
          renderItem={renderMember}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title="No staff accounts"
              description="Provision staff accounts to track assignments and attendance."
            />
          }
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  topAction: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  list: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  card: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex: { flex: 1, paddingRight: spacing.sm },
  name: { ...typography.h3, color: colors.textPrimary },
  email: { ...typography.caption, color: colors.textSecondary },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  actionLink: { paddingVertical: spacing.xs },
  linkText: { ...typography.label, color: colors.primaryBright },
});
