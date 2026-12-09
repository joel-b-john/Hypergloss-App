import { z } from 'zod';
import type { Database, ServiceCategory } from '@/core/supabase/database.types';
import { nonNegativeMoneySchema } from '@/shared/validation/common';

export type ServiceItem = Database['public']['Tables']['services']['Row'];

export const SERVICE_CATEGORY_OPTIONS: { value: ServiceCategory; label: string }[] = [
  { value: 'exterior', label: 'Exterior' },
  { value: 'interior', label: 'Interior' },
  { value: 'full_detail', label: 'Full Detail' },
  { value: 'coating', label: 'Coating' },
  { value: 'addon', label: 'Add-on' },
];

export const serviceFormSchema = z.object({
  name: z.string().trim().min(2, 'Service name must be at least 2 characters').max(100),
  description: z.string().trim().max(400).optional(),
  category: z.enum(['exterior', 'interior', 'full_detail', 'coating', 'addon']),
  basePrice: nonNegativeMoneySchema,
  estimatedMinutes: z.coerce
    .number()
    .int()
    .min(5, 'Minimum 5 minutes')
    .max(1440, 'Maximum 24 hours'),
  isActive: z.boolean().default(true),
});

export type ServiceFormInput = z.infer<typeof serviceFormSchema>;
