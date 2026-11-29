/**
 * In-Memory LRU Segment & Manifest Cache (Suggestion 3)
 * Caches high-frequency media fragments (.m4s, .ts, manifests) in RAM
 * up to a configurable maximum byte threshold (default 64MB) to prevent upstream CDN 429 throttling.
 */

export interface CacheEntry {
  key: string;
  data: Buffer;
  contentType: string;
  sizeBytes: number;
  lastAccessed: number;
}

export class StreamLRUCache {
  private cache = new Map<string, CacheEntry>();
  private currentSizeBytes = 0;
  private maxSizeBytes: number;
  private hits = 0;
  private misses = 0;

  constructor(maxSizeMB = 64) {
    this.maxSizeBytes = maxSizeMB * 1024 * 1024;
  }

  get(key: string): CacheEntry | null {
    const entry = this.cache.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    this.hits++;
    entry.lastAccessed = Date.now();
    // Re-insert to keep Map iteration order (LRU)
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry;
  }

  set(key: string, data: Buffer, contentType = 'application/octet-stream'): void {
    const sizeBytes = data.byteLength;

    // Reject items larger than total cache capacity
    if (sizeBytes > this.maxSizeBytes) return;

    if (this.cache.has(key)) {
      this.currentSizeBytes -= this.cache.get(key)!.sizeBytes;
      this.cache.delete(key);
    }

    // Evict least-recently used items until enough space is available
    while (this.currentSizeBytes + sizeBytes > this.maxSizeBytes && this.cache.size > 0) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      const oldestEntry = this.cache.get(oldestKey);
      if (oldestEntry) {
        this.currentSizeBytes -= oldestEntry.sizeBytes;
      }
      this.cache.delete(oldestKey);
    }

    const newEntry: CacheEntry = {
      key,
      data,
      contentType,
      sizeBytes,
      lastAccessed: Date.now()
    };

    this.cache.set(key, newEntry);
    this.currentSizeBytes += sizeBytes;
  }

  has(key: string): boolean {
    return this.cache.has(key);
  }

  getStats(): {
    itemCount: number;
    entryCount: number;
    usedBytes: number;
    maxBytes: number;
    maxSizeMb: number;
    hits: number;
    hitCount: number;
    misses: number;
    missCount: number;
    hitRate: number;
  } {
    const total = this.hits + this.misses;
    return {
      itemCount: this.cache.size,
      entryCount: this.cache.size,
      usedBytes: this.currentSizeBytes,
      maxBytes: this.maxSizeBytes,
      maxSizeMb: Math.round(this.maxSizeBytes / (1024 * 1024)),
      hits: this.hits,
      hitCount: this.hits,
      misses: this.misses,
      missCount: this.misses,
      hitRate: total > 0 ? this.hits / total : 0
    };
  }

  clear(): void {
    this.cache.clear();
    this.currentSizeBytes = 0;
    this.hits = 0;
    this.misses = 0;
  }
}

export { StreamLRUCache as LRUCache };
