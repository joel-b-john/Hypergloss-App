import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { serviceRepository } from '@/features/services/data/service.repository';
import type { ServiceFormInput } from '@/features/services/domain/service.types';

export const serviceKeys = {
  all: ['services'] as const,
  list: (includeInactive: boolean) => ['services', 'list', includeInactive] as const,
};

export function useServicesQuery(includeInactive = false) {
  return useQuery({
    queryKey: serviceKeys.list(includeInactive),
    queryFn: () => serviceRepository.list(includeInactive),
  });
}

export function useCreateServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceFormInput) => serviceRepository.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: serviceKeys.all });
    },
  });
}

export function useUpdateServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { id: string; input: ServiceFormInput }) =>
      serviceRepository.update(params.id, params.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: serviceKeys.all });
    },
  });
}

export function useDeleteServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => serviceRepository.deleteOrDeactivate(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: serviceKeys.all });
    },
  });
}
