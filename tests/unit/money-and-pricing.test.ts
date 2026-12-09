import { calculateRemainingBalance } from '@/features/payments/domain/payment.types';
import {
  calculateJobPricing,
  validateDiscountAgainstRole,
} from '@/features/wash-jobs/domain/wash-job.rules';
import {
  addMoney,
  calculatePercentageDelta,
  formatCurrency,
  multiplyMoney,
  subtractMoney,
} from '@/shared/utils/money';

describe('Monetary precision and wash job pricing', () => {
  it('avoids IEEE-754 floating-point drift on cents arithmetic', () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3);
    expect(subtractMoney(100, 33.33)).toBe(66.67);
    expect(multiplyMoney(19.99, 3)).toBe(59.97);
  });

  it('computes subtotal, clamped discount, tax, and total accurately', () => {
    const pricing = calculateJobPricing(
      [
        { serviceId: 'svc-1', unitPrice: 25.5, quantity: 2 },
        { serviceId: 'svc-2', unitPrice: 49.0, quantity: 1 },
      ],
      10,
      10,
    );

    expect(pricing.subtotal).toBe(100);
    expect(pricing.discount).toBe(10);
    expect(pricing.tax).toBe(9);
    expect(pricing.total).toBe(99);
  });

  it('calculates remaining balance safely for partial payments', () => {
    expect(calculateRemainingBalance(120.5, 50.25)).toBe(70.25);
    expect(calculateRemainingBalance(100, 120)).toBe(0);
  });

  it('enforces role-based discount caps', () => {
    expect(validateDiscountAgainstRole(100, 25, false)).toBeNull();
    expect(validateDiscountAgainstRole(100, 30, false)).toMatch(/25%/);
    expect(validateDiscountAgainstRole(100, 50, true)).toBeNull();
    expect(validateDiscountAgainstRole(100, 110, true)).toMatch(/exceed/);
  });

  it('computes percentage deltas and formats currency in Rs. and USD', () => {
    expect(calculatePercentageDelta(4850, 3980)).toBe(21.9);
    expect(calculatePercentageDelta(0, 0)).toBeNull();
    expect(formatCurrency(1250.5, 'INR', 'en-IN')).toBe('Rs. 1,250.50');
    expect(formatCurrency(1250.5, 'USD', 'en-US')).toContain('1,250.50');
  });
});
