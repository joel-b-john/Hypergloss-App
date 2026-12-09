import { AppError, normalizeError } from '@/core/errors/app-error';
import { logger } from '@/core/logger/logger';
import { getSupabaseClient } from '@/core/supabase/client';
import type { ShopSettings, SignInInput, StaffProfile } from '@/features/auth/domain/auth.types';

export const authRepository = {
  async signIn(
    input: SignInInput,
  ): Promise<{ profile: StaffProfile; shopSettings: ShopSettings | null }> {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: input.email.trim().toLowerCase(),
      password: input.password,
    });

    if (error || !data.user) {
      throw normalizeError(error, 'Sign-in failed. Verify your email and password.');
    }

    const profile = await this.fetchStaffProfile(data.user.id);
    if (!profile.is_active) {
      await supabase.auth.signOut();
      throw new AppError({
        code: 'AUTHORIZATION_ERROR',
        message: 'Account deactivated',
        userMessage: 'Your staff account has been deactivated. Contact the shop owner.',
        retryable: false,
      });
    }

    const shopSettings = await this.fetchShopSettings();
    logger.info('auth_sign_in_success', { userId: data.user.id, role: profile.role });
    return { profile, shopSettings };
  },

  async signOut(): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw normalizeError(error, 'Could not sign out cleanly.');
    }
  },

  async getCurrentSessionUserId(): Promise<string | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      throw normalizeError(error);
    }
    return data.session?.user?.id ?? null;
  },

  async fetchStaffProfile(userId: string): Promise<StaffProfile> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('staff_profiles')
      .select('id, full_name, email, phone, role, is_active, avatar_url, created_at, updated_at')
      .eq('id', userId)
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Staff profile not found for this account.');
    }
    return data;
  },

  async fetchShopSettings(): Promise<ShopSettings | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('shop_settings')
      .select(
        'id, shop_name, currency_code, locale, timezone, tax_rate_pct, created_at, updated_at',
      )
      .eq('id', true)
      .maybeSingle();

    if (error) {
      logger.warn('shop_settings_fetch_failed', { message: error.message });
      return null;
    }
    return data;
  },
};
