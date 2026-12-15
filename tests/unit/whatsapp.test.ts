import { Linking } from 'react-native';
import {
  buildWashJobWhatsAppMessage,
  buildWashJobWhatsAppPayload,
  normalizeWhatsAppPhone,
  openWashJobWhatsApp,
} from '@/shared/utils/whatsapp';
import type { WashJobDetail } from '@/features/wash-jobs/domain/wash-job.rules';

describe('WhatsApp integration helpers', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('normalizeWhatsAppPhone', () => {
    it('prepends default country code for 10-digit local numbers', () => {
      expect(normalizeWhatsAppPhone('9876543210', 'en-IN')).toBe('919876543210');
      expect(normalizeWhatsAppPhone('5551234567', 'en-US')).toBe('15551234567');
    });

    it('strips leading 0 for 11-digit local numbers', () => {
      expect(normalizeWhatsAppPhone('09876543210', 'en-IN')).toBe('919876543210');
    });

    it('preserves explicit international country codes', () => {
      expect(normalizeWhatsAppPhone('+91 98765-43210', 'en-IN')).toBe('919876543210');
      expect(normalizeWhatsAppPhone('+1 (555) 123-4567', 'en-IN')).toBe('15551234567');
      expect(normalizeWhatsAppPhone('00919876543210', 'en-IN')).toBe('919876543210');
    });

    it('returns null for empty or too-short phone values', () => {
      expect(normalizeWhatsAppPhone('', 'en-IN')).toBeNull();
      expect(normalizeWhatsAppPhone('12345', 'en-IN')).toBeNull();
    });
  });

  describe('buildWashJobWhatsAppPayload and message formatting', () => {
    const sampleJob: WashJobDetail = {
      id: 'job-1',
      job_number: 'HG-20261215-0001',
      customer_id: 'cust-1',
      vehicle_id: 'veh-1',
      assigned_staff_id: null,
      status: 'queued',
      priority: 'normal',
      subtotal_amount: 1200,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 1200,
      paid_amount: 0,
      balance_due: 1200,
      payment_status: 'unpaid',
      notes: null,
      photo_path: null,
      scheduled_for: null,
      started_at: null,
      completed_at: null,
      delivered_at: null,
      cancelled_at: null,
      cancel_reason: null,
      is_archived: false,
      created_by: 'staff-1',
      created_at: '2026-12-15T10:00:00Z',
      updated_at: '2026-12-15T10:00:00Z',
      customer: { id: 'cust-1', full_name: 'Aarav Sharma', phone: '9876543210' },
      vehicle: {
        id: 'veh-1',
        plate_number: 'MH 12 AB 1234',
        make: 'Hyundai',
        model: 'Creta',
        color: null,
      },
      assigned_staff: null,
      items: [
        {
          id: 'item-1',
          wash_job_id: 'job-1',
          service_id: 'svc-1',
          service_name_snapshot: 'Foam Wash',
          unit_price_snapshot: 700,
          quantity: 1,
          line_total: 700,
          created_at: '2026-12-15T10:00:00Z',
        },
        {
          id: 'item-2',
          wash_job_id: 'job-1',
          service_id: 'svc-2',
          service_name_snapshot: 'Interior Vacuum',
          unit_price_snapshot: 250,
          quantity: 2,
          line_total: 500,
          created_at: '2026-12-15T10:00:00Z',
        },
      ],
      history: [],
    };

    it('builds payload and formats message with job details', () => {
      const payload = buildWashJobWhatsAppPayload(sampleJob);
      expect(payload).not.toBeNull();

      const message = buildWashJobWhatsAppMessage(payload!, {
        shopName: 'Hypergloss Studio',
        currencyCode: 'INR',
        locale: 'en-IN',
      });

      expect(message).toContain('*Hypergloss Studio*');
      expect(message).toContain('Hi Aarav Sharma,');
      expect(message).toContain('*HG-20261215-0001*');
      expect(message).toContain('*Queued*');
      expect(message).toContain('MH 12 AB 1234 · Hyundai · Creta');
      expect(message).toContain('• Foam Wash');
      expect(message).toContain('• Interior Vacuum × 2');
      expect(message).toContain('Total: Rs. 1,200.00');
      expect(message).toContain('Balance Due: Rs. 1,200.00');
    });
  });

  describe('openWashJobWhatsApp', () => {
    const payload = {
      jobNumber: 'HG-1001',
      statusLabel: 'Queued',
      customerName: 'Aarav',
      customerPhone: '9876543210',
      vehicleLabel: 'MH 12 AB 1234',
      services: [{ name: 'Foam Wash', quantity: 1 }],
      totalAmount: 500,
      balanceDue: 500,
    };

    const context = {
      shopName: 'Hypergloss',
      currencyCode: 'INR',
      locale: 'en-IN',
    };

    it('opens whatsapp:// URL directly when supported', async () => {
      const openSpy = jest.spyOn(Linking, 'openURL');
      openSpy.mockClear();
      openSpy.mockResolvedValueOnce(undefined);

      const res = await openWashJobWhatsApp(payload, context);
      expect(res).toEqual({ ok: true });
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0]?.[0]).toMatch(/^whatsapp:\/\/send\?phone=919876543210&text=/);
    });

    it('falls back to https://wa.me when whatsapp:// throws', async () => {
      const openSpy = jest.spyOn(Linking, 'openURL');
      openSpy.mockClear();
      openSpy.mockRejectedValueOnce(new Error('No app')).mockResolvedValueOnce(undefined);

      const res = await openWashJobWhatsApp(payload, context);
      expect(res).toEqual({ ok: true });
      expect(openSpy).toHaveBeenCalledTimes(2);
      expect(openSpy.mock.calls[1]?.[0]).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    });

    it('returns error result when phone number is invalid', async () => {
      const res = await openWashJobWhatsApp({ ...payload, customerPhone: '123' }, context);
      expect(res.ok).toBe(false);
    });
  });
});
