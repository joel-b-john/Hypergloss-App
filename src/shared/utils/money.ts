import { appConfig } from '@/core/config/env';

/**
 * Integer-cents arithmetic helpers to prevent IEEE-754 floating-point drift
 * on financial calculations.
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    return 0;
  }
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function addMoney(a: number, b: number): number {
  return fromCents(toCents(a) + toCents(b));
}

export function subtractMoney(a: number, b: number): number {
  return fromCents(toCents(a) - toCents(b));
}

export function multiplyMoney(unitPrice: number, quantity: number): number {
  return fromCents(toCents(unitPrice) * Math.trunc(quantity));
}

export function calculateTaxCents(taxableCents: number, taxRatePct: number): number {
  if (taxableCents <= 0 || taxRatePct <= 0) {
    return 0;
  }
  return Math.round((taxableCents * taxRatePct) / 100);
}

export function calculatePercentageDelta(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current > 0 ? 100 : null;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function formatCurrency(
  amount: number,
  currencyCode: string = appConfig.defaultCurrency,
  locale: string = appConfig.defaultLocale,
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (currencyCode.toUpperCase() === 'INR') {
    try {
      const formatted = new Intl.NumberFormat(locale || 'en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Math.abs(safeAmount));
      return safeAmount < 0 ? `-Rs. ${formatted}` : `Rs. ${formatted}`;
    } catch {
      return safeAmount < 0
        ? `-Rs. ${Math.abs(safeAmount).toFixed(2)}`
        : `Rs. ${safeAmount.toFixed(2)}`;
    }
  }

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${currencyCode} ${safeAmount.toFixed(2)}`;
  }
}
