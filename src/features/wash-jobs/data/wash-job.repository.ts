import * as ImageManipulator from 'expo-image-manipulator';
import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type { WashJobStatus } from '@/core/supabase/database.types';
import type {
  CreateWashJobInput,
  WashJobDetail,
  WashJobRow,
  WashJobSummary,
} from '@/features/wash-jobs/domain/wash-job.rules';

export interface WashJobListResult {
  items: WashJobSummary[];
  totalCount: number;
}

const JOB_SUMMARY_SELECT = `
  id, job_number, customer_id, vehicle_id, assigned_staff_id,
  status, priority, subtotal_amount, discount_amount, tax_amount,
  total_amount, paid_amount, balance_due, payment_status,
  notes, photo_path, scheduled_for, started_at, completed_at,
  delivered_at, cancelled_at, cancel_reason, is_archived,
  created_by, created_at, updated_at,
  customer:customers!wash_jobs_customer_id_fkey(id, full_name, phone),
  vehicle:vehicles!wash_jobs_vehicle_id_fkey(id, plate_number, make, model, color),
  assigned_staff:staff_profiles!wash_jobs_assigned_staff_id_fkey(id, full_name)
`;

export const washJobRepository = {
  async list(params: {
    status?: WashJobStatus | 'all' | 'active';
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<WashJobListResult> {
    const supabase = getSupabaseClient();
    const page = params.page ?? 0;
    const pageSize = params.pageSize ?? 25;
    const from = page * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('wash_jobs')
      .select(JOB_SUMMARY_SELECT, { count: 'exact' })
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (params.status === 'active') {
      query = query.in('status', ['queued', 'in_progress', 'quality_check', 'ready']);
    } else if (params.status && params.status !== 'all') {
      query = query.eq('status', params.status);
    }

    const term = params.search?.trim();
    if (term) {
      const safe = term.replace(/[%_]/g, '');
      const [custRes, vehRes] = await Promise.all([
        supabase
          .from('customers')
          .select('id')
          .eq('is_archived', false)
          .or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`)
          .limit(30),
        supabase
          .from('vehicles')
          .select('id')
          .eq('is_archived', false)
          .ilike('plate_number', `%${safe}%`)
          .limit(30),
      ]);

      const customerIds = (custRes.data ?? []).map((c) => c.id);
      const vehicleIds = (vehRes.data ?? []).map((v) => v.id);
      const clauses = [`job_number.ilike.%${safe}%`];
      if (customerIds.length > 0) {
        clauses.push(`customer_id.in.(${customerIds.join(',')})`);
      }
      if (vehicleIds.length > 0) {
        clauses.push(`vehicle_id.in.(${vehicleIds.join(',')})`);
      }
      query = query.or(clauses.join(','));
    }

    const { data, error, count } = await query;
    if (error) {
      throw normalizeError(error, 'Failed to load wash jobs.');
    }

    return {
      items: (data ?? []) as unknown as WashJobSummary[],
      totalCount: count ?? 0,
    };
  },

  async getById(id: string): Promise<WashJobDetail> {
    const supabase = getSupabaseClient();

    const [jobRes, itemsRes, historyRes] = await Promise.all([
      supabase.from('wash_jobs').select(JOB_SUMMARY_SELECT).eq('id', id).single(),
      supabase
        .from('wash_job_items')
        .select(
          'id, wash_job_id, service_id, service_name_snapshot, unit_price_snapshot, quantity, line_total, created_at',
        )
        .eq('wash_job_id', id)
        .order('created_at', { ascending: true }),
      supabase
        .from('wash_job_status_history')
        .select('id, wash_job_id, from_status, to_status, changed_by, note, changed_at')
        .eq('wash_job_id', id)
        .order('changed_at', { ascending: false }),
    ]);

    if (jobRes.error || !jobRes.data) {
      throw normalizeError(jobRes.error, 'Wash job not found.');
    }
    if (itemsRes.error) {
      throw normalizeError(itemsRes.error, 'Failed to load wash job items.');
    }
    if (historyRes.error) {
      throw normalizeError(historyRes.error, 'Failed to load job status history.');
    }

    const summary = jobRes.data as unknown as WashJobSummary;
    return {
      ...summary,
      items: itemsRes.data ?? [],
      history: historyRes.data ?? [],
    };
  },

  async create(input: CreateWashJobInput): Promise<string> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('create_wash_job', {
      p_customer_id: input.customerId,
      p_vehicle_id: input.vehicleId,
      p_service_items: input.items.map((item) => ({
        service_id: item.serviceId,
        quantity: item.quantity,
      })),
      p_assigned_staff_id: input.assignedStaffId || null,
      p_priority: input.priority,
      p_discount_amount: Number(input.discountAmount.toFixed(2)),
      p_notes: input.notes?.trim() || null,
      p_scheduled_for: null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not create wash job.');
    }
    return data;
  },

  async transitionStatus(params: {
    washJobId: string;
    nextStatus: WashJobStatus;
    note?: string;
    assignedStaffId?: string | null;
  }): Promise<WashJobRow> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('transition_wash_job_status', {
      p_wash_job_id: params.washJobId,
      p_next_status: params.nextStatus,
      p_note: params.note?.trim() || null,
      p_assigned_staff_id: params.assignedStaffId ?? null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not update wash job status.');
    }
    return data;
  },

  async uploadCompressedPhoto(jobId: string, localUri: string): Promise<string> {
    const compressed = await ImageManipulator.manipulateAsync(
      localUri,
      [{ resize: { width: 1280 } }],
      { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG },
    );

    const response = await fetch(compressed.uri);
    const arrayBuffer = await response.arrayBuffer();
    const filePath = `${jobId}/${Date.now()}.jpg`;

    const supabase = getSupabaseClient();
    const { error } = await supabase.storage
      .from('job-photos')
      .upload(filePath, arrayBuffer, { contentType: 'image/jpeg', upsert: false });

    if (error) {
      throw normalizeError(error, 'Failed to upload vehicle photo.');
    }

    return filePath;
  },
};
