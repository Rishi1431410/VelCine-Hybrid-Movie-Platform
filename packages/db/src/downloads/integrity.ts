/**
 * VelCine Cryptographic Integrity Verification Engine
 * Generates and validates SHA-256 hashes for full offline files and segmented chunks.
 * Uses standard Web Crypto API (crypto.subtle.digest).
 */

export interface ChunkIntegrityInfo {
  index: number;
  offset: number;
  length: number;
  sha256: string;
}

export interface FileIntegrityManifest {
  totalBytes: number;
  fullSha256: string;
  chunkSize: number;
  chunks: ChunkIntegrityInfo[];
}

export class DownloadIntegrityVerifier {
  /**
   * Computes SHA-256 digest of arbitrary buffer or string.
   */
  static async computeSha256(data: ArrayBuffer | Uint8Array | string): Promise<string> {
    let source: BufferSource;

    if (typeof data === 'string') {
      const encoder = new TextEncoder();
      source = encoder.encode(data);
    } else {
      source = data as unknown as BufferSource;
    }

    const digest = await crypto.subtle.digest('SHA-256', source);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Generates a chunked integrity manifest for a large offline video file (e.g., 1MB chunks).
   */
  static async createManifest(
    fileData: Uint8Array,
    chunkSize = 1024 * 1024
  ): Promise<FileIntegrityManifest> {
    const fullSha256 = await this.computeSha256(fileData);
    const chunks: ChunkIntegrityInfo[] = [];

    const totalBytes = fileData.byteLength;
    const numChunks = Math.ceil(totalBytes / chunkSize);

    for (let i = 0; i < numChunks; i++) {
      const offset = i * chunkSize;
      const end = Math.min(offset + chunkSize, totalBytes);
      const chunkSlice = fileData.subarray(offset, end);
      const chunkHash = await this.computeSha256(chunkSlice);

      chunks.push({
        index: i,
        offset,
        length: end - offset,
        sha256: chunkHash
      });
    }

    return {
      totalBytes,
      fullSha256,
      chunkSize,
      chunks
    };
  }

  /**
   * Validates full file data against expected SHA-256 hash.
   */
  static async verifyFile(
    fileData: ArrayBuffer | Uint8Array,
    expectedSha256: string
  ): Promise<{ valid: boolean; actualSha256: string }> {
    const actualSha256 = await this.computeSha256(fileData);
    const valid = actualSha256.toLowerCase() === expectedSha256.trim().toLowerCase();
    return { valid, actualSha256 };
  }

  /**
   * Validates a single downloaded chunk against manifest.
   */
  static async verifyChunk(
    chunkData: Uint8Array,
    expectedChunkSha256: string
  ): Promise<boolean> {
    const actualSha256 = await this.computeSha256(chunkData);
    return actualSha256.toLowerCase() === expectedChunkSha256.trim().toLowerCase();
  }
}
