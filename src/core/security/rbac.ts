import type { UserRole } from '@/core/supabase/database.types';

export interface PermissionMatrix {
  canViewExpenses: boolean;
  canManageExpenses: boolean;
  canViewSalaryExpenses: boolean;
  canViewFinancialReports: boolean;
  canManageServices: boolean;
  canManageStaff: boolean;
  canViewStaffCompensation: boolean;
  canVoidPayments: boolean;
  canCorrectAttendance: boolean;
  canCancelInProgressJob: boolean;
  canApplyLargeDiscount: boolean;
  canEditShopSettings: boolean;
}

export function getPermissionsForRole(
  role: UserRole | null | undefined,
  isActive = true,
): PermissionMatrix {
  if (!isActive || !role) {
    return {
      canViewExpenses: false,
      canManageExpenses: false,
      canViewSalaryExpenses: false,
      canViewFinancialReports: false,
      canManageServices: false,
      canManageStaff: false,
      canViewStaffCompensation: false,
      canVoidPayments: false,
      canCorrectAttendance: false,
      canCancelInProgressJob: false,
      canApplyLargeDiscount: false,
      canEditShopSettings: false,
    };
  }

  if (role === 'owner') {
    return {
      canViewExpenses: true,
      canManageExpenses: true,
      canViewSalaryExpenses: true,
      canViewFinancialReports: true,
      canManageServices: true,
      canManageStaff: true,
      canViewStaffCompensation: true,
      canVoidPayments: true,
      canCorrectAttendance: true,
      canCancelInProgressJob: true,
      canApplyLargeDiscount: true,
      canEditShopSettings: true,
    };
  }

  if (role === 'manager') {
    return {
      canViewExpenses: true,
      canManageExpenses: true,
      canViewSalaryExpenses: false,
      canViewFinancialReports: true,
      canManageServices: false,
      canManageStaff: false,
      canViewStaffCompensation: false,
      canVoidPayments: true,
      canCorrectAttendance: true,
      canCancelInProgressJob: true,
      canApplyLargeDiscount: true,
      canEditShopSettings: false,
    };
  }

  return {
    canViewExpenses: false,
    canManageExpenses: false,
    canViewSalaryExpenses: false,
    canViewFinancialReports: false,
    canManageServices: false,
    canManageStaff: false,
    canViewStaffCompensation: false,
    canVoidPayments: false,
    canCorrectAttendance: false,
    canCancelInProgressJob: false,
    canApplyLargeDiscount: false,
    canEditShopSettings: false,
  };
}
