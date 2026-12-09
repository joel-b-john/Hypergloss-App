import { AppError, normalizeError } from '@/core/errors/app-error';
import { getSupabaseClient } from '@/core/supabase/client';
import {
  normalizeVehiclePlateKey,
  type Customer,
  type CustomerFormInput,
  type CustomerVehicleDraft,
  type CustomerWithVehicles,
} from '@/features/customers/domain/customer.types';

export interface CustomerListResult {
  items: CustomerWithVehicles[];
  totalCount: number;
}

const CUSTOMER_WITH_VEHICLES_SELECT = `
  id, full_name, phone, normalized_phone, email, notes, is_archived, created_by, created_at, updated_at,
  vehicles:vehicles!vehicles_customer_id_fkey(id, plate_number, make, model, is_archived)
`;

export const customerRepository = {
  async list(params: {
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<CustomerListResult> {
    const supabase = getSupabaseClient();
    const page = params.page ?? 0;
    const pageSize = params.pageSize ?? 25;
    const from = page * pageSize;
    const to = from + pageSize - 1;

    const searchTerm = params.search?.trim();

    let matchingVehicleCustomerIds: string[] = [];
    if (searchTerm) {
      const safePlate = searchTerm.replace(/[%_]/g, '');
      const { data: vehicleMatches } = await supabase
        .from('vehicles')
        .select('customer_id')
        .eq('is_archived', false)
        .ilike('plate_number', `%${safePlate}%`)
        .limit(30);

      matchingVehicleCustomerIds = Array.from(
        new Set((vehicleMatches ?? []).map((v) => v.customer_id)),
      );
    }

    let query = supabase
      .from('customers')
      .select(CUSTOMER_WITH_VEHICLES_SELECT, { count: 'exact' })
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (searchTerm) {
      const safeTerm = searchTerm.replace(/[%_]/g, '');
      const clauses = [`full_name.ilike.%${safeTerm}%`, `phone.ilike.%${safeTerm}%`];
      if (matchingVehicleCustomerIds.length > 0) {
        clauses.push(`id.in.(${matchingVehicleCustomerIds.join(',')})`);
      }
      query = query.or(clauses.join(','));
    }

    const { data, error, count } = await query;
    if (error) {
      throw normalizeError(error, 'Failed to load customers.');
    }

    const items = ((data ?? []) as unknown as CustomerWithVehicles[]).map((c) => ({
      ...c,
      vehicles: (c.vehicles ?? []).filter((v) => !v.is_archived),
    }));

    return {
      items,
      totalCount: count ?? 0,
    };
  },

  async getById(id: string): Promise<Customer> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('customers')
      .select(
        'id, full_name, phone, normalized_phone, email, notes, is_archived, created_by, created_at, updated_at',
      )
      .eq('id', id)
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Customer not found.');
    }
    return data;
  },

  async create(
    input: CustomerFormInput,
    actorId: string,
    vehicles: CustomerVehicleDraft[] = [],
  ): Promise<Customer> {
    const supabase = getSupabaseClient();

    // Pre-validate that entered vehicle numbers are not already registered to avoid partial saves
    if (vehicles.length > 0) {
      const normalizedKeys = vehicles.map((v) => normalizeVehiclePlateKey(v.plateNumber));
      const { data: existingPlates, error: checkError } = await supabase
        .from('vehicles')
        .select('plate_number, normalized_plate')
        .eq('is_archived', false)
        .in('normalized_plate', normalizedKeys);

      if (checkError) {
        throw normalizeError(checkError, 'Could not verify vehicle numbers.');
      }
      if (existingPlates && existingPlates.length > 0) {
        throw new AppError({
          code: 'CONFLICT_ERROR',
          message: 'Duplicate vehicle plate',
          userMessage: `Vehicle number ${existingPlates[0]?.plate_number} is already registered.`,
        });
      }
    }

    const { data, error } = await supabase
      .from('customers')
      .insert({
        full_name: input.fullName.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() ? input.email.trim().toLowerCase() : null,
        notes: input.notes?.trim() ? input.notes.trim() : null,
        created_by: actorId,
      })
      .select()
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Could not create customer.');
    }

    if (vehicles.length > 0) {
      const { error: vehicleError } = await supabase.from('vehicles').insert(
        vehicles.map((v) => ({
          customer_id: data.id,
          plate_number: v.plateNumber.trim().toUpperCase(),
          make: v.make?.trim() || 'Vehicle',
          model: v.model?.trim() || 'Standard',
          vehicle_type: v.vehicleType,
          created_by: actorId,
        })),
      );

      if (vehicleError) {
        throw normalizeError(vehicleError, 'Customer saved, but one or more vehicles failed.');
      }
    }

    return data;
  },

  async update(id: string, input: CustomerFormInput): Promise<Customer> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('customers')
      .update({
        full_name: input.fullName.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() ? input.email.trim().toLowerCase() : null,
        notes: input.notes?.trim() ? input.notes.trim() : null,
      })
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      throw normalizeError(error, 'Could not update customer.');
    }
    return data;
  },

  async archive(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('customers').update({ is_archived: true }).eq('id', id);
    if (error) {
      throw normalizeError(error, 'Could not archive customer.');
    }
  },
};
