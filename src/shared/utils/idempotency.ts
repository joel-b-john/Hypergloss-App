import * as Crypto from 'expo-crypto';

export function createIdempotencyKey(prefix = 'pay'): string {
  const uuid = Crypto.randomUUID();
  return `${prefix}_${uuid}`;
}
