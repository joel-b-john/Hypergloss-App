import { z } from 'zod';

export const uuidSchema = z.string().uuid('Invalid identifier');

export const phoneSchema = z
  .string()
  .trim()
  .min(6, 'Phone number must be at least 6 digits')
  .max(24, 'Phone number is too long')
  .regex(/^[+\d\s()-]+$/, 'Enter a valid phone number');

export const plateSchema = z
  .string()
  .trim()
  .min(2, 'License plate must be at least 2 characters')
  .max(16, 'License plate cannot exceed 16 characters')
  .regex(/^[A-Za-z0-9\s-]+$/, 'License plate may only contain letters, numbers, spaces, or dashes');

export const optionalEmailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address')
  .or(z.literal(''))
  .optional();

export const positiveMoneySchema = z.coerce
  .number({ message: 'Enter a valid numeric amount' })
  .positive('Amount must be greater than zero')
  .max(1_000_000, 'Amount exceeds allowed limit');

export const nonNegativeMoneySchema = z.coerce
  .number({ message: 'Enter a valid numeric amount' })
  .min(0, 'Amount cannot be negative')
  .max(1_000_000, 'Amount exceeds allowed limit');
