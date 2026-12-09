import { AppError, normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type {
  CreateStaffInput,
  LinkExistingStaffInput,
  StaffCompensation,
  StaffMember,
  UpdateStaffAccountInput,
} from '@/features/staff/domain/staff.types';

interface EdgeErrorContextLike {
  status?: number;
  clone?: () => { text: () => Promise<string> };
  text?: () => Promise<string>;
}

async function extractEdgeFunctionErrorMessage(error: unknown): Promise<{
  status?: number;
  bodyMessage?: string;
}> {
  if (typeof error !== 'object' || error === null || !('context' in error)) {
    return {};
  }
  const ctx = (error as { context?: EdgeErrorContextLike }).context;
  if (!ctx) {
    return {};
  }

  let rawText = '';
  try {
    if (typeof ctx.clone === 'function') {
      rawText = await ctx.clone().text();
    } else if (typeof ctx.text === 'function') {
      rawText = await ctx.text();
    }
  } catch {
    rawText = '';
  }

  let bodyMessage = '';
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText) as { error?: string; message?: string; msg?: string };
      bodyMessage = parsed.error ?? parsed.message ?? parsed.msg ?? '';
    } catch {
      bodyMessage = rawText.slice(0, 200);
    }
  }

  return { status: ctx.status, bodyMessage: bodyMessage || undefined };
}

export const staffRepository = {
  async list(includeInactive = true): Promise<StaffMember[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('staff_profiles')
      .select('id, full_name, email, phone, role, is_active, avatar_url, created_at, updated_at')
      .order('is_active', { ascending: false })
      .order('full_name', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      throw normalizeError(error, 'Failed to load staff roster.');
    }
    return data ?? [];
  },

  async getCompensation(staffId: string): Promise<StaffCompensation | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('staff_compensation')
      .select('staff_id, hourly_rate, commission_pct, hr_notes, updated_by, updated_at')
      .eq('staff_id', staffId)
      .maybeSingle();

    if (error) {
      throw normalizeError(error, 'Failed to load staff compensation.');
    }
    return data;
  },

  async createStaff(input: CreateStaffInput): Promise<{ id: string }> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<{ id?: string; error?: string }>(
      'staff-admin',
      {
        body: {
          action: 'create_staff',
          email: input.email.trim().toLowerCase(),
          password: input.password,
          fullName: input.fullName.trim(),
          phone: input.phone?.trim() || undefined,
          role: input.role,
          hourlyRate: input.hourlyRate,
        },
      },
    );

    if (error) {
      const { status, bodyMessage } = await extractEdgeFunctionErrorMessage(error);
      const isEdgeUnavailable =
        status === 404 ||
        Boolean(error.message?.toLowerCase().includes('failed to send a request')) ||
        (status === 401 && Boolean(bodyMessage?.toLowerCase().includes('invalid jwt')));

      // Automatic fallback to transactional PostgreSQL RPC when Edge Function is not deployed
      if (isEdgeUnavailable) {
        const { data: rpcData, error: rpcError } = await supabase.rpc('create_staff_user', {
          p_email: input.email.trim().toLowerCase(),
          p_password: input.password,
          p_full_name: input.fullName.trim(),
          p_role: input.role,
          p_phone: input.phone?.trim() || null,
          p_hourly_rate: input.hourlyRate ?? null,
        });

        if (!rpcError && rpcData) {
          return { id: rpcData.id };
        }

        if (rpcError?.message?.includes('already exists')) {
          throw new AppError({
            code: 'CONFLICT_ERROR',
            message: rpcError.message,
            userMessage: rpcError.message,
          });
        }

        if (rpcError) {
          throw new AppError({
            code: 'CONFIGURATION_ERROR',
            message: rpcError.message,
            userMessage:
              'Could not create user. Make sure you ran the latest 0003_rpc_functions.sql in Supabase SQL Editor (or deployed staff-admin Edge Function).',
          });
        }
      }

      if (bodyMessage) {
        throw new AppError({
          code: 'VALIDATION_ERROR',
          message: bodyMessage,
          userMessage: bodyMessage,
        });
      }

      throw normalizeError(error, 'Failed to provision staff account.');
    }

    if (!data?.id) {
      throw new AppError({
        code: 'DATABASE_ERROR',
        message: data?.error ?? 'Staff creation returned no id',
        userMessage: data?.error ?? 'Could not create staff account.',
      });
    }
    return { id: data.id };
  },

  async linkExistingByEmail(input: LinkExistingStaffInput): Promise<StaffMember> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('link_staff_profile_by_email', {
      p_email: input.email.trim().toLowerCase(),
      p_full_name: input.fullName.trim(),
      p_role: input.role,
      p_phone: input.phone?.trim() || null,
      p_hourly_rate: input.hourlyRate ?? null,
    });

    if (error || !data) {
      if (error?.message?.includes('No Auth user found')) {
        throw new AppError({
          code: 'NOT_FOUND_ERROR',
          message: error.message,
          userMessage: error.message,
        });
      }
      throw normalizeError(error, 'Could not link staff account.');
    }
    return data;
  },

  async updateStaffAccount(input: UpdateStaffAccountInput): Promise<StaffMember> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('update_staff_account', {
      p_staff_id: input.staffId,
      p_role: input.role,
      p_is_active: input.isActive,
      p_hourly_rate: input.hourlyRate ?? null,
    });

    if (error || !data) {
      throw normalizeError(error, 'Could not update staff account.');
    }
    return data;
  },
};
