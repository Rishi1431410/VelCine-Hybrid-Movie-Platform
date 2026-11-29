import { AIProvider, EncryptedVaultEntry, IBiometricAuthAdapter } from '../types';

export interface ISecureVaultStorageDriver {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;
}

export class InMemoryVaultDriver implements ISecureVaultStorageDriver {
  private store = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.store.delete(key);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  async keys(): Promise<string[]> {
    return Array.from(this.store.keys());
  }
}

export class LocalStorageVaultDriver implements ISecureVaultStorageDriver {
  private prefix = 'velcine_vault_';

  async getItem(key: string): Promise<string | null> {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(this.prefix + key);
  }

  async setItem(key: string, value: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(this.prefix + key, value);
  }

  async removeItem(key: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(this.prefix + key);
  }

  async clear(): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    const allKeys = Object.keys(localStorage).filter(k => k.startsWith(this.prefix));
    for (const k of allKeys) {
      localStorage.removeItem(k);
    }
  }

  async keys(): Promise<string[]> {
    if (typeof localStorage === 'undefined') return [];
    return Object.keys(localStorage)
      .filter(k => k.startsWith(this.prefix))
      .map(k => k.replace(this.prefix, ''));
  }
}

export interface SetKeyOptions {
  requireBiometric?: boolean;
}

export interface ISecureKeyVault {
  setKey(provider: AIProvider, apiKey: string, options?: SetKeyOptions): Promise<void>;
  getKey(provider: AIProvider, authReason?: string): Promise<string | null>;
  removeKey(provider: AIProvider): Promise<void>;
  hasKey(provider: AIProvider): Promise<boolean>;
  listConfiguredProviders(): Promise<AIProvider[]>;
  isBiometricEnrolled(provider: AIProvider): Promise<boolean>;
  setBiometricAdapter(adapter: IBiometricAuthAdapter | null): void;
  clear(): Promise<void>;
}

/**
 * Client-Side Encrypted BYOK Vault
 * Uses Web Crypto AES-256-GCM with fresh 12-byte IV per encryption.
 * Supports Biometric Authentication Gate for Android / WebAuthn.
 * Strictly local storage: Never emits to sync outbox or cloud databases.
 */
export class SecureKeyVault implements ISecureKeyVault {
  private driver: ISecureVaultStorageDriver;
  private biometricAdapter: IBiometricAuthAdapter | null = null;
  private masterKeyPromise: Promise<CryptoKey> | null = null;
  private saltKey = '__velcine_vault_salt__';

  constructor(driver?: ISecureVaultStorageDriver, biometricAdapter?: IBiometricAuthAdapter) {
    this.driver = driver ?? (typeof localStorage !== 'undefined' ? new LocalStorageVaultDriver() : new InMemoryVaultDriver());
    this.biometricAdapter = biometricAdapter ?? null;
  }

  setBiometricAdapter(adapter: IBiometricAuthAdapter | null): void {
    this.biometricAdapter = adapter;
  }

  getBiometricAdapter(): IBiometricAuthAdapter | null {
    return this.biometricAdapter;
  }

