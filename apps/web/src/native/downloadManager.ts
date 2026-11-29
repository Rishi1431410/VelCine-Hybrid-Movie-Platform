import { Capacitor } from '@capacitor/core';
import { DownloadIntegrityVerifier, OfflineDownloadMeta } from '@velcine/db';
import { getVelCineLocalStore } from './nativeDatabase';
import { isNativeApp } from '../config/runtimeConfig';
import { notifyDownloadComplete } from './nativeActions';

export interface DownloadProgressEvent {
  downloadId: string;
  bytesDownloaded: number;
  totalBytes: number;
  percentage: number;
  status: 'pending' | 'downloading' | 'completed' | 'failed';
}

export type DownloadProgressListener = (event: DownloadProgressEvent) => void;

class DownloadManager {
  private activeControllers = new Map<string, AbortController>();
  private listeners = new Set<DownloadProgressListener>();

  public addListener(listener: DownloadProgressListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: DownloadProgressEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore listener error
      }
    }
  }

  /**
   * Starts downloading a video stream and optional subtitles for offline playback.
   */
  public async startDownload(options: {
    userId: string;
    catalogItemId: string;
    mediaTitle: string;
    mediaType: 'movie' | 'tv' | 'anime' | 'donghua';
    seasonNum?: number;
    episodeNum?: number;
    streamUrl: string;
    subtitleUrl?: string;
    quality?: string;
    expectedSha256?: string;
  }): Promise<OfflineDownloadMeta> {
    const downloadId = `dl_${options.catalogItemId}_s${options.seasonNum ?? 1}_e${options.episodeNum ?? 1}`;
    const controller = new AbortController();
    this.activeControllers.set(downloadId, controller);

    const store = await getVelCineLocalStore();

    const initialRecord: OfflineDownloadMeta = {
      id: downloadId,
      user_id: options.userId,
      catalog_item_id: options.catalogItemId,
      season_num: options.seasonNum ?? 1,
      episode_num: options.episodeNum ?? 1,
      local_path: '',
      quality: options.quality || '1080p',
      file_size_bytes: 0,
      download_status: 'downloading',
      downloaded_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await store.downloads.saveDownload(initialRecord);
    this.emit({ downloadId, bytesDownloaded: 0, totalBytes: 0, percentage: 0, status: 'downloading' });

    try {
      const response = await fetch(options.streamUrl, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Download HTTP error: ${response.status} ${response.statusText}`);
      }

      const contentLength = Number(response.headers.get('content-length')) || 0;
      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let receivedBytes = 0;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            receivedBytes += value.length;
            const pct = contentLength > 0 ? Math.round((receivedBytes / contentLength) * 100) : 50;
            this.emit({
              downloadId,
              bytesDownloaded: receivedBytes,
              totalBytes: contentLength,
              percentage: pct,
              status: 'downloading',
            });
          }
        }
      }

      // Merge chunks
      const combined = new Uint8Array(receivedBytes);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.length;
      }

      // Compute and verify SHA-256
      const calculatedSha256 = await DownloadIntegrityVerifier.computeSha256(combined);
      if (options.expectedSha256 && options.expectedSha256.toLowerCase() !== calculatedSha256.toLowerCase()) {
        throw new Error(`Integrity check failed: expected ${options.expectedSha256}, got ${calculatedSha256}`);
      }

      let localPath = `blob:${downloadId}`;

      // If running on native Android, persist to @capacitor/filesystem (Directory.Data)
      if (isNativeApp()) {
        try {
          const { Filesystem, Directory } = await import('@capacitor/filesystem');
          const fileName = `velcine-downloads/${downloadId}.mp4`;

          // Convert to base64 in chunks to prevent call-stack overflow on large buffers
          let binary = '';
          const len = combined.byteLength;
          for (let i = 0; i < len; i += 8192) {
            const slice = combined.subarray(i, Math.min(i + 8192, len));
            binary += String.fromCharCode.apply(null, slice as unknown as number[]);
          }
          const base64Data = btoa(binary);

          const result = await Filesystem.writeFile({
            path: fileName,
            data: base64Data,
            directory: Directory.Data,
            recursive: true,
          });

          localPath = result.uri;
        } catch (fsErr) {
          console.warn('[DownloadManager] Filesystem save failed, using local URI fallback:', fsErr);
        }
      }

      const completedRecord: OfflineDownloadMeta = {
        ...initialRecord,
        local_path: localPath,
        file_size_bytes: receivedBytes,
        download_status: 'completed',
        downloaded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await store.downloads.saveDownload(completedRecord);
      notifyDownloadComplete(options.mediaTitle || options.catalogItemId, `${downloadId}.mp4`);
      this.emit({
        downloadId,
        bytesDownloaded: receivedBytes,
        totalBytes: receivedBytes,
        percentage: 100,
        status: 'completed',
      });

      return completedRecord;
    } catch (err: any) {
      const failedRecord: OfflineDownloadMeta = {
        ...initialRecord,
        download_status: 'failed',
        updated_at: new Date().toISOString(),
      };

      await store.downloads.saveDownload(failedRecord);
      this.emit({
        downloadId,
        bytesDownloaded: 0,
        totalBytes: 0,
        percentage: 0,
        status: 'failed',
      });
      throw err;
    } finally {
      this.activeControllers.delete(downloadId);
    }
  }

  /**
   * Cancels an active in-flight download.
   */
  public cancelDownload(downloadId: string): void {
    const controller = this.activeControllers.get(downloadId);
    if (controller) {
      controller.abort();
      this.activeControllers.delete(downloadId);
    }
  }

  /**
   * Deletes a local offline file and removes its metadata.
   */
  public async deleteDownload(downloadId: string): Promise<void> {
    this.cancelDownload(downloadId);
    const store = await getVelCineLocalStore();
    const existing = await store.downloads.getDownload(downloadId);

    if (existing?.local_path && isNativeApp() && existing.local_path.startsWith('file://')) {
      try {
        const { Filesystem } = await import('@capacitor/filesystem');
        await Filesystem.deleteFile({ path: existing.local_path });
      } catch {
        // Ignore file delete errors
      }
    }

    await store.downloads.deleteDownload(downloadId);
  }

  /**
   * Converts a stored local file URI into a format playable inside HTML5 <video> / ArtPlayer.
   */
  public getPlayableUri(localPath: string): string {
    if (!localPath) return '';
    if (isNativeApp() && (localPath.startsWith('file://') || localPath.startsWith('/'))) {
      return Capacitor.convertFileSrc(localPath);
    }
    return localPath;
  }
}

export const downloadManager = new DownloadManager();
