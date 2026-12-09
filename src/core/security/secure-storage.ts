import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CHUNK_SIZE = 1800;
const CHUNK_COUNT_SUFFIX = '__chunks';

// Fallback in-memory storage for non-browser Jest or web SSR environments
const memoryStorage = new Map<string, string>();

function isWeb(): boolean {
  return Platform.OS === 'web';
}

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getChunkKey(key: string, index: number): string {
  return `${sanitizeKey(key)}__chunk_${index}`;
}

/**
 * Expo Go-compatible storage adapter for Supabase Auth.
 * Splits values >1800 bytes across SecureStore chunks so large JWT sessions
 * never fail Android/iOS 2048-byte SecureStore limits.
 */
export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    if (isWeb()) {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
      return memoryStorage.get(key) ?? null;
    }

    const safeKey = sanitizeKey(key);
    const chunkCountRaw = await SecureStore.getItemAsync(`${safeKey}${CHUNK_COUNT_SUFFIX}`);
    if (!chunkCountRaw) {
      return await SecureStore.getItemAsync(safeKey);
    }

    const count = Number.parseInt(chunkCountRaw, 10);
    if (!Number.isFinite(count) || count <= 0) {
      return null;
    }

    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const part = await SecureStore.getItemAsync(getChunkKey(key, i));
      if (part === null) {
        return null;
      }
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    if (isWeb()) {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      } else {
        memoryStorage.set(key, value);
      }
      return;
    }

    await this.removeItem(key);

    const safeKey = sanitizeKey(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(safeKey, value);
      return;
    }

    const chunks: string[] = [];
    for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
      chunks.push(value.slice(offset, offset + CHUNK_SIZE));
    }

    await Promise.all(
      chunks.map((chunk, index) => SecureStore.setItemAsync(getChunkKey(safeKey, index), chunk)),
    );
    await SecureStore.setItemAsync(`${safeKey}${CHUNK_COUNT_SUFFIX}`, String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    if (isWeb()) {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      } else {
        memoryStorage.delete(key);
      }
      return;
    }

    const safeKey = sanitizeKey(key);
    const chunkCountRaw = await SecureStore.getItemAsync(`${safeKey}${CHUNK_COUNT_SUFFIX}`);
    if (chunkCountRaw) {
      const count = Number.parseInt(chunkCountRaw, 10);
      if (Number.isFinite(count) && count > 0) {
        await Promise.all(
          Array.from({ length: count }, (_, i) =>
            SecureStore.deleteItemAsync(getChunkKey(safeKey, i)),
          ),
        );
      }
      await SecureStore.deleteItemAsync(`${safeKey}${CHUNK_COUNT_SUFFIX}`);
    }
    await SecureStore.deleteItemAsync(safeKey);
  },
};
