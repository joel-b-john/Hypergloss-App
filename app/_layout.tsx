import { Stack, useRootNavigationState, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuth } from '@/features/auth/application/use-auth';
import { AppProviders } from '@/providers/AppProviders';
import { colors } from '@/shared/theme/tokens';

const HEADER_OPTIONS = {
  headerStyle: { backgroundColor: colors.surface },
  headerTintColor: colors.textPrimary,
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.background },
};

function ProtectedNavigator() {
  const { initialized, isAuthenticated } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();

  const inAuthGroup = segments[0] === '(auth)';
  const isNavigatorReady = Boolean(rootNavigationState?.key);

  useEffect(() => {
    if (!initialized || !isNavigatorReady) {
      return;
    }

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [inAuthGroup, initialized, isAuthenticated, isNavigatorReady, router]);

  return (
    <View style={styles.root}>
      <Stack screenOptions={HEADER_OPTIONS}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="jobs/new" options={{ title: 'Create Wash Job' }} />
        <Stack.Screen name="jobs/[id]" options={{ title: 'Wash Job Details' }} />
        <Stack.Screen name="customers/index" options={{ title: 'Customers' }} />
        <Stack.Screen name="customers/new" options={{ title: 'New Customer' }} />
        <Stack.Screen name="customers/[id]" options={{ title: 'Customer & Vehicles' }} />
        <Stack.Screen name="services/index" options={{ title: 'Services Catalog' }} />
        <Stack.Screen name="staff/index" options={{ title: 'Staff Management' }} />
        <Stack.Screen name="staff/new" options={{ title: 'Add Staff Member' }} />
        <Stack.Screen name="payments/index" options={{ title: 'Payments Ledger' }} />
        <Stack.Screen name="expenses/index" options={{ title: 'Expenses' }} />
        <Stack.Screen name="reports/index" options={{ title: 'Financial Reports' }} />
      </Stack>

      {!initialized ? (
        <View style={styles.splashOverlay}>
          <ActivityIndicator size="large" color={colors.primaryBright} />
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProviders>
        <StatusBar style="light" />
        <ProtectedNavigator />
      </AppProviders>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  splashOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
