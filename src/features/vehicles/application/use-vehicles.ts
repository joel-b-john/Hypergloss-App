import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/application/use-auth';
import { vehicleRepository } from '@/features/vehicles/data/vehicle.repository';
import type { VehicleFormInput } from '@/features/vehicles/domain/vehicle.types';

export const vehicleKeys = {
  all: ['vehicles'] as const,
  byCustomer: (customerId: string) => ['vehicles', 'customer', customerId] as const,
  search: (term: string) => ['vehicles', 'search', term] as const,
};

export function useCustomerVehiclesQuery(customerId: string) {
  return useQuery({
    queryKey: vehicleKeys.byCustomer(customerId),
    queryFn: () => vehicleRepository.listByCustomer(customerId),
    enabled: Boolean(customerId),
  });
}

export function useVehiclesQuery(search = '') {
  return useQuery({
    queryKey: vehicleKeys.search(search),
    queryFn: () => vehicleRepository.listAll(search),
  });
}

export function useCreateVehicleMutation() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: (input: VehicleFormInput) => {
      if (!profile) throw new Error('Not authenticated');
      return vehicleRepository.create(input, profile.id);
    },
    onSuccess: (vehicle) => {
      void queryClient.invalidateQueries({ queryKey: vehicleKeys.all });
      void queryClient.invalidateQueries({ queryKey: vehicleKeys.byCustomer(vehicle.customer_id) });
    },
  });
}
