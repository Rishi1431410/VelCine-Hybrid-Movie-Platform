import { AndroidSQLiteAdapter, ISQLiteDriver } from './android-sqlite';
import { InMemorySQLiteDriver } from './in-memory-sqlite';
import { IVelCineLocalStore } from './interface';
import { WebDexieAdapter } from './web-dexie';

export type LocalStoreType = 'auto' | 'dexie' | 'sqlite' | 'in-memory-sqlite';

export interface LocalStoreOptions {
  type?: LocalStoreType;
  dbName?: string;
  customSQLiteDriver?: ISQLiteDriver;
}

/**
 * Creates and returns the appropriate IVelCineLocalStore based on platform detection
 * or explicit configuration.
 */
export function createVelCineLocalStore(options: LocalStoreOptions = {}): IVelCineLocalStore {
  const { type = 'auto', dbName = 'velcine_db', customSQLiteDriver } = options;

  if (type === 'dexie') {
    return new WebDexieAdapter(dbName);
  }

  if (type === 'in-memory-sqlite') {
    const driver = customSQLiteDriver || new InMemorySQLiteDriver();
    return new AndroidSQLiteAdapter(driver);
  }

  if (type === 'sqlite') {
    const driver = customSQLiteDriver || new InMemorySQLiteDriver();
    return new AndroidSQLiteAdapter(driver);
  }

  // Auto-detection:
  // If running inside Capacitor Native container (Android / iOS):
  const isCapacitorNative =
    typeof globalThis !== 'undefined' &&
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Boolean((globalThis as any).Capacitor?.isNativePlatform?.());

  if (isCapacitorNative) {
    const driver = customSQLiteDriver || new InMemorySQLiteDriver();
    return new AndroidSQLiteAdapter(driver);
  }

  // Default to Dexie IndexedDB for Web Browsers & PWA
  return new WebDexieAdapter(dbName);
}
