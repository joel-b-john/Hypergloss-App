import {
  customerFormSchema,
  customerVehicleDraftSchema,
  normalizeVehiclePlateKey,
} from '@/features/customers/domain/customer.types';
import { vehicleFormSchema } from '@/features/vehicles/domain/vehicle.types';
import {
  canTransitionWashJobStatus,
  getAvailableNextStatuses,
} from '@/features/wash-jobs/domain/wash-job.rules';

describe('Wash job workflow state machine & entity validation', () => {
  it('allows valid sequential status transitions and blocks invalid jumps', () => {
    expect(canTransitionWashJobStatus('queued', 'in_progress', false)).toBe(true);
    expect(canTransitionWashJobStatus('queued', 'delivered', true)).toBe(false);
    expect(canTransitionWashJobStatus('delivered', 'queued', true)).toBe(false);
    expect(canTransitionWashJobStatus('cancelled', 'in_progress', true)).toBe(false);
  });

  it('restricts cancelling an in-progress wash job to managers and owners', () => {
    expect(canTransitionWashJobStatus('queued', 'cancelled', false)).toBe(true);
    expect(canTransitionWashJobStatus('in_progress', 'cancelled', false)).toBe(false);
    expect(canTransitionWashJobStatus('in_progress', 'cancelled', true)).toBe(true);

    expect(getAvailableNextStatuses('ready', false)).toEqual(['delivered']);
    expect(getAvailableNextStatuses('ready', true)).toEqual(['delivered', 'cancelled']);
  });

  it('validates customer phone and vehicle plate schemas', () => {
    expect(
      customerFormSchema.safeParse({
        fullName: 'Jane Doe',
        phone: '+1 (555) 123-4567',
        email: 'jane@example.com',
      }).success,
    ).toBe(true);

    expect(
      customerFormSchema.safeParse({
        fullName: 'J',
        phone: '123',
      }).success,
    ).toBe(false);

    expect(
      vehicleFormSchema.safeParse({
        customerId: '11111111-2222-4333-8444-555555555555',
        plateNumber: 'HG-9021',
        make: 'BMW',
        model: 'M3',
        vehicleType: 'sedan',
      }).success,
    ).toBe(true);

    expect(
      vehicleFormSchema.safeParse({
        customerId: 'not-a-uuid',
        plateNumber: '!',
        make: '',
        model: '',
        vehicleType: 'sedan',
      }).success,
    ).toBe(false);

    expect(
      customerVehicleDraftSchema.safeParse({
        plateNumber: 'MH 12 AB 1234',
        vehicleType: 'suv',
      }).success,
    ).toBe(true);
    expect(normalizeVehiclePlateKey('mh 12-ab 1234')).toBe('MH12AB1234');
  });
});
