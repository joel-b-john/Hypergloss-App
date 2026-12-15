import { Linking } from 'react-native';
import {
  WASH_JOB_STATUS_META,
  type WashJobDetail,
} from '@/features/wash-jobs/domain/wash-job.rules';
import { formatCurrency } from '@/shared/utils/money';

const LOCALE_COUNTRY_CALLING_CODE: Record<string, string> = {
  IN: '91',
  US: '1',
  CA: '1',
  GB: '44',
  AE: '971',
  AU: '61',
  SG: '65',
};

function resolveDefaultCallingCode(locale?: string): string {
  const region = locale?.split(/[-_]/)[1]?.toUpperCase();
  if (region && LOCALE_COUNTRY_CALLING_CODE[region]) {
    return LOCALE_COUNTRY_CALLING_CODE[region];
  }
  return '91';
}

/**
 * Normalizes a customer phone number into the digits-only E.164 format
 * (without leading '+' or '00') expected by WhatsApp deep links.
 */
export function normalizeWhatsAppPhone(rawPhone: string, locale?: string): string | null {
  const trimmed = rawPhone.trim();
  if (!trimmed) {
    return null;
  }

  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  if (!hasExplicitPlus && digits.startsWith('00') && digits.length > 10) {
    digits = digits.slice(2);
  }

  if (!hasExplicitPlus) {
    const callingCode = resolveDefaultCallingCode(locale);
    if (digits.length === 10) {
      digits = `${callingCode}${digits}`;
    } else if (digits.length === 11 && digits.startsWith('0')) {
      digits = `${callingCode}${digits.slice(1)}`;
    }
  }

  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

export interface WhatsAppMessageShopContext {
  shopName: string;
  currencyCode: string;
  locale: string;
}

export interface WashJobWhatsAppPayload {
  jobNumber: string;
  statusLabel: string;
  customerName: string;
  customerPhone: string;
  vehicleLabel: string;
  services: { name: string; quantity: number }[];
  totalAmount: number;
  balanceDue: number;
}

export function buildWashJobWhatsAppPayload(job: WashJobDetail): WashJobWhatsAppPayload | null {
  const customerPhone = job.customer?.phone;
  if (!customerPhone) {
    return null;
  }

  const vehicleParts = [job.vehicle?.plate_number, job.vehicle?.make, job.vehicle?.model]
    .map((part) => part?.trim())
    .filter(Boolean);

  return {
    jobNumber: job.job_number,
    statusLabel: WASH_JOB_STATUS_META[job.status].label,
    customerName: job.customer?.full_name ?? 'Customer',
    customerPhone,
    vehicleLabel: vehicleParts.join(' · ') || 'Vehicle',
    services: job.items.map((item) => ({
      name: item.service_name_snapshot,
      quantity: item.quantity,
    })),
    totalAmount: Number(job.total_amount),
    balanceDue: Number(job.balance_due),
  };
}

/**
 * Formats a concise, customer-ready WhatsApp receipt/status message for a wash job.
 */
export function buildWashJobWhatsAppMessage(
  payload: WashJobWhatsAppPayload,
  context: WhatsAppMessageShopContext,
): string {
  const totalFormatted = formatCurrency(payload.totalAmount, context.currencyCode, context.locale);
  const balanceFormatted = formatCurrency(payload.balanceDue, context.currencyCode, context.locale);

  const serviceLines =
    payload.services.length > 0
      ? payload.services
          .map((s) => `• ${s.name}${s.quantity > 1 ? ` × ${s.quantity}` : ''}`)
          .join('\n')
      : '• Wash & Detailing Service';

  const lines = [
    `*${context.shopName}*`,
    `Hi ${payload.customerName},`,
    '',
    `Your wash job *${payload.jobNumber}* is currently *${payload.statusLabel}*.`,
    `Vehicle: ${payload.vehicleLabel}`,
    '',
    'Services:',
    serviceLines,
    '',
    `Total: ${totalFormatted}`,
    payload.balanceDue > 0 ? `Balance Due: ${balanceFormatted}` : 'Payment Status: Paid',
    '',
    'Thank you for choosing us!',
  ];

  return lines.join('\n');
}

export function buildWhatsAppUrls(
  phoneDigits: string,
  message: string,
): { appUrl: string; webUrl: string } {
  const encoded = encodeURIComponent(message);
  return {
    appUrl: `whatsapp://send?phone=${phoneDigits}&text=${encoded}`,
    webUrl: `https://wa.me/${phoneDigits}?text=${encoded}`,
  };
}

/**
 * Opens WhatsApp (or wa.me fallback) pre-filled with the wash job message.
 */
export async function openWashJobWhatsApp(
  payload: WashJobWhatsAppPayload,
  context: WhatsAppMessageShopContext,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const normalizedPhone = normalizeWhatsAppPhone(payload.customerPhone, context.locale);
  if (!normalizedPhone) {
    return {
      ok: false,
      reason: 'Customer phone number is invalid or missing for WhatsApp.',
    };
  }

  const message = buildWashJobWhatsAppMessage(payload, context);
  const { appUrl, webUrl } = buildWhatsAppUrls(normalizedPhone, message);

  try {
    await Linking.openURL(appUrl);
    return { ok: true };
  } catch {
    try {
      await Linking.openURL(webUrl);
      return { ok: true };
    } catch {
      return {
        ok: false,
        reason: 'Could not open WhatsApp or browser on this device.',
      };
    }
  }
}
