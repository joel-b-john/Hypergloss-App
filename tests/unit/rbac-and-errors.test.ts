import { normalizeError } from '@/core/errors/app-error';
import { getPermissionsForRole } from '@/core/security/rbac';

describe('Role-based authorization matrix & error normalization', () => {
  it('grants full permissions to active owner and isolates restricted permissions from staff', () => {
    const owner = getPermissionsForRole('owner', true);
    const manager = getPermissionsForRole('manager', true);
    const staff = getPermissionsForRole('staff', true);
    const deactivatedOwner = getPermissionsForRole('owner', false);

    expect(owner.canManageStaff).toBe(true);
    expect(owner.canManageServices).toBe(true);
    expect(owner.canViewSalaryExpenses).toBe(true);
    expect(owner.canViewExpenses).toBe(true);

    expect(manager.canManageStaff).toBe(false);
    expect(manager.canManageServices).toBe(false);
    expect(manager.canViewSalaryExpenses).toBe(false);
    expect(manager.canViewExpenses).toBe(true);
    expect(manager.canVoidPayments).toBe(true);

    expect(staff.canViewExpenses).toBe(false);
    expect(staff.canViewFinancialReports).toBe(false);
    expect(staff.canManageServices).toBe(false);
    expect(staff.canCorrectAttendance).toBe(false);

    expect(deactivatedOwner.canManageStaff).toBe(false);
    expect(deactivatedOwner.canManageServices).toBe(false);
    expect(deactivatedOwner.canViewExpenses).toBe(false);
  });

  it('normalizes duplicate PostgreSQL constraint errors into safe messages', () => {
    const dupPhone = normalizeError({
      code: '23505',
      message: 'duplicate key value violates unique constraint "uq_customers_active_phone"',
    });
    expect(dupPhone.code).toBe('CONFLICT_ERROR');
    expect(dupPhone.userMessage).toBe('A customer with this phone number already exists.');

    const dupPlate = normalizeError({
      code: '23505',
      message: 'duplicate key value violates unique constraint "uq_vehicles_active_plate"',
    });
    expect(dupPlate.userMessage).toBe('A vehicle with this license plate is already registered.');
  });

  it('never leaks raw SQL or unknown technical messages to users', () => {
    const rawSqlErr = normalizeError({
      code: '42P01',
      message: 'relation "internal_secret_table" does not exist at character 42',
    });
    expect(rawSqlErr.code).toBe('DATABASE_ERROR');
    expect(rawSqlErr.userMessage).not.toContain('internal_secret_table');
  });
});
