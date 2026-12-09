import { z } from 'zod';
import type { Database, PaymentMethod } from '@/core/supabase/database.types';
import { subtractMoney } from '@/shared/utils/money';
import { positiveMoneySchema, uuidSchema } from '@/shared/validation/common';

export type PaymentRow = Database['public']['Tables']['payments']['Row'];

export interface PaymentWithJob extends PaymentRow {
  wash_job: {
    id: string;
    job_number: string;
    total_amount: number;
    customer: { full_name: string } | null;
  } | null;
}

export const PAYMENT_METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi_transfer', label: 'Bank / Instant Transfer' },
  { value: 'wallet', label: 'Digital Wallet' },
];

export function calculateRemainingBalance(totalAmount: number, paidAmount: number): number {
  return Math.max(0, subtractMoney(totalAmount, paidAmount));
}

export const recordPaymentSchema = z.object({
  washJobId: uuidSchema,
  amount: positiveMoneySchema,
  method: z.enum(['cash', 'card', 'upi_transfer', 'wallet']),
  idempotencyKey: z.string().min(8),
  referenceNumber: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const voidPaymentSchema = z.object({
  paymentId: uuidSchema,
  reason: z.string().trim().min(3, 'Enter a reason (min 3 characters)').max(300),
});

export type VoidPaymentInput = z.infer<typeof voidPaymentSchema>;
