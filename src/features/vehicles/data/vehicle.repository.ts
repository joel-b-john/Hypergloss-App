import { normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import type { Vehicle, VehicleFormInput } from '@/features/vehicles/domain/vehicle.types';

export const vehicleRepository = {
  async listByCustomer(customerId: string): Promise<Vehicle[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('vehicles')
      .select(
        'id, customer_id, plate_number, normalized_plate, make, model, color, vehicle_type, model_year, notes, is_archived, created_by, created_at, updated_at',
      )
      .eq('customer_id', customerId)
      .eq('is_archived', false)
      .order('created_at', { ascending: false });

    if (error) {
      throw normalizeError(error, 'Failed to load customer vehicles.');
    }
    return data ?? [];
  },

  async listAll(search = ''): Promise<Vehicle[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('vehicles')
      .select(
        'id, customer_id, plate_number, normalized_plate, make, model, color, vehicle_type, model_year, notes, is_archived, created_by, created_at, updated_at',
      )
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .limit(50);

    const term = search.trim();
    if (term) {
      const safe = term.replace(/[%_]/g, '');
      query = query.or(`plate_number.ilike.%${safe}%,make.ilike.%${safe}%,model.ilike.%${safe}%`);
    }

    const { data, error } = await query;
    if (error) {
      throw normalizeError(error, 'Failed to load vehicles.');
    }
    return data ?? [];
  },

  async create(input: VehicleFormInput, actorId: string): Promise<Vehicle> {
    const supabase = getSupabaseClient();
    const parsedYear =
      typeof input.modelYear === 'number' && Number.isFinite(input.modelYear)
        ? input.modelYear
        : null;

    const { data, error } = await supabase
      .from('vehicles')
      .insert({
        customer_id: input.customerId,
        plate_number: input.plateNumber.trim().toUpperCase(),
        make: input.make?.trim() || 'Vehicle',
        model: input.model?.trim() || 'Standard',
        color: input.color?.trim() || null,
        vehicle_type: input.vehicleType,
        model_year: parsedYear,
        notes: input.notes?.trim() || null,
        created_by: actorId,
      })
      .select()
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Could not register vehicle.');
    }
    return data;
  },

  async archive(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('vehicles').update({ is_archived: true }).eq('id', id);
    if (error) {
      throw normalizeError(error, 'Could not archive vehicle.');
    }
  },
};
