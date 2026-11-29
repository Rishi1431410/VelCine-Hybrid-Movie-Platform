import { describe, it, expect, beforeEach } from 'vitest';
import { InMemorySecureKeyVault } from '../src/vault/secure-vault';
import { VaultBundleExporter } from '../src/vault/vault-bundle';

describe('VaultBundleExporter (Suggestion 2 - Encrypted BYOK Backup Bundle)', () => {
  let sourceVault: InMemorySecureKeyVault;
  let targetVault: InMemorySecureKeyVault;

  beforeEach(() => {
    sourceVault = new InMemorySecureKeyVault();
    targetVault = new InMemorySecureKeyVault();
  });

  it('rejects passphrases shorter than 6 characters', async () => {
    await expect(VaultBundleExporter.exportBundle(sourceVault, '12345')).rejects.toThrow(
      /passphrase must be at least 6 characters/i
    );
  });

  it('exports and imports all configured provider API keys across vaults', async () => {
    await sourceVault.setKey('gemini', 'AIzaSy_MockGeminiKey_12345');
    await sourceVault.setKey('openai', 'sk-proj-MockOpenAIKey_67890');
    await sourceVault.setKey('groq', 'gsk_MockGroqKey_abcdef');

    const passphrase = 'SuperSecretVelCinePassphrase2026!';
    const bundleString = await VaultBundleExporter.exportBundle(sourceVault, passphrase);

    expect(typeof bundleString).toBe('string');
    const parsed = JSON.parse(bundleString);
    expect(parsed.version).toBe(1);
    expect(parsed.salt).toBeDefined();
    expect(parsed.iv).toBeDefined();
    expect(parsed.ciphertext).toBeDefined();
    // Verify plaintext keys are never in bundle string
    expect(bundleString).not.toContain('AIzaSy_MockGeminiKey_12345');
    expect(bundleString).not.toContain('sk-proj-MockOpenAIKey_67890');

    // Import into fresh target vault
    const importResult = await VaultBundleExporter.importBundle(targetVault, bundleString, passphrase);

    expect(importResult.importedCount).toBe(3);
    expect(importResult.providers).toContain('gemini');
    expect(importResult.providers).toContain('openai');
    expect(importResult.providers).toContain('groq');

    // Verify target vault has decrypted and set identical keys
    expect(await targetVault.getKey('gemini')).toBe('AIzaSy_MockGeminiKey_12345');
    expect(await targetVault.getKey('openai')).toBe('sk-proj-MockOpenAIKey_67890');
    expect(await targetVault.getKey('groq')).toBe('gsk_MockGroqKey_abcdef');
  });

  it('rejects decryption when wrong passphrase is provided', async () => {
    await sourceVault.setKey('openrouter', 'sk-or-v1-MockKey');
    const bundleString = await VaultBundleExporter.exportBundle(sourceVault, 'CorrectPassphrase123');

    await expect(
      VaultBundleExporter.importBundle(targetVault, bundleString, 'WrongPassphrase456')
    ).rejects.toThrow(/incorrect passphrase or corrupted backup bundle/i);

    expect(await targetVault.hasKey('openrouter')).toBe(false);
  });

  it('fails safely on corrupted bundle JSON format', async () => {
    await expect(
      VaultBundleExporter.importBundle(targetVault, '{ not_valid_json: true }', 'SomePassphrase')
    ).rejects.toThrow(/invalid bundle json/i);

    const malformedPayload = JSON.stringify({ version: 2, invalid: true });
    await expect(
      VaultBundleExporter.importBundle(targetVault, malformedPayload, 'SomePassphrase')
    ).rejects.toThrow(/unsupported or malformed vault bundle format/i);
  });
});
