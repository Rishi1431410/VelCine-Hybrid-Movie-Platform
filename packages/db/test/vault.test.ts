import { beforeEach, describe, expect, it } from 'vitest';
import { createVelCineLocalStore } from '../src/adapters/factory';
import { IVelCineLocalStore } from '../src/adapters/interface';
import { AIProvider } from '../src/types';
import { InMemoryVaultDriver, SecureKeyVault } from '../src/vault/secure-vault';

describe('SecureKeyVault & Zero-Leakage Test Suite', () => {
  let vault: SecureKeyVault;
  let driver: InMemoryVaultDriver;
  let store: IVelCineLocalStore;

  beforeEach(async () => {
    driver = new InMemoryVaultDriver();
    vault = new SecureKeyVault(driver);

    store = createVelCineLocalStore({ type: 'dexie', dbName: `test_vault_${Date.now()}` });
    await store.init();
    await store.clearAll();
  });

  it('encrypts and decrypts BYOK API keys across all supported providers', async () => {
    const testKeys: Record<AIProvider, string> = {
      gemini: 'AIzaSyA_mock_gemini_api_key_for_testing_12345',
      openai: 'sk-proj-mock-openai-key-998877665544332211',
      groq: 'gsk_mock_groq_fast_inference_key_abcdef',
      openrouter: 'sk-or-v1-mock-openrouter-key-00112233'
    };

    for (const [provider, key] of Object.entries(testKeys)) {
      await vault.setKey(provider as AIProvider, key);
      const has = await vault.hasKey(provider as AIProvider);
      expect(has).toBe(true);

      const decrypted = await vault.getKey(provider as AIProvider);
      expect(decrypted).toBe(key);
    }

    const configured = await vault.listConfiguredProviders();
    expect(configured.sort()).toEqual(['gemini', 'groq', 'openai', 'openrouter'].sort());
  });

  it('safely handles tampering and ciphertext corruption without crashing or leaking', async () => {
    const rawKey = 'test-secret-to-corrupt';
    await vault.setKey('gemini', rawKey);

    // Read raw stored payload from driver and corrupt the ciphertext bytes
    const rawStored = await driver.getItem('gemini');
    expect(rawStored).not.toBeNull();
    const parsed = JSON.parse(rawStored!);

    // Flip bits in ciphertext deterministically regardless of random first byte
    parsed.ciphertext =
      (parsed.ciphertext.startsWith('00') ? 'ff' : '00') + parsed.ciphertext.slice(2);
    await driver.setItem('gemini', JSON.stringify(parsed));

    // Decrypting tampered record must return null (AES-GCM authentication tag failure)
    const result = await vault.getKey('gemini');
    expect(result).toBeNull();
  });

  it('guarantees ZERO-LEAKAGE: BYOK API keys NEVER enter the sync outbox or local entity tables', async () => {
    const secretApiKey = 'SUPER_SECRET_USER_BYOK_KEY_NEVER_LEAK_ME';

    // 1. Store the secret in the vault
    await vault.setKey('gemini', secretApiKey);

    // 2. Perform normal application actions: saving progress, saving ratings
    await store.watchProgress.saveProgress({
      user_id: 'user_1',
      catalog_item_id: 'movie_1',
      season_num: 1,
      episode_num: 1,
      position_seconds: 100,
      duration_seconds: 6000,
      completed: false,
      audio_lang: 'en',
      subtitle_lang: 'none'
    });

    await store.interactions.saveInteraction({
      user_id: 'user_1',
      catalog_item_id: 'movie_1',
      rating: 5,
      liked: true,
      in_watchlist: true,
      watch_count: 1
    });

    await store.outbox.enqueue({
      table_name: 'user_interactions',
      record_id: 'rec_100',
      operation: 'insert',
      payload: { user_id: 'user_1', liked: true }
    });

    // 3. Scan the entire _sync_outbox
    const allOutboxRecords = await store.outbox.getPending(100);
    expect(allOutboxRecords.length).toBeGreaterThan(0);

    for (const record of allOutboxRecords) {
      const payloadString = JSON.stringify(record.payload);
      expect(payloadString).not.toContain(secretApiKey);
      expect(record.table_name).not.toBe('vault');
      expect(record.table_name).not.toBe('keys');
    }

    // 4. Scan local entity records
    const allProgress = await store.watchProgress.getAllProgressForUser('user_1');
    for (const p of allProgress) {
      expect(JSON.stringify(p)).not.toContain(secretApiKey);
    }

    const allInteractions = await store.interactions.getAllForUser('user_1');
    for (const i of allInteractions) {
      expect(JSON.stringify(i)).not.toContain(secretApiKey);
    }
  });
});
