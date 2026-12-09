import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { staffRepository } from '@/features/staff/data/staff.repository';
import type {
  CreateStaffInput,
  LinkExistingStaffInput,
  UpdateStaffAccountInput,
} from '@/features/staff/domain/staff.types';

export const staffKeys = {
  all: ['staff'] as const,
  list: (includeInactive: boolean) => ['staff', 'list', includeInactive] as const,
  compensation: (staffId: string) => ['staff', 'compensation', staffId] as const,
};

export function useStaffListQuery(includeInactive = true) {
  return useQuery({
    queryKey: staffKeys.list(includeInactive),
    queryFn: () => staffRepository.list(includeInactive),
  });
}

export function useStaffCompensationQuery(staffId: string, enabled: boolean) {
  return useQuery({
    queryKey: staffKeys.compensation(staffId),
    queryFn: () => staffRepository.getCompensation(staffId),
    enabled: Boolean(staffId) && enabled,
  });
}

export function useCreateStaffMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStaffInput) => staffRepository.createStaff(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.all });
    },
  });
}

export function useLinkExistingStaffMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LinkExistingStaffInput) => staffRepository.linkExistingByEmail(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.all });
    },
  });
}

export function useUpdateStaffAccountMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateStaffAccountInput) => staffRepository.updateStaffAccount(input),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.all });
      void queryClient.invalidateQueries({ queryKey: staffKeys.compensation(vars.staffId) });
    },
  });
}
