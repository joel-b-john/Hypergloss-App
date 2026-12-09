import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type { ServiceFormInput, ServiceItem } from '@/features/services/domain/service.types';

export const serviceRepository = {
  async list(includeInactive = false): Promise<ServiceItem[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('services')
      .select(
        'id, name, description, category, base_price, estimated_minutes, is_active, created_at, updated_at',
      )
      .order('category', { ascending: true })
      .order('name', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      throw normalizeError(error, 'Failed to load services catalog.');
    }
    return data ?? [];
  },

  async create(input: ServiceFormInput): Promise<ServiceItem> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('services')
      .insert({
        name: input.name.trim(),
        description: input.description?.trim() || null,
        category: input.category,
        base_price: Number(input.basePrice.toFixed(2)),
        estimated_minutes: input.estimatedMinutes,
        is_active: input.isActive,
      })
      .select()
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Could not create service.');
    }
    return data;
  },

  async update(id: string, input: ServiceFormInput): Promise<ServiceItem> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('services')
      .update({
        name: input.name.trim(),
        description: input.description?.trim() || null,
        category: input.category,
        base_price: Number(input.basePrice.toFixed(2)),
        estimated_minutes: input.estimatedMinutes,
        is_active: input.isActive,
      })
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Could not update service.');
    }
    return data;
  },

  async deleteOrDeactivate(id: string): Promise<'deleted' | 'deactivated'> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('services').delete().eq('id', id);

    if (!error) {
      return 'deleted';
    }

    // Preserve historical wash_job_items integrity: if service is referenced (23503), deactivate instead
    if (error.code === '23503') {
      const { error: archiveError } = await supabase
        .from('services')
        .update({ is_active: false })
        .eq('id', id);

      if (archiveError) {
        throw normalizeError(archiveError, 'Could not deactivate service.');
      }
      return 'deactivated';
    }

    throw normalizeError(error, 'Could not delete service.');
  },
};
