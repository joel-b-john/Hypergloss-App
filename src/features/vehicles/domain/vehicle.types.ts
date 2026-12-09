import { z } from 'zod';
import type { Database, VehicleType } from '@/core/supabase/database.types';
import { plateSchema, uuidSchema } from '@/shared/validation/common';

export type Vehicle = Database['public']['Tables']['vehicles']['Row'];

export const VEHICLE_TYPE_OPTIONS: { value: VehicleType; label: string }[] = [
  { value: 'sedan', label: 'Sedan' },
  { value: 'suv', label: 'SUV' },
  { value: 'truck', label: 'Truck' },
  { value: 'hatchback', label: 'Hatchback' },
  { value: 'van', label: 'Van' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'other', label: 'Other' },
];

export const vehicleFormSchema = z.object({
  customerId: uuidSchema,
  plateNumber: plateSchema,
  make: z.string().trim().max(60).optional(),
  model: z.string().trim().max(60).optional(),
  color: z.string().trim().max(40).optional(),
  vehicleType: z.enum(['sedan', 'suv', 'truck', 'hatchback', 'van', 'motorcycle', 'other']),
  modelYear: z
    .union([z.coerce.number().int().min(1950).max(2100), z.literal(''), z.undefined()])
    .optional(),
  notes: z.string().trim().max(400).optional(),
});

export type VehicleFormInput = z.infer<typeof vehicleFormSchema>;
