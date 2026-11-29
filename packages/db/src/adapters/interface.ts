import {
  CatalogItem,
  MediaType,
  OfflineDownloadMeta,
  SyncOutboxRecord,
  UserInteraction,
  WatchProgress
} from '../types';
import { ISecureKeyVault } from '../vault/secure-vault';

export interface IWatchProgressRepo {
  getProgress(userId: string, catalogItemId: string, seasonNum?: number, episodeNum?: number): Promise<WatchProgress | null>;
  saveProgress(progress: Omit<WatchProgress, 'id' | 'updated_at'> & { id?: string; updated_at?: string }): Promise<WatchProgress>;
  getAllProgressForUser(userId: string): Promise<WatchProgress[]>;
  deleteProgress(id: string): Promise<void>;
  clear(): Promise<void>;
}

export interface IInteractionsRepo {
  getInteraction(userId: string, catalogItemId: string): Promise<UserInteraction | null>;
  saveInteraction(interaction: Omit<UserInteraction, 'id' | 'updated_at'> & { id?: string; updated_at?: string }): Promise<UserInteraction>;
  getWatchlist(userId: string): Promise<UserInteraction[]>;
  getAllForUser(userId: string): Promise<UserInteraction[]>;
  deleteInteraction(id: string): Promise<void>;
  clear(): Promise<void>;
}

export interface ICatalogRepo {
  getItem(id: string): Promise<CatalogItem | null>;
  getByExternalId(externalId: string): Promise<CatalogItem | null>;
  upsertItem(item: CatalogItem): Promise<CatalogItem>;
  upsertBatch(items: CatalogItem[]): Promise<void>;
  query(filters?: { media_type?: MediaType; genre?: string; limit?: number }): Promise<CatalogItem[]>;
  search(query: string, limit?: number): Promise<CatalogItem[]>;
  clear(): Promise<void>;
}

export interface IDownloadsRepo {
  getDownload(id: string): Promise<OfflineDownloadMeta | null>;
  saveDownload(download: OfflineDownloadMeta): Promise<OfflineDownloadMeta>;
  getDownloadsForUser(userId: string): Promise<OfflineDownloadMeta[]>;
  deleteDownload(id: string): Promise<void>;
  clear(): Promise<void>;
}

export interface IOutboxRepo {
  enqueue(record: Omit<SyncOutboxRecord, 'id' | 'status' | 'retry_count' | 'client_updated_at'> & {
    id?: string;
    client_updated_at?: string;
  }): Promise<SyncOutboxRecord>;
  getPending(limit?: number): Promise<SyncOutboxRecord[]>;
  markStatus(id: string, status: SyncOutboxRecord['status'], errorMessage?: string): Promise<void>;
  incrementRetry(id: string, errorMessage?: string, maxRetries?: number): Promise<SyncOutboxRecord['status']>;
  getDeadLetters(): Promise<SyncOutboxRecord[]>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export interface IVelCineLocalStore {
  readonly adapterName: string;
  init(): Promise<void>;
  close(): Promise<void>;
  clearAll(): Promise<void>;

  readonly watchProgress: IWatchProgressRepo;
  readonly interactions: IInteractionsRepo;
  readonly catalog: ICatalogRepo;
  readonly downloads: IDownloadsRepo;
  readonly outbox: IOutboxRepo;
  readonly vault: ISecureKeyVault;
}
