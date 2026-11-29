import { beforeEach, describe, expect, it } from 'vitest';
import { IBiometricAuthAdapter } from '../src/types';
import { InMemoryVaultDriver, SecureKeyVault } from '../src/vault/secure-vault';

class MockBiometricAdapter implements IBiometricAuthAdapter {
  public available = true;
  public shouldSucceed = true;
  public authCallCount = 0;
  public lastReason: string | undefined;

  async isAvailable(): Promise<boolean> {
    return this.available;
  }

  async authenticate(reason?: string): Promise<{ success: boolean; error?: string }> {
    this.authCallCount++;
    this.lastReason = reason;

    if (!this.shouldSucceed) {
      return { success: false, error: 'User canceled biometric scan' };
    }
    return { success: true };
  }
}

describe('Suggestion 4: Biometric Vault Unlock Suite', () => {
  let driver: InMemoryVaultDriver;
  let vault: SecureKeyVault;
  let biometric: MockBiometricAdapter;

  beforeEach(() => {
    driver = new InMemoryVaultDriver();
    biometric = new MockBiometricAdapter();
    vault = new SecureKeyVault(driver, biometric);
  });

  it('stores keys with biometric enrollment and gates access behind hardware challenge', async () => {
    const rawKey = 'AIzaSyA_secure_biometric_key_998877';

    // Store key with requireBiometric = true
    await vault.setKey('gemini', rawKey, { requireBiometric: true });

    const isEnrolled = await vault.isBiometricEnrolled('gemini');
    expect(isEnrolled).toBe(true);

    // Retrieve key with passing biometric prompt
    biometric.shouldSucceed = true;
    const retrievedKey = await vault.getKey('gemini', 'Unlock Gemini Concierge');

    expect(biometric.authCallCount).toBe(1);
    expect(biometric.lastReason).toBe('Unlock Gemini Concierge');
    expect(retrievedKey).toBe(rawKey);
  });

  it('strictly blocks key retrieval when biometric scan fails or is canceled', async () => {
    const secretKey = 'sk-proj-protected-by-fingerprint';
    await vault.setKey('openai', secretKey, { requireBiometric: true });

    // Simulate user canceling fingerprint scan
    biometric.shouldSucceed = false;

    await expect(vault.getKey('openai')).rejects.toThrow(/user canceled biometric scan/i);
    expect(biometric.authCallCount).toBe(1);
  });

  it('throws error if biometric enrollment is required but hardware is unavailable', async () => {
    const secretKey = 'gsk_hardware_unavailable_key';
    await vault.setKey('groq', secretKey, { requireBiometric: true });

    // Device without biometric sensor
    biometric.available = false;

    await expect(vault.getKey('groq')).rejects.toThrow(/biometric hardware not available/i);
  });

  it('permits non-biometric keys to unlock immediately without challenge', async () => {
    const standardKey = 'openrouter-standard-key-123';
    await vault.setKey('openrouter', standardKey, { requireBiometric: false });

    const isEnrolled = await vault.isBiometricEnrolled('openrouter');
    expect(isEnrolled).toBe(false);

    const unlocked = await vault.getKey('openrouter');
    expect(unlocked).toBe(standardKey);
    expect(biometric.authCallCount).toBe(0); // Zero biometric challenge calls
  });
});
