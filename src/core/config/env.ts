import { z } from 'zod';

const envSchema = z.object({
  appEnv: z.enum(['development', 'staging', 'production']).default('development'),
  supabaseUrl: z.string().url().or(z.literal('')).default(''),
  supabaseAnonKey: z.string().default(''),
  defaultCurrency: z.string().length(3).default('INR'),
  defaultLocale: z.string().min(2).default('en-IN'),
  defaultTimezone: z.string().min(1).default('Asia/Kolkata'),
  errorReportingUrl: z.string().url().or(z.literal('')).default(''),
});

export type AppConfig = z.infer<typeof envSchema>;

function readRawEnv(): Record<string, string | undefined> {
  return {
    appEnv: process.env.EXPO_PUBLIC_APP_ENV || 'development',
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
    defaultCurrency: process.env.EXPO_PUBLIC_DEFAULT_CURRENCY || 'INR',
    defaultLocale: process.env.EXPO_PUBLIC_DEFAULT_LOCALE || 'en-IN',
    defaultTimezone: process.env.EXPO_PUBLIC_DEFAULT_TIMEZONE || 'Asia/Kolkata',
    errorReportingUrl: process.env.EXPO_PUBLIC_ERROR_REPORTING_URL || '',
  };
}

const parsed = envSchema.safeParse(readRawEnv());

export const appConfig: AppConfig = parsed.success
  ? parsed.data
  : {
      appEnv: 'development',
      supabaseUrl: '',
      supabaseAnonKey: '',
      defaultCurrency: 'INR',
      defaultLocale: 'en-IN',
      defaultTimezone: 'Asia/Kolkata',
      errorReportingUrl: '',
    };

export function isSupabaseConfigured(): boolean {
  return (
    appConfig.supabaseUrl.startsWith('https://') &&
    !appConfig.supabaseUrl.includes('your-project-ref') &&
    appConfig.supabaseAnonKey.length > 20 &&
    !appConfig.supabaseAnonKey.includes('your-supabase-anon-key')
  );
}
