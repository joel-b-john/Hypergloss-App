import { z } from 'zod';
import type { Database, VehicleType } from '@/core/supabase/database.types';
import { optionalEmailSchema, phoneSchema, plateSchema } from '@/shared/validation/common';

export type Customer = Database['public']['Tables']['customers']['Row'];

export interface CustomerVehicleBadge {
  id: string;
  plate_number: string;
  make: string;
  model: string;
  is_archived: boolean;
}

export interface CustomerWithVehicles extends Customer {
  vehicles: CustomerVehicleBadge[];
}

export const customerVehicleDraftSchema = z.object({
  plateNumber: plateSchema,
  make: z.string().trim().max(60).optional(),
  model: z.string().trim().max(60).optional(),
  vehicleType: z
    .enum(['sedan', 'suv', 'truck', 'hatchback', 'van', 'motorcycle', 'other'])
    .default('sedan'),
});

export type CustomerVehicleDraft = {
  plateNumber: string;
  make?: string;
  model?: string;
  vehicleType: VehicleType;
};

export const customerFormSchema = z.object({
  fullName: z.string().trim().min(2, 'Customer name must be at least 2 characters').max(120),
  phone: phoneSchema,
  email: optionalEmailSchema,
  notes: z.string().trim().max(500).optional(),
});

export type CustomerFormInput = z.infer<typeof customerFormSchema>;

export function normalizeVehiclePlateKey(plate: string): string {
  return plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}
