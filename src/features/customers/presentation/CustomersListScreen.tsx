import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCustomersQuery } from '@/features/customers/application/use-customers';
import type { CustomerWithVehicles } from '@/features/customers/domain/customer.types';
import { AppCard } from '@/shared/components/AppCard';
import { AppScreen } from '@/shared/components/AppScreen';
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton';
import { EmptyState, ErrorState } from '@/shared/components/StateViews';
import { useDebounce } from '@/shared/hooks/use-debounce';
import { colors, radii, spacing, typography } from '@/shared/theme/tokens';

export function CustomersListScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const { data, isLoading, isRefetching, error, refetch } = useCustomersQuery(debouncedSearch, 0);

  const renderItem = ({ item }: { item: CustomerWithVehicles }) => (
    <Pressable onPress={() => router.push(`/customers/${item.id}`)}>
      <AppCard style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{item.full_name.slice(0, 2).toUpperCase()}</Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.name}>{item.full_name}</Text>
          <Text style={styles.phone}>{item.phone}</Text>
          {item.vehicles.length > 0 ? (
            <View style={styles.plateRow}>
              {item.vehicles.map((v) => (
                <View key={v.id} style={styles.platePill}>
                  <Text style={styles.plateText}>{v.plate_number}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </AppCard>
    </Pressable>
  );

  return (
    <AppScreen edges={['bottom']}>
      <View style={styles.topRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search name, phone, or vehicle number..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
        </View>
        <Pressable onPress={() => router.push('/customers/new')} style={styles.addBtn}>
          <Ionicons name="person-add" size={18} color={colors.textOnHero} />
        </Pressable>
      </View>

      {isLoading ? (
        <LoadingSkeleton count={5} height={74} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load customers.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title="No customers yet"
              description="Add a customer along with one or multiple vehicle numbers."
              actionLabel="Add Customer"
              onAction={() => router.push('/customers/new')}
            />
          }
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: { flex: 1, color: colors.textPrimary, ...typography.body },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.label, color: colors.purple },
  info: { flex: 1, gap: 4 },
  name: { ...typography.h3, color: colors.textPrimary },
  phone: { ...typography.caption, color: colors.textSecondary },
  plateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 2 },
  platePill: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  plateText: { ...typography.label, color: colors.primaryBright },
});
