import { useCallback, useMemo } from 'react';
import { isSupabaseConfigured } from '@/core/config/env';
import { AppError, normalizeError } from '@/core/errors/app-error';
import {
  selectCurrencyConfig,
  selectPermissions,
  useAuthStore,
} from '@/features/auth/application/auth.store';
import { authRepository } from '@/features/auth/data/auth.repository';
import type { SignInInput } from '@/features/auth/domain/auth.types';
import { queryClient } from '@/providers/query-client';

export function useAuth() {
  const initialized = useAuthStore((s) => s.initialized);
  const isLoading = useAuthStore((s) => s.isLoading);
  const profile = useAuthStore((s) => s.profile);
  const shopSettings = useAuthStore((s) => s.shopSettings);
  const authError = useAuthStore((s) => s.authError);
  const setLoading = useAuthStore((s) => s.setLoading);
  const setSessionData = useAuthStore((s) => s.setSessionData);
  const setAuthError = useAuthStore((s) => s.setAuthError);
  const clearSession = useAuthStore((s) => s.clearSession);

  const permissions = useMemo(() => selectPermissions(profile), [profile]);
  const currencyConfig = useMemo(() => selectCurrencyConfig(shopSettings), [shopSettings]);

  const signIn = useCallback(
    async (input: SignInInput): Promise<void> => {
      if (!isSupabaseConfigured()) {
        const err = new AppError({
          code: 'CONFIGURATION_ERROR',
          message: 'Supabase not configured',
          userMessage:
            'Backend connection is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file.',
        });
        setAuthError(err.userMessage);
        throw err;
      }

      setLoading(true);
      setAuthError(null);
      try {
        const result = await authRepository.signIn(input);
        setSessionData(result.profile, result.shopSettings);
      } catch (err) {
        const normalized = normalizeError(err, 'Unable to sign in.');
        setAuthError(normalized.userMessage);
        throw normalized;
      }
    },
    [setAuthError, setLoading, setSessionData],
  );

  const signOut = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      if (isSupabaseConfigured()) {
        await authRepository.signOut();
      }
    } finally {
      queryClient.clear();
      clearSession();
    }
  }, [clearSession, setLoading]);

  return {
    initialized,
    isLoading,
    isAuthenticated: Boolean(profile && profile.is_active),
    profile,
    shopSettings,
    permissions,
    currencyConfig,
    authError,
    signIn,
    signOut,
  };
}
