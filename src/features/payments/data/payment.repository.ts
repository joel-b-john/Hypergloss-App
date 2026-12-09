import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type {
  PaymentRow,
  PaymentWithJob,
  RecordPaymentInput,
  VoidPaymentInput,
} from '@/features/payments/domain/payment.types';

export const paymentRepository = {
  async listRecent(page = 0, pageSize = 30): Promise<PaymentWithJob[]> {
    const supabase = getSupabaseClient();
    const from = page * pageSize;
    const to = from + pageSize - 1;

    const { data, error } = await supabase
      .from('payments')
      .select(
        `
          id, wash_job_id, idempotency_key, amount, method, reference_number, notes,
          received_by, paid_at, is_voided, void_reason, voided_by, voided_at, created_at,
          wash_job:wash_jobs!payments_wash_job_id_fkey(
            id, job_number, total_amount,
            customer:customers!wash_jobs_customer_id_fkey(full_name)
          )
        `,
      )
      .order('paid_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw normalizeError(error, 'Failed to load payments.');
    }
    return (data ?? []) as unknown as PaymentWithJob[];
  },

  async listByWashJob(washJobId: string): Promise<PaymentRow[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('payments')
      .select(
        'id, wash_job_id, idempotency_key, amount, method, reference_number, notes, received_by, paid_at, is_voided, void_reason, voided_by, voided_at, created_at',
      )
      .eq('wash_job_id', washJobId)
      .order('paid_at', { ascending: false });

    if (error) {
      throw normalizeError(error, 'Failed to load job payments.');
    }
    return data ?? [];
  },

  async record(input: RecordPaymentInput): Promise<PaymentRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('record_payment', {
      p_wash_job_id: input.washJobId,
      p_amount: Number(input.amount.toFixed(2)),
      p_method: input.method,
      p_idempotency_key: input.idempotencyKey,
      p_reference_number: input.referenceNumber?.trim() || null,
      p_notes: input.notes?.trim() || null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not record payment.');
    }
    return data;
  },

  async voidPayment(input: VoidPaymentInput): Promise<PaymentRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('void_payment', {
      p_payment_id: input.paymentId,
      p_reason: input.reason.trim(),
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not void payment.');
    }
    return data;
  },
};
