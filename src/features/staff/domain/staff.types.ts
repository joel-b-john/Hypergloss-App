import { z } from 'zod';
import type { Database, UserRole } from '@/core/supabase/database.types';
import { nonNegativeMoneySchema } from '@/shared/validation/common';

export type StaffMember = Database['public']['Tables']['staff_profiles']['Row'];
export type StaffCompensation = Database['public']['Tables']['staff_compensation']['Row'];

export const STAFF_ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'staff', label: 'Staff / Washer' },
  { value: 'manager', label: 'Manager' },
  { value: 'owner', label: 'Owner' },
];

export const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email address is required'),
  phone: z.string().trim().max(24).optional(),
  password: z.string().min(8, 'Temporary password must be at least 8 characters'),
  role: z.enum(['manager', 'staff']),
  hourlyRate: z.number().min(0).max(10000).optional(),
});

export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const linkExistingStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email address is required'),
  phone: z.string().trim().max(24).optional(),
  role: z.enum(['manager', 'staff']),
  hourlyRate: z.number().min(0).max(10000).optional(),
});

export type LinkExistingStaffInput = z.infer<typeof linkExistingStaffSchema>;

export const updateStaffAccountSchema = z.object({
  staffId: z.string().uuid(),
  role: z.enum(['owner', 'manager', 'staff']),
  isActive: z.boolean(),
  hourlyRate: nonNegativeMoneySchema.optional(),
});

export type UpdateStaffAccountInput = z.infer<typeof updateStaffAccountSchema>;