  private async getMasterKey(): Promise<CryptoKey> {
    if (!this.masterKeyPromise) {
      this.masterKeyPromise = (async () => {
        let salt = await this.driver.getItem(this.saltKey);
        if (!salt) {
          const rawSalt = new Uint8Array(16);
          crypto.getRandomValues(rawSalt);
          salt = Array.from(rawSalt, b => b.toString(16).padStart(2, '0')).join('');
          await this.driver.setItem(this.saltKey, salt);
        }

        const encoder = new TextEncoder();
        const baseKeyMaterial = encoder.encode('velcine-byok-device-isolated-entropy-' + salt);
        const importedKey = await crypto.subtle.importKey(
          'raw',
          baseKeyMaterial,
          'PBKDF2',
          false,
          ['deriveKey']
        );

        const saltBuffer = new Uint8Array(salt.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));

        return crypto.subtle.deriveKey(
          {
            name: 'PBKDF2',
            salt: saltBuffer,
            iterations: 100000,
            hash: 'SHA-256'
          },
          importedKey,
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt']
        );
      })();
    }
    return this.masterKeyPromise;
  }

  async setKey(provider: AIProvider, apiKey: string, options?: SetKeyOptions): Promise<void> {
    if (!apiKey || apiKey.trim().length === 0) {
      throw new Error(`Cannot store empty API key for provider: ${provider}`);
    }

    const masterKey = await this.getMasterKey();
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);

    const encoder = new TextEncoder();
    const data = encoder.encode(apiKey.trim());

    const cipherBuffer = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv
      },
      masterKey,
      data
    );

    const entry: EncryptedVaultEntry = {
      provider,
      iv: Array.from(iv, b => b.toString(16).padStart(2, '0')).join(''),
      ciphertext: Array.from(new Uint8Array(cipherBuffer), b => b.toString(16).padStart(2, '0')).join(''),
      updated_at: new Date().toISOString(),
      biometric_required: options?.requireBiometric ?? false
    };

    await this.driver.setItem(provider, JSON.stringify(entry));
  }

  async getKey(provider: AIProvider, authReason = 'Unlock BYOK AI Concierge Key'): Promise<string | null> {
    const raw = await this.driver.getItem(provider);
    if (!raw) return null;

    try {
      const entry: EncryptedVaultEntry = JSON.parse(raw);

      // Biometric Challenge Gate
      if (entry.biometric_required) {
        if (!this.biometricAdapter) {
          throw new Error('Biometric authorization required but no biometric adapter configured');
        }

        const isAvailable = await this.biometricAdapter.isAvailable();
        if (!isAvailable) {
          throw new Error('Biometric hardware not available on this device');
        }

        const authResult = await this.biometricAdapter.authenticate(authReason);
        if (!authResult.success) {
          throw new Error(authResult.error || 'Biometric authentication failed or canceled');
        }
      }

      const masterKey = await this.getMasterKey();
      const iv = new Uint8Array(entry.iv.match(/.{1,2}/g)!.map(b => parseInt(b, 16)));
      const cipherBytes = new Uint8Array(entry.ciphertext.match(/.{1,2}/g)!.map(b => parseInt(b, 16)));

      const decryptedBuffer = await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv
        },
        masterKey,
        cipherBytes
      );

      const decoder = new TextDecoder();
      return decoder.decode(decryptedBuffer);
    } catch (err: unknown) {
      // Re-throw biometric authorization rejections explicitly
      if (err instanceof Error && (err.message.includes('Biometric') || err.message.includes('biometric'))) {
        throw err;
      }
      return null;
    }
  }

  async isBiometricEnrolled(provider: AIProvider): Promise<boolean> {
    const raw = await this.driver.getItem(provider);
    if (!raw) return false;
    try {
      const entry: EncryptedVaultEntry = JSON.parse(raw);
      return Boolean(entry.biometric_required);
    } catch {
      return false;
    }
  }

  async removeKey(provider: AIProvider): Promise<void> {
    await this.driver.removeItem(provider);
  }

  async hasKey(provider: AIProvider): Promise<boolean> {
    const raw = await this.driver.getItem(provider);
    return raw !== null && raw.length > 0;
  }

  async listConfiguredProviders(): Promise<AIProvider[]> {
    const all = await this.driver.keys();
    const validProviders: AIProvider[] = ['gemini', 'openai', 'groq', 'openrouter'];
    return all.filter((k): k is AIProvider => validProviders.includes(k as AIProvider));
  }

  async clear(): Promise<void> {
    await this.driver.clear();
    this.masterKeyPromise = null;
  }
}

/**
 * In-Memory Secure Key Vault for Headless & Vitest Environments
 */
export class InMemorySecureKeyVault extends SecureKeyVault {
  constructor() {
    super(new InMemoryVaultDriver());
  }
}
