import { IVelCineLocalStore } from '../adapters/interface';

export interface SystemMetrics {
  activeWatchParties: number;
  totalCatalogItems: number;
  cachedDownloads: number;
  outboxPendingCount: number;
  outboxDeadLetterCount: number;
  systemStatus: 'healthy' | 'degraded';
  timestamp: string;
}

export interface FeatureFlagRecord {
  flag_key: string;
  enabled_for_free: boolean;
  enabled_for_premium: boolean;
  config_json: Record<string, unknown>;
  description?: string;
  updated_at: string;
}

export interface UserAdminSummary {
  id: string;
  username: string | null;
  role: 'user' | 'moderator' | 'admin';
  created_at: string;
}

export interface IAdminRemoteClient {
  getSystemMetrics(): Promise<SystemMetrics>;
  listUsers(page?: number, limit?: number): Promise<UserAdminSummary[]>;
  setUserRole(userId: string, role: 'user' | 'moderator' | 'admin'): Promise<{ success: boolean; error?: string }>;
  listActiveParties(): Promise<Array<{ id: string; room_code: string; host_user_id: string; status: string }>>;
  terminateParty(partyId: string): Promise<{ success: boolean; error?: string }>;
  getFeatureFlags(): Promise<FeatureFlagRecord[]>;
  updateFeatureFlag(flag: Partial<FeatureFlagRecord> & { flag_key: string }): Promise<{ success: boolean; error?: string }>;
}

export class InMemoryAdminClient implements IAdminRemoteClient {
  private users = new Map<string, UserAdminSummary>();
  private flags = new Map<string, FeatureFlagRecord>();
  private parties = new Map<string, { id: string; room_code: string; host_user_id: string; status: string }>();

  constructor() {
    this.flags.set('allow_4k_streams', {
      flag_key: 'allow_4k_streams',
      enabled_for_free: false,
      enabled_for_premium: true,
      config_json: { max_bitrate_mbps: 25 },
      description: 'Gating 4K UHD resolutions to premium tier',
      updated_at: new Date().toISOString()
    });

    this.flags.set('max_room_size', {
      flag_key: 'max_room_size',
      enabled_for_free: true,
      enabled_for_premium: true,
      config_json: { free_limit: 6, premium_limit: 20 },
      description: 'Watch party concurrent participant limit',
      updated_at: new Date().toISOString()
    });
  }

  async getSystemMetrics(): Promise<SystemMetrics> {
    return {
      activeWatchParties: this.parties.size,
      totalCatalogItems: 20,
      cachedDownloads: 0,
      outboxPendingCount: 0,
      outboxDeadLetterCount: 0,
      systemStatus: 'healthy',
      timestamp: new Date().toISOString()
    };
  }

  async listUsers(): Promise<UserAdminSummary[]> {
    return Array.from(this.users.values());
  }

  async setUserRole(userId: string, role: 'user' | 'moderator' | 'admin'): Promise<{ success: boolean }> {
    const existing = this.users.get(userId) || {
      id: userId,
      username: `user_${userId.slice(0, 6)}`,
      role: 'user',
      created_at: new Date().toISOString()
    };
    existing.role = role;
    this.users.set(userId, existing);
    return { success: true };
  }

  async listActiveParties(): Promise<Array<{ id: string; room_code: string; host_user_id: string; status: string }>> {
    return Array.from(this.parties.values());
  }

  async terminateParty(partyId: string): Promise<{ success: boolean }> {
    this.parties.delete(partyId);
    return { success: true };
  }

  async getFeatureFlags(): Promise<FeatureFlagRecord[]> {
    return Array.from(this.flags.values());
  }

  async updateFeatureFlag(flag: Partial<FeatureFlagRecord> & { flag_key: string }): Promise<{ success: boolean }> {
    const existing = this.flags.get(flag.flag_key) || {
      flag_key: flag.flag_key,
      enabled_for_free: true,
      enabled_for_premium: true,
      config_json: {},
      description: '',
      updated_at: new Date().toISOString()
    };
    const updated = {
      ...existing,
      ...flag,
      updated_at: new Date().toISOString()
    };
    this.flags.set(flag.flag_key, updated);
    return { success: true };
  }
}

/**
 * VelCine Admin & Moderation Controller
 * Accessible from Web UI & Mobile App for operators with 'admin' / 'moderator' privileges.
 */
export class AdminManager {
  constructor(
    private store: IVelCineLocalStore,
    private remoteAdmin: IAdminRemoteClient = new InMemoryAdminClient()
  ) {}

  async getSystemTelemetry(): Promise<SystemMetrics> {
    const remote = await this.remoteAdmin.getSystemMetrics();
    const pendingOutbox = await this.store.outbox.getPending();
    const deadLetters = await this.store.outbox.getDeadLetters();

    return {
      ...remote,
      outboxPendingCount: pendingOutbox.length,
      outboxDeadLetterCount: deadLetters.length,
      timestamp: new Date().toISOString()
    };
  }

  async listUsers(page = 1, limit = 50): Promise<UserAdminSummary[]> {
    return this.remoteAdmin.listUsers(page, limit);
  }

  async setUserRole(userId: string, role: 'user' | 'moderator' | 'admin'): Promise<void> {
    const res = await this.remoteAdmin.setUserRole(userId, role);
    if (!res.success) {
      throw new Error(res.error || 'Failed to update user role');
    }
  }

  async listActiveParties(): Promise<Array<{ id: string; room_code: string; host_user_id: string; status: string }>> {
    return this.remoteAdmin.listActiveParties();
  }

  async terminateParty(partyId: string): Promise<void> {
    const res = await this.remoteAdmin.terminateParty(partyId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to terminate watch party');
    }
  }

  async getFeatureFlags(): Promise<FeatureFlagRecord[]> {
    return this.remoteAdmin.getFeatureFlags();
  }

  async updateFeatureFlag(flag: Partial<FeatureFlagRecord> & { flag_key: string }): Promise<void> {
    const res = await this.remoteAdmin.updateFeatureFlag(flag);
    if (!res.success) {
      throw new Error(res.error || 'Failed to update feature flag');
    }
  }
}
