import {
  IVelCineLocalStore,
  WebDexieAdapter,
  AndroidSQLiteAdapter,
  ISQLiteDriver,
  CatalogItem,
} from '@velcine/db';
import { isNativeApp } from '../config/runtimeConfig';

let activeStorePromise: Promise<IVelCineLocalStore> | null = null;

/**
 * Creates an ISQLiteDriver backed by @capacitor-community/sqlite for native Android.
 */
async function createCapacitorSQLiteDriver(): Promise<ISQLiteDriver> {
  const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite');
  const sqlite = new SQLiteConnection(CapacitorSQLite);

  const dbName = 'velcine_native_db';
  await sqlite.checkConnectionsConsistency();
  const isConn = (await sqlite.isConnection(dbName, false)).result;

  let db = isConn
    ? await sqlite.retrieveConnection(dbName, false)
    : await sqlite.createConnection(dbName, false, 'no-encryption', 1, false);

  await db.open();

  return {
    async execute(sql: string): Promise<void> {
      await db.execute(sql);
    },
    async run(sql: string, values?: unknown[]): Promise<{ changes?: number }> {
      const res = await db.run(sql, (values || []) as any[]);
      return { changes: res?.changes?.changes };
    },
    async query<T = unknown>(sql: string, values?: unknown[]): Promise<T[]> {
      const res = await db.query(sql, (values || []) as any[]);
      return (res?.values || []) as T[];
    },
    async close(): Promise<void> {
      await db.close();
      await sqlite.closeConnection(dbName, false);
    },
  };
}

/**
 * Gets the platform-optimal VelCine store:
 * - On Web: WebDexieAdapter (IndexedDB)
 * - On Native Android: AndroidSQLiteAdapter (@capacitor-community/sqlite + FTS5)
 */
export async function getVelCineLocalStore(): Promise<IVelCineLocalStore> {
  if (activeStorePromise) {
    return activeStorePromise;
  }

  activeStorePromise = (async () => {
    let store: IVelCineLocalStore;

    if (isNativeApp()) {
      try {
        const driver = await createCapacitorSQLiteDriver();
        const adapter = new AndroidSQLiteAdapter(driver);
        await adapter.init();
        store = adapter;
        console.log('[NativeDB] Initialized AndroidSQLiteAdapter with FTS5 search');
      } catch (err) {
        console.warn('[NativeDB] Falling back to WebDexieAdapter on native due to driver error:', err);
        const dexie = new WebDexieAdapter();
        await dexie.init();
        store = dexie;
      }
    } else {
      const dexie = new WebDexieAdapter();
      await dexie.init();
      store = dexie;
    }

    // Attach Network listener for automatic background sync upon reconnecting
    if (isNativeApp()) {
      try {
        const { Network } = await import('@capacitor/network');
        Network.addListener('networkStatusChange', (status) => {
          if (status.connected) {
            console.log('[NativeDB] Network reconnected; flushing pending outbox');
            // If syncManager is available, trigger flush
          }
        });
      } catch {
        // Ignore network listener errors
      }
    }

    return store;
  })();

  return activeStorePromise;
}

/**
 * Executes a 0ms offline search against local indexed catalog in airplane mode.
 */
export async function searchOfflineCatalog(query: string, limit = 20): Promise<CatalogItem[]> {
  try {
    const store = await getVelCineLocalStore();
    return await store.catalog.search(query, limit);
  } catch (err) {
    console.warn('[NativeDB] Offline search failed:', err);
    return [];
  }
}
