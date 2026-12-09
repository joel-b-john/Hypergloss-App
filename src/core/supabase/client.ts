import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { appConfig, isSupabaseConfigured } from '@/core/config/env';
import { AppError } from '@/core/errors/app-error';
import { secureSessionStorage } from '@/core/security/secure-storage';
import type { Database } from '@/core/supabase/database.types';

let clientInstance: SupabaseClient<Database> | null = null;

/**
 * Returns the singleton typed Supabase client configured with chunked SecureStore
 * persistence and automatic token refresh.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (clientInstance) {
    return clientInstance;
  }

  if (!isSupabaseConfigured()) {
    throw new AppError({
      code: 'CONFIGURATION_ERROR',
      message: 'Supabase URL or anon key is missing in environment configuration.',
      userMessage:
        'App backend is not configured yet. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
      retryable: false,
    });
  }

  clientInstance = createClient<Database>(appConfig.supabaseUrl, appConfig.supabaseAnonKey, {
    auth: {
      storage: secureSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'x-client-info': 'hypergloss-mobile/1.0.0',
      },
    },
  });

  return clientInstance;
}

export function resetSupabaseClientForTests(): void {
  clientInstance = null;
}
