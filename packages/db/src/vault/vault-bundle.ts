import { AIProvider } from '../types';
import { ISecureKeyVault } from './secure-vault';

export interface EncryptedVaultBackupPayload {
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
  exported_at: string;
}

/**
 * Encrypted BYOK Vault Backup & Transport Engine
 * Exports all client keys to an AES-256-GCM encrypted portable bundle
 * protected by user-selected passphrase. Enables secure desktop-to-mobile transfer.
 */
export class VaultBundleExporter {
  static async exportBundle(
    vault: ISecureKeyVault,
    passphrase: string
  ): Promise<string> {
    if (!passphrase || passphrase.length < 6) {
      throw new Error('Passphrase must be at least 6 characters');
    }

    // 1. Gather all configured keys
    const providers = await vault.listConfiguredProviders();
    const bundleData: Record<string, string> = {};

    for (const p of providers) {
      const key = await vault.getKey(p);
      if (key) {
        bundleData[p] = key;
      }
    }

    const rawJson = JSON.stringify(bundleData);

    // 2. Generate random Salt and IV
    const salt = new Uint8Array(16);
    crypto.getRandomValues(salt);

    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);

    // 3. Derive Key via PBKDF2 (100,000 iterations)
    const encoder = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const aesKey = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations: 100000,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    // 4. Encrypt JSON payload
    const cipherBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoder.encode(rawJson)
    );

    const payload: EncryptedVaultBackupPayload = {
      version: 1,
      salt: Array.from(salt, b => b.toString(16).padStart(2, '0')).join(''),
      iv: Array.from(iv, b => b.toString(16).padStart(2, '0')).join(''),
      ciphertext: Array.from(new Uint8Array(cipherBuffer), b => b.toString(16).padStart(2, '0')).join(''),
      exported_at: new Date().toISOString()
    };

    return JSON.stringify(payload);
  }

  static async importBundle(
    vault: ISecureKeyVault,
    bundleJson: string,
    passphrase: string
  ): Promise<{ importedCount: number; providers: AIProvider[] }> {
    let payload: EncryptedVaultBackupPayload;
    try {
      payload = JSON.parse(bundleJson);
    } catch {
      throw new Error('Invalid bundle JSON');
    }

    if (payload.version !== 1 || !payload.salt || !payload.iv || !payload.ciphertext) {
      throw new Error('Unsupported or malformed vault bundle format');
    }

    const salt = new Uint8Array(payload.salt.match(/.{1,2}/g)!.map(b => parseInt(b, 16)));
    const iv = new Uint8Array(payload.iv.match(/.{1,2}/g)!.map(b => parseInt(b, 16)));
    const ciphertext = new Uint8Array(payload.ciphertext.match(/.{1,2}/g)!.map(b => parseInt(b, 16)));

    const encoder = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const aesKey = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations: 100000,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

    let decryptedBuffer: ArrayBuffer;
    try {
      decryptedBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        aesKey,
        ciphertext
      );
    } catch {
      throw new Error('Incorrect passphrase or corrupted backup bundle');
    }

    const decoder = new TextDecoder();
    const rawJson = decoder.decode(decryptedBuffer);
    const bundleData: Record<string, string> = JSON.parse(rawJson);

    const importedProviders: AIProvider[] = [];

    for (const [provider, key] of Object.entries(bundleData)) {
      await vault.setKey(provider as AIProvider, key);
      importedProviders.push(provider as AIProvider);
    }

    return {
      importedCount: importedProviders.length,
      providers: importedProviders
    };
  }
}
