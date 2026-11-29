import { describe, expect, it } from 'vitest';
import { DownloadIntegrityVerifier } from '../src/downloads/integrity';

describe('Suggestion 3: Cryptographic Integrity Verification Suite', () => {
  it('generates consistent SHA-256 hashes for binary data', async () => {
    const sampleText = 'VelCine Offline Cinema Video Segment Data Block 001';
    const encoder = new TextEncoder();
    const data = encoder.encode(sampleText);

    const hash1 = await DownloadIntegrityVerifier.computeSha256(data);
    const hash2 = await DownloadIntegrityVerifier.computeSha256(sampleText);

    expect(hash1.length).toBe(64); // 256 bits = 64 hex chars
    expect(hash1).toBe(hash2);
  });

  it('validates authentic download data and detects single-bit corruption', async () => {
    const original = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    const originalHash = await DownloadIntegrityVerifier.computeSha256(original);

    // 1. Authentic data check
    const validResult = await DownloadIntegrityVerifier.verifyFile(original, originalHash);
    expect(validResult.valid).toBe(true);
    expect(validResult.actualSha256).toBe(originalHash);

    // 2. Corrupt one byte
    const corrupted = new Uint8Array(original);
    corrupted[4] = 99; // mutate byte 50 -> 99

    const invalidResult = await DownloadIntegrityVerifier.verifyFile(corrupted, originalHash);
    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.actualSha256).not.toBe(originalHash);
  });

  it('creates and verifies segmented chunk manifests for resumable downloads', async () => {
    // Simulated 2.5 KB file with 1 KB chunk size -> 3 chunks
    const totalBytes = 2500;
    const testFile = new Uint8Array(totalBytes);
    for (let i = 0; i < totalBytes; i++) {
      testFile[i] = i % 256;
    }

    const manifest = await DownloadIntegrityVerifier.createManifest(testFile, 1000);

    expect(manifest.totalBytes).toBe(2500);
    expect(manifest.chunkSize).toBe(1000);
    expect(manifest.chunks.length).toBe(3);

    expect(manifest.chunks[0].length).toBe(1000);
    expect(manifest.chunks[1].length).toBe(1000);
    expect(manifest.chunks[2].length).toBe(500);

    // Verify chunk 1 directly
    const chunk0Data = testFile.subarray(0, 1000);
    const isValidChunk0 = await DownloadIntegrityVerifier.verifyChunk(chunk0Data, manifest.chunks[0].sha256);
    expect(isValidChunk0).toBe(true);

    // Verify corrupted chunk rejection
    const badChunkData = new Uint8Array(chunk0Data);
    badChunkData[0] = 255;
    const isBadValid = await DownloadIntegrityVerifier.verifyChunk(badChunkData, manifest.chunks[0].sha256);
    expect(isBadValid).toBe(false);
  });
});
