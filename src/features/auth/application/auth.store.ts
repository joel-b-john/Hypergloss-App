import { create } from 'zustand';
import { appConfig } from '@/core/config/env';
import { getPermissionsForRole, type PermissionMatrix } from '@/core/security/rbac';
import type { ShopSettings, StaffProfile } from '@/features/auth/domain/auth.types';

interface AuthState {
  initialized: boolean;
  isLoading: boolean;
  profile: StaffProfile | null;
  shopSettings: ShopSettings | null;
  authError: string | null;
  setInitialized: (initialized: boolean) => void;
  setLoading: (isLoading: boolean) => void;
  setSessionData: (profile: StaffProfile | null, shopSettings?: ShopSettings | null) => void;
  setAuthError: (message: string | null) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  initialized: false,
  isLoading: true,
  profile: null,
  shopSettings: null,
  authError: null,
  setInitialized: (initialized) => set({ initialized }),
  setLoading: (isLoading) => set({ isLoading }),
  setSessionData: (profile, shopSettings) =>
    set((state) => ({
      profile,
      shopSettings: shopSettings !== undefined ? shopSettings : state.shopSettings,
      authError: null,
      initialized: true,
      isLoading: false,
    })),
  setAuthError: (authError) => set({ authError, isLoading: false }),
  clearSession: () =>
    set({
      profile: null,
      authError: null,
      initialized: true,
      isLoading: false,
    }),
}));

export function selectPermissions(profile: StaffProfile | null): PermissionMatrix {
  return getPermissionsForRole(profile?.role, profile?.is_active ?? false);
}

export function selectCurrencyConfig(shopSettings: ShopSettings | null): {
  currencyCode: string;
  locale: string;
  shopName: string;
  taxRatePct: number;
} {
  return {
    currencyCode: shopSettings?.currency_code ?? appConfig.defaultCurrency,
    locale: shopSettings?.locale ?? appConfig.defaultLocale,
    shopName: shopSettings?.shop_name ?? 'Hypergloss Car Wash',
    taxRatePct: Number(shopSettings?.tax_rate_pct ?? 0),
  };
}
