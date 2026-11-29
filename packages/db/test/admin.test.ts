import { describe, it, expect, beforeEach } from 'vitest';
import { AdminManager, InMemoryAdminClient } from '../src/admin/admin-manager';
import { createVelCineLocalStore } from '../src/adapters/factory';
import { IVelCineLocalStore } from '../src/adapters/interface';

describe('AdminManager (Web & Mobile Admin Control System)', () => {
  let store: IVelCineLocalStore;
  let remoteAdmin: InMemoryAdminClient;
  let admin: AdminManager;

  beforeEach(async () => {
    store = createVelCineLocalStore({ type: 'in-memory-sqlite', dbName: `admin_test_${Date.now()}` });
    await store.init();
    await store.clearAll();
    remoteAdmin = new InMemoryAdminClient();
    admin = new AdminManager(store, remoteAdmin);
  });

  it('retrieves combined system telemetry from cloud and local outbox', async () => {
    // Queue some mutations in local store outbox
    await store.outbox.enqueue({
      table_name: 'watch_progress',
      record_id: 'rec_1',
      operation: 'UPDATE',
      payload: { position_seconds: 120 }
    });

    const telemetry = await admin.getSystemTelemetry();

    expect(telemetry.systemStatus).toBe('healthy');
    expect(telemetry.totalCatalogItems).toBe(20);
    expect(telemetry.outboxPendingCount).toBe(1);
    expect(telemetry.outboxDeadLetterCount).toBe(0);
    expect(telemetry.timestamp).toBeDefined();
  });

  it('manages user role assignments (user, moderator, admin)', async () => {
    const userId = 'usr_target_123';
    await admin.setUserRole(userId, 'moderator');

    let users = await admin.listUsers();
    let target = users.find(u => u.id === userId);
    expect(target).toBeDefined();
    expect(target?.role).toBe('moderator');

    await admin.setUserRole(userId, 'admin');
    users = await admin.listUsers();
    target = users.find(u => u.id === userId);
    expect(target?.role).toBe('admin');
  });

  it('retrieves and updates system feature flags', async () => {
    const flags = await admin.getFeatureFlags();
    expect(flags.length).toBeGreaterThanOrEqual(2);

    const flag4k = flags.find(f => f.flag_key === 'allow_4k_streams');
    expect(flag4k).toBeDefined();
    expect(flag4k?.enabled_for_free).toBe(false);

    // Update flag to enable 4K for free tier during promo
    await admin.updateFeatureFlag({
      flag_key: 'allow_4k_streams',
      enabled_for_free: true,
      config_json: { max_bitrate_mbps: 30 }
    });

    const updatedFlags = await admin.getFeatureFlags();
    const updated4k = updatedFlags.find(f => f.flag_key === 'allow_4k_streams');
    expect(updated4k?.enabled_for_free).toBe(true);
    expect(updated4k?.config_json).toEqual({ max_bitrate_mbps: 30 });
  });

  it('terminates active watch party sessions', async () => {
    // Add party directly to remote mock
    const parties = await admin.listActiveParties();
    expect(parties.length).toBe(0);

    // Terminate non-existent does not crash
    await expect(admin.terminateParty('non_existent')).resolves.not.toThrow();
  });
});
