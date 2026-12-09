import { z } from 'zod';
import type {
  Database,
  PaymentStatus,
  WashJobPriority,
  WashJobStatus,
} from '@/core/supabase/database.types';
import type { BadgeTone } from '@/shared/components/StatusBadge';
import { calculateTaxCents, fromCents, toCents } from '@/shared/utils/money';
import { nonNegativeMoneySchema, uuidSchema } from '@/shared/validation/common';

export type WashJobRow = Database['public']['Tables']['wash_jobs']['Row'];
export type WashJobItemRow = Database['public']['Tables']['wash_job_items']['Row'];
export type WashJobHistoryRow = Database['public']['Tables']['wash_job_status_history']['Row'];

export interface WashJobSummary extends WashJobRow {
  customer: { id: string; full_name: string; phone: string } | null;
  vehicle: {
    id: string;
    plate_number: string;
    make: string;
    model: string;
    color: string | null;
  } | null;
  assigned_staff: { id: string; full_name: string } | null;
}

export interface WashJobDetail extends WashJobSummary {
  items: WashJobItemRow[];
  history: WashJobHistoryRow[];
}

export const WASH_JOB_STATUS_META: Record<
  WashJobStatus,
  { label: string; tone: BadgeTone; color: string }
> = {
  queued: { label: 'Queued', tone: 'warning', color: '#F59E0B' },
  in_progress: { label: 'In Progress', tone: 'info', color: '#0EA5E9' },
  quality_check: { label: 'Quality Check', tone: 'purple', color: '#8B5CF6' },
  ready: { label: 'Ready', tone: 'success', color: '#10B981' },
  delivered: { label: 'Delivered', tone: 'neutral', color: '#64748B' },
  cancelled: { label: 'Cancelled', tone: 'danger', color: '#EF4444' },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; tone: BadgeTone }> = {
  unpaid: { label: 'Unpaid', tone: 'danger' },
  partial: { label: 'Partial', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
};

export const ALLOWED_STATUS_TRANSITIONS: Record<WashJobStatus, readonly WashJobStatus[]> = {
  queued: ['in_progress', 'cancelled'],
  in_progress: ['quality_check', 'ready', 'cancelled'],
  quality_check: ['ready', 'in_progress', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export function canTransitionWashJobStatus(
  from: WashJobStatus,
  to: WashJobStatus,
  canCancelInProgress: boolean,
): boolean {
  const allowed = ALLOWED_STATUS_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    return false;
  }
  if (to === 'cancelled' && from !== 'queued' && !canCancelInProgress) {
    return false;
  }
  return true;
}

export function getAvailableNextStatuses(
  current: WashJobStatus,
  canCancelInProgress: boolean,
): WashJobStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[current].filter((next) =>
    canTransitionWashJobStatus(current, next, canCancelInProgress),
  );
}

export interface ServiceSelectionItem {
  serviceId: string;
  unitPrice: number;
  quantity: number;
}

export interface JobPricingBreakdown {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

export function calculateJobPricing(
  items: ServiceSelectionItem[],
  discountAmount: number,
  taxRatePct = 0,
): JobPricingBreakdown {
  const subtotalCents = items.reduce(
    (acc, item) => acc + toCents(item.unitPrice) * Math.max(1, Math.trunc(item.quantity)),
    0,
  );
  const rawDiscountCents = Math.max(0, toCents(discountAmount));
  const clampedDiscountCents = Math.min(rawDiscountCents, subtotalCents);
  const taxableCents = subtotalCents - clampedDiscountCents;
  const taxCents = calculateTaxCents(taxableCents, taxRatePct);
  const totalCents = taxableCents + taxCents;

  return {
    subtotal: fromCents(subtotalCents),
    discount: fromCents(clampedDiscountCents),
    tax: fromCents(taxCents),
    total: fromCents(totalCents),
  };
}

export function validateDiscountAgainstRole(
  subtotal: number,
  discount: number,
  canApplyLargeDiscount: boolean,
): string | null {
  if (discount < 0) {
    return 'Discount cannot be negative.';
  }
  if (discount > subtotal) {
    return 'Discount cannot exceed the job subtotal.';
  }
  if (
    subtotal > 0 &&
    discount > fromCents(Math.round(toCents(subtotal) * 0.25)) &&
    !canApplyLargeDiscount
  ) {
    return 'Discounts over 25% require manager or owner approval.';
  }
  return null;
}

export const createWashJobSchema = z.object({
  customerId: uuidSchema,
  vehicleId: uuidSchema,
  assignedStaffId: uuidSchema.optional().or(z.literal('')),
  priority: z.enum(['normal', 'vip', 'express'] satisfies [WashJobPriority, ...WashJobPriority[]]),
  discountAmount: nonNegativeMoneySchema.default(0),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        serviceId: uuidSchema,
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .min(1, 'Select at least one wash service'),
});

export type CreateWashJobInput = z.infer<typeof createWashJobSchema>;
