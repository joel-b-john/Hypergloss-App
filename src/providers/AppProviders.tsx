import { QueryClientProvider } from '@tanstack/react-query';
import React, { useEffect } from 'react';
import { isSupabaseConfigured } from '@/core/config/env';
import { normalizeError } from '@/core/errors/app-error';
import { logger } from '@/core/logger/logger';
import { getSupabaseClient } from '@/core/supabase/client';
import { useAuthStore } from '@/features/auth/application/auth.store';
import { authRepository } from '@/features/auth/data/auth.repository';
import { queryClient } from '@/providers/query-client';
import { AppErrorBoundary } from '@/shared/components/ErrorBoundary';

function AuthBootstrap({ children }: { children: React.ReactNode }) {
  const setSessionData = useAuthStore((s) => s.setSessionData);
  const setAuthError = useAuthStore((s) => s.setAuthError);
  const clearSession = useAuthStore((s) => s.clearSession);

  useEffect(() => {
    let active = true;

    async function hydrateSession(): Promise<void> {
      if (!isSupabaseConfigured()) {
        clearSession();
        return;
      }

      try {
        const userId = await authRepository.getCurrentSessionUserId();
        if (!userId) {
          if (active) clearSession();
          return;
        }

        const [profile, shopSettings] = await Promise.all([
          authRepository.fetchStaffProfile(userId),
          authRepository.fetchShopSettings(),
        ]);

        if (!profile.is_active) {
          await authRepository.signOut();
          if (active) {
            clearSession();
            setAuthError('Your account has been deactivated. Contact the shop owner.');
          }
          return;
        }

        if (active) {
          setSessionData(profile, shopSettings);
        }
      } catch (err) {
        const normalized = normalizeError(err);
        logger.warn('auth_bootstrap_failed', { code: normalized.code });
        if (active) {
          clearSession();
        }
      }
    }

    void hydrateSession();

    if (!isSupabaseConfigured()) {
      return () => {
        active = false;
      };
    }

    const supabase = getSupabaseClient();
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        queryClient.clear();
        clearSession();
      } else if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        void hydrateSession();
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [clearSession, setAuthError, setSessionData]);

  return <>{children}</>;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthBootstrap>{children}</AuthBootstrap>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}
