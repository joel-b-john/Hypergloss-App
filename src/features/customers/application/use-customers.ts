import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/application/use-auth';
import { customerRepository } from '@/features/customers/data/customer.repository';
import type {
  CustomerFormInput,
  CustomerVehicleDraft,
} from '@/features/customers/domain/customer.types';
import { vehicleKeys } from '@/features/vehicles/application/use-vehicles';

export const customerKeys = {
  all: ['customers'] as const,
  list: (search: string, page: number) => ['customers', 'list', search, page] as const,
  detail: (id: string) => ['customers', 'detail', id] as const,
};

export function useCustomersQuery(search = '', page = 0) {
  return useQuery({
    queryKey: customerKeys.list(search, page),
    queryFn: () => customerRepository.list({ search, page, pageSize: 30 }),
  });
}

export function useCustomerDetailQuery(id: string) {
  return useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: () => customerRepository.getById(id),
    enabled: Boolean(id),
  });
}

export function useCreateCustomerMutation() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: (params: { customer: CustomerFormInput; vehicles?: CustomerVehicleDraft[] }) => {
      if (!profile) throw new Error('Not authenticated');
      return customerRepository.create(params.customer, profile.id, params.vehicles ?? []);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      void queryClient.invalidateQueries({ queryKey: vehicleKeys.all });
    },
  });
}

export function useUpdateCustomerMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerFormInput) => customerRepository.update(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      void queryClient.invalidateQueries({ queryKey: customerKeys.detail(id) });
    },
  });
}

export function useArchiveCustomerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => customerRepository.archive(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
    },
  });
}
