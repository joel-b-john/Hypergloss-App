import { z } from 'zod';
import type { Database, UserRole } from '@/core/supabase/database.types';

export type StaffProfile = Database['public']['Tables']['staff_profiles']['Row'];
export type ShopSettings = Database['public']['Tables']['shop_settings']['Row'];

export interface AuthSessionState {
  userId: string;
  email: string;
  profile: StaffProfile;
  role: UserRole;
}

export const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid staff email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export type SignInInput = z.infer<typeof signInSchema>;
