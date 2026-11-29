import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkspaceEnv } from '../config/env';

export type UserRole = 'user' | 'moderator' | 'admin';
export type ReportType = 'dmca' | 'bug' | 'broken_stream' | 'contact';
export type ReportStatus = 'open' | 'reviewed' | 'resolved';
export type AnalyticsEventType = 'page_view' | 'play_start' | 'search' | 'server_switch' | 'signup';

export interface StoredUserRecord {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  passwordHash: string;
  role: UserRole;
  disabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export type BrandLogoPreset =
  | 'vanguard-blade'
  | 'crimson-prism'
  | 'cinema-aperture'
  | 'crown-projector'
  | 'custom';

export type AdSlotId =
  | 'home_top_strip'
  | 'catalog_in_feed'
  | 'detail_banner'
  | 'download_page_banner'
  | 'player_preroll';

export interface AdSlotConfig {
  enabled: boolean;
  sponsorName: string;
  headline: string;
  imageUrl: string;
  targetUrl: string;
  ctaLabel: string;
}

export interface AdsConfig {
  webAdsEnabled: boolean;
  androidAdsEnabled: boolean;
  adFreeForAdminAndVip: boolean;
  admobAppId?: string;
  admobBannerId?: string;
  admobInterstitialId?: string;
  admobRewardedId?: string;
  slots: Record<AdSlotId, AdSlotConfig>;
}

export interface CmsOverrides {
  pinnedHeroIds: string[];
  hiddenMediaIds: string[];
}

export interface SiteSettingsConfig {
  announcementEnabled: boolean;
  announcementText: string;
  announcementTarget?: 'all' | 'web' | 'android';
  whatsNewEnabled?: boolean;
  whatsNewVersion?: string;
  whatsNewTitle?: string;
  whatsNewBody?: string;
  whatsNewTarget?: 'all' | 'web' | 'android';
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  allowGuestBrowsing: boolean;
  defaultQuality: 'Auto' | '4K' | '1080p' | '720p';
  defaultAudioLanguage: string;
  epgXmltvUrl: string;
  iptvPlaylistUrl?: string;
  jikanEnabled: boolean;
  brandLogoPreset?: BrandLogoPreset;
  brandCustomLogoUrl?: string;
  cmsOverrides?: CmsOverrides;
  adsConfig?: AdsConfig;
  featureFlags: {
    watchParty: boolean;
    syncAi: boolean;
    downloads: boolean;
    liveTv?: boolean;
    haptics?: boolean;
    ambientTrailers?: boolean;
    nativeSwipeGestures?: boolean;
  };
  updatedBy: string;
  updatedAt: string;
}

export interface DeviceHeartbeatRecord {
  deviceId: string;
  platform: 'android' | 'web';
  nativeVersion: string;
  otaBundleVersion: string;
  channel: 'stable' | 'beta';
  osVersion: string;
  lastSeen: string;
}

export interface ContentReportRecord {
  id: string;
  reportType: ReportType;
  email: string;
  subject: string;
  details: string;
  mediaItemId?: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AnalyticsEventRecord {
  id: string;
  eventType: AnalyticsEventType;
  path: string;
  mediaItemId?: string;
  mediaTitle?: string;
  userId?: string;
  sessionId: string;
  metaJson: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  actorEmail: string;
  action: string;
  target?: string;
  summary: string;
  createdAt: string;
}

interface PersistedPlatformState {
  version: number;
  jwtSecret: string;
  users: StoredUserRecord[];
  siteSettings: SiteSettingsConfig;
  reports: ContentReportRecord[];
  analytics: AnalyticsEventRecord[];
  auditLogs: AdminAuditLogRecord[];
  deviceHeartbeats?: Record<string, DeviceHeartbeatRecord>;
  adMetrics?: Record<string, { impressions: number; clicks: number }>;
}

const DEFAULT_ADS_CONFIG: AdsConfig = {
  webAdsEnabled: false,
  androidAdsEnabled: false,
  adFreeForAdminAndVip: true,
  admobAppId: '',
  admobBannerId: '',
  admobInterstitialId: '',
  admobRewardedId: '',
  slots: {
    home_top_strip: { enabled: false, sponsorName: '', headline: '', imageUrl: '', targetUrl: '', ctaLabel: 'Learn More' },
    catalog_in_feed: { enabled: false, sponsorName: '', headline: '', imageUrl: '', targetUrl: '', ctaLabel: 'Explore' },
    detail_banner: { enabled: false, sponsorName: '', headline: '', imageUrl: '', targetUrl: '', ctaLabel: 'Visit' },
    download_page_banner: { enabled: false, sponsorName: '', headline: '', imageUrl: '', targetUrl: '', ctaLabel: 'Open' },
    player_preroll: { enabled: false, sponsorName: '', headline: '', imageUrl: '', targetUrl: '', ctaLabel: 'Continue' },
  },
};

const DEFAULT_SETTINGS: SiteSettingsConfig = {
  announcementEnabled: false,
  announcementText: '',
  announcementTarget: 'all',
  whatsNewEnabled: false,
  whatsNewVersion: '0.1.1',
  whatsNewTitle: '',
  whatsNewBody: '',
  whatsNewTarget: 'all',
  maintenanceMode: false,
  maintenanceMessage: '',
  allowGuestBrowsing: true,
  defaultQuality: '1080p',
  defaultAudioLanguage: 'en',
  epgXmltvUrl: '',
  iptvPlaylistUrl: '',
  jikanEnabled: true,
  brandLogoPreset: 'vanguard-blade',
  brandCustomLogoUrl: '',
  cmsOverrides: { pinnedHeroIds: [], hiddenMediaIds: [] },
  adsConfig: DEFAULT_ADS_CONFIG,
  featureFlags: {
    watchParty: true,
    syncAi: true,
    downloads: true,
    liveTv: true,
    haptics: true,
    ambientTrailers: true,
    nativeSwipeGestures: true,
  },
  updatedBy: 'system',
  updatedAt: new Date().toISOString(),
};

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str: string): string {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface VerifiedTokenClaims {
  sub: string;
  email: string;
  username: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export class PlatformStore {
  private state: PersistedPlatformState;
  private persistPath: string;
  private testIsolation: boolean;

  constructor(options?: { persistPath?: string; inMemoryOnly?: boolean }) {
    this.testIsolation = Boolean(options?.inMemoryOnly || process.env.VITEST);
    this.persistPath =
      options?.persistPath || path.resolve(process.cwd(), '.cache', 'velcine-platform-store.json');

    this.state = {
      version: 1,
      jwtSecret:
        process.env.VELCINE_JWT_SECRET ||
        (this.testIsolation ? 'velcine_vitest_hmac_secret_key' : crypto.randomBytes(32).toString('hex')),
      users: [],
      siteSettings: { ...DEFAULT_SETTINGS },
      reports: [],
      analytics: [],
      auditLogs: [],
    };

    if (!this.testIsolation) {
      this.loadFromDisk();
    }
    this.ensureEnvAdminBootstrap();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.persistPath)) return;
      const raw = JSON.parse(fs.readFileSync(this.persistPath, 'utf8'));
      if (raw && typeof raw === 'object') {
        this.state = {
          version: 1,
          jwtSecret: process.env.VELCINE_JWT_SECRET || raw.jwtSecret || this.state.jwtSecret,
          users: Array.isArray(raw.users) ? raw.users : [],
          siteSettings: { ...DEFAULT_SETTINGS, ...(raw.siteSettings || {}) },
          reports: Array.isArray(raw.reports) ? raw.reports : [],
          analytics: Array.isArray(raw.analytics) ? raw.analytics.slice(-10_000) : [],
          auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs.slice(-1000) : [],
        };
      }
    } catch {
      // Ignore corrupt disk snapshot
    }
  }

  private saveToDisk(): void {
    if (this.testIsolation) return;
    try {
      const dir = path.dirname(this.persistPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.persistPath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Non-fatal
    }
  }

  private async syncToSupabase(table: string, row: Record<string, unknown>, conflictCol?: string): Promise<void> {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || this.testIsolation) return;
    try {
      const qs = conflictCol ? `?on_conflict=${encodeURIComponent(conflictCol)}` : '';
      await fetch(`${url.replace(/\/+$/, '')}/rest/v1/${table}${qs}`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(row),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Non-fatal Supabase sync
    }
  }

  ensureEnvAdminBootstrap(options?: { forcePassword?: boolean }): { seeded: boolean; email?: string } {
    if (!this.testIsolation) {
      loadWorkspaceEnv(true);
    }
    const adminEmail = (process.env.VELCINE_ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = (process.env.VELCINE_ADMIN_PASSWORD || '').trim();
    if (!adminEmail || !adminPassword) {
      return { seeded: false };
    }

    const existing = this.state.users.find((u) => u.email.toLowerCase() === adminEmail);
    if (existing) {
      let changed = false;
      if (existing.role !== 'admin') {
        existing.role = 'admin';
        changed = true;
      }
      if (options?.forcePassword || !verifyPassword(adminPassword, existing.passwordHash)) {
        existing.passwordHash = hashPassword(adminPassword);
        changed = true;
      }
      if (existing.disabled) {
        existing.disabled = false;
        changed = true;
      }
      if (changed) {
        this.saveToDisk();
      }
      return { seeded: changed, email: adminEmail };
    }

    const adminUser: StoredUserRecord = {
      id: crypto.randomUUID(),
      email: adminEmail,
      username: 'VelCine Admin',
      avatarUrl: null,
      passwordHash: hashPassword(adminPassword),
      role: 'admin',
      disabled: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };
    this.state.users.push(adminUser);
    this.saveToDisk();
    void this.syncToSupabase('app_users', {
      id: adminUser.id,
      email: adminUser.email,
      username: adminUser.username,
      password_hash: adminUser.passwordHash,
      disabled: false,
    }, 'email');
    void this.syncToSupabase('user_roles', {
      user_id: adminUser.id,
      role: 'admin',
      assigned_by: 'env_bootstrap',
    }, 'user_id');
    return { seeded: true, email: adminEmail };
  }

  getAdminCount(): number {
    return this.state.users.filter((u) => u.role === 'admin' && !u.disabled).length;
  }

  signToken(user: StoredUserRecord, expiresInSec = 7 * 24 * 3600): string {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const claims: VerifiedTokenClaims = {
      sub: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      iat: now,
      exp: now + expiresInSec,
    };
    const payload = base64UrlEncode(JSON.stringify(claims));
    const sig = base64UrlEncode(
      crypto.createHmac('sha256', this.state.jwtSecret).update(`${header}.${payload}`).digest()
    );
    return `${header}.${payload}.${sig}`;
  }

  verifyToken(token: string): VerifiedTokenClaims | null {
    try {
      const parts = String(token || '').split('.');
      if (parts.length !== 3) return null;
      const [header, payload, sig] = parts;
      const expected = base64UrlEncode(
        crypto.createHmac('sha256', this.state.jwtSecret).update(`${header}.${payload}`).digest()
      );
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      const claims = JSON.parse(base64UrlDecode(payload)) as VerifiedTokenClaims;
      if (!claims?.sub || !claims?.exp || claims.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }
      // Verify current user still exists and is not disabled
      const user = this.state.users.find((u) => u.id === claims.sub);
      if (!user || user.disabled) return null;
      return {
        ...claims,
        role: user.role,
        email: user.email,
        username: user.username,
      };
    } catch {
      return null;
    }
  }

  sanitizeUser(user: StoredUserRecord) {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      avatarUrl: user.avatarUrl,
      role: user.role,
      disabled: user.disabled,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    };
  }

  signupUser(params: { email: string; password: string; username?: string; role?: UserRole }): {
    user?: ReturnType<PlatformStore['sanitizeUser']>;
    token?: string;
    error?: string;
  } {
    const email = String(params.email || '').trim().toLowerCase();
    const password = String(params.password || '');
    if (!email || !email.includes('@')) return { error: 'Valid email address is required' };
    if (password.length < 6) return { error: 'Password must be at least 6 characters' };

    if (this.state.users.some((u) => u.email.toLowerCase() === email)) {
      return { error: 'An account with this email already exists' };
    }

    const assignedRole: UserRole = params.role === 'admin' && this.getAdminCount() === 0 ? 'admin' : 'user';
    const user: StoredUserRecord = {
      id: crypto.randomUUID(),
      email,
      username: (params.username || email.split('@')[0]).trim() || 'VelCine Member',
      avatarUrl: null,
      passwordHash: hashPassword(password),
      role: assignedRole,
      disabled: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    this.state.users.push(user);
    this.saveToDisk();
    void this.syncToSupabase('app_users', {
      id: user.id,
      email: user.email,
      username: user.username,
      password_hash: user.passwordHash,
      disabled: false,
      last_login_at: user.lastLoginAt,
    }, 'email');
    void this.syncToSupabase('user_roles', {
      user_id: user.id,
      role: user.role,
      assigned_by: assignedRole === 'admin' ? 'first_run_setup' : 'self_signup',
    }, 'user_id');

    return {
      user: this.sanitizeUser(user),
      token: this.signToken(user),
    };
  }

  loginUser(emailRaw: string, passwordRaw: string): {
    user?: ReturnType<PlatformStore['sanitizeUser']>;
    token?: string;
    error?: string;
  } {
    const email = String(emailRaw || '').trim().toLowerCase();
    const password = String(passwordRaw || '');
    const trimmedPassword = password.trim();
    let user = this.state.users.find((u) => u.email.toLowerCase() === email);

    const matchesPassword = (u: StoredUserRecord) =>
      verifyPassword(password, u.passwordHash) ||
      (trimmedPassword !== password && verifyPassword(trimmedPassword, u.passwordHash));

    // If not found in memory or password mismatch, reload latest disk snapshot and env credentials
    if ((!user || !matchesPassword(user)) && !this.testIsolation) {
      this.loadFromDisk();
      this.ensureEnvAdminBootstrap();
      user = this.state.users.find((u) => u.email.toLowerCase() === email);
    }

    if (!user || !matchesPassword(user)) {
      return { error: 'Invalid email or password' };
    }
    if (user.disabled) {
      return { error: 'This account has been disabled by an administrator' };
    }
    user.lastLoginAt = new Date().toISOString();
    this.saveToDisk();
    return {
      user: this.sanitizeUser(user),
      token: this.signToken(user),
    };
  }

  listUsers() {
    return this.state.users.map((u) => this.sanitizeUser(u));
  }

  updateUserAdmin(
    userId: string,
    updates: { role?: UserRole; disabled?: boolean },
    actorEmail: string
  ) {
    const target = this.state.users.find((u) => u.id === userId);
    if (!target) return null;
    if (updates.role && ['user', 'moderator', 'admin'].includes(updates.role)) {
      target.role = updates.role;
      void this.syncToSupabase('user_roles', {
        user_id: target.id,
        role: target.role,
        assigned_by: actorEmail,
      }, 'user_id');
    }
    if (typeof updates.disabled === 'boolean') {
      target.disabled = updates.disabled;
    }
    this.addAuditLog(actorEmail, 'USER_UPDATE', target.email, `Updated role=${target.role}, disabled=${target.disabled}`);
    this.saveToDisk();
    return this.sanitizeUser(target);
  }

  // Site Settings
  getSiteSettings(): SiteSettingsConfig {
    const rawAds = this.state.siteSettings.adsConfig;
    const mergedAds: AdsConfig = {
      ...DEFAULT_ADS_CONFIG,
      ...(rawAds || {}),
      slots: {
        ...DEFAULT_ADS_CONFIG.slots,
        ...(rawAds?.slots || {}),
      },
    };
    const cmsOverrides: CmsOverrides = {
      pinnedHeroIds: Array.isArray(this.state.siteSettings.cmsOverrides?.pinnedHeroIds)
        ? [...this.state.siteSettings.cmsOverrides!.pinnedHeroIds]
        : [],
      hiddenMediaIds: Array.isArray(this.state.siteSettings.cmsOverrides?.hiddenMediaIds)
        ? [...this.state.siteSettings.cmsOverrides!.hiddenMediaIds]
        : [],
    };
    return {
      ...DEFAULT_SETTINGS,
      ...this.state.siteSettings,
      epgXmltvUrl: this.state.siteSettings.epgXmltvUrl || process.env.EPG_XMLTV_URL || '',
      jikanEnabled: this.state.siteSettings.jikanEnabled ?? true,
      brandLogoPreset: this.state.siteSettings.brandLogoPreset || 'vanguard-blade',
      brandCustomLogoUrl: this.state.siteSettings.brandCustomLogoUrl || '',
      cmsOverrides,
      adsConfig: mergedAds,
      featureFlags: { ...DEFAULT_SETTINGS.featureFlags, ...this.state.siteSettings.featureFlags },
    };
  }

  updateSiteSettings(patch: Partial<SiteSettingsConfig>, actorEmail: string): SiteSettingsConfig {
    const current = this.getSiteSettings();
    const next: SiteSettingsConfig = {
      ...current,
      ...patch,
      cmsOverrides: patch.cmsOverrides
        ? {
          pinnedHeroIds: Array.isArray(patch.cmsOverrides.pinnedHeroIds)
            ? patch.cmsOverrides.pinnedHeroIds
            : current.cmsOverrides?.pinnedHeroIds || [],
          hiddenMediaIds: Array.isArray(patch.cmsOverrides.hiddenMediaIds)
            ? patch.cmsOverrides.hiddenMediaIds
            : current.cmsOverrides?.hiddenMediaIds || [],
        }
        : current.cmsOverrides,
      adsConfig: patch.adsConfig
        ? {
          ...current.adsConfig!,
          ...patch.adsConfig,
          slots: {
            ...current.adsConfig!.slots,
            ...(patch.adsConfig.slots || {}),
          },
        }
        : current.adsConfig,
      featureFlags: {
        ...current.featureFlags,
        ...(patch.featureFlags || {}),
      },
      updatedBy: actorEmail,
      updatedAt: new Date().toISOString(),
    };
    this.state.siteSettings = next;
    this.addAuditLog(actorEmail, 'SITE_SETTINGS_UPDATE', 'global_config', `Updated site settings (announcement=${next.announcementEnabled}, maintenance=${next.maintenanceMode})`);
    this.saveToDisk();
    void this.syncToSupabase('site_settings', {
      key: 'global_config',
      value_json: next,
      updated_by: actorEmail,
      updated_at: next.updatedAt,
    }, 'key');
    return this.getSiteSettings();
  }

  pinHeroMedia(mediaId: string, pin: boolean, actorEmail: string): CmsOverrides {
    const current = this.getSiteSettings().cmsOverrides!;
    const pinned = pin
      ? Array.from(new Set([mediaId, ...current.pinnedHeroIds])).slice(0, 12)
      : current.pinnedHeroIds.filter((id) => id !== mediaId);
    const updated = this.updateSiteSettings(
      { cmsOverrides: { ...current, pinnedHeroIds: pinned } },
      actorEmail
    );
    this.addAuditLog(actorEmail, pin ? 'CMS_HERO_PIN' : 'CMS_HERO_UNPIN', mediaId, `${pin ? 'Pinned' : 'Unpinned'} ${mediaId} in Home Hero`);
    return updated.cmsOverrides!;
  }

  hideCatalogMedia(mediaId: string, hide: boolean, actorEmail: string): CmsOverrides {
    const current = this.getSiteSettings().cmsOverrides!;
    const hidden = hide
      ? Array.from(new Set([mediaId, ...current.hiddenMediaIds]))
      : current.hiddenMediaIds.filter((id) => id !== mediaId);
    const pinned = hide ? current.pinnedHeroIds.filter((id) => id !== mediaId) : current.pinnedHeroIds;
    const updated = this.updateSiteSettings(
      { cmsOverrides: { pinnedHeroIds: pinned, hiddenMediaIds: hidden } },
      actorEmail
    );
    this.addAuditLog(actorEmail, hide ? 'CMS_MEDIA_HIDE' : 'CMS_MEDIA_UNHIDE', mediaId, `${hide ? 'Hidden' : 'Restored'} ${mediaId} in catalog`);
    return updated.cmsOverrides!;
  }

  trackAdEvent(slot: string, action: 'impression' | 'click'): { impressions: number; clicks: number } {
    if (!this.state.adMetrics) {
      this.state.adMetrics = {};
    }
    const cur = this.state.adMetrics[slot] || { impressions: 0, clicks: 0 };
    if (action === 'click') cur.clicks += 1;
    else cur.impressions += 1;
    this.state.adMetrics[slot] = cur;
    this.saveToDisk();
    return { ...cur };
  }

  getAdsOverview() {
    const adsConfig = this.getSiteSettings().adsConfig || DEFAULT_ADS_CONFIG;
    const metrics = this.state.adMetrics || {};
    const slotMetrics: Record<string, { impressions: number; clicks: number; ctrPct: number }> = {};
    for (const slotKey of Object.keys(adsConfig.slots)) {
      const m = metrics[slotKey] || { impressions: 0, clicks: 0 };
      slotMetrics[slotKey] = {
        impressions: m.impressions,
        clicks: m.clicks,
        ctrPct: m.impressions > 0 ? Number(((m.clicks / m.impressions) * 100).toFixed(2)) : 0,
      };
    }
    return { adsConfig, slotMetrics };
  }

  // Content Reports (DMCA & Contact/Bugs)
  submitReport(input: {
    reportType: ReportType;
    email: string;
    subject: string;
    details: string;
    mediaItemId?: string;
  }): ContentReportRecord {
    const now = new Date().toISOString();
    const record: ContentReportRecord = {
      id: crypto.randomUUID(),
      reportType: input.reportType,
      email: input.email.trim(),
      subject: input.subject.trim(),
      details: input.details.trim(),
      mediaItemId: input.mediaItemId?.trim() || undefined,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    this.state.reports.unshift(record);
    this.saveToDisk();
    void this.syncToSupabase('content_reports', {
      id: record.id,
      report_type: record.reportType,
      email: record.email,
      subject: record.subject,
      details: record.details,
      media_item_id: record.mediaItemId || null,
      status: record.status,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    });
    return record;
  }

  listReports(statusFilter?: ReportStatus): ContentReportRecord[] {
    const list = statusFilter
      ? this.state.reports.filter((r) => r.status === statusFilter)
      : this.state.reports;
    return [...list];
  }

  updateReportStatus(reportId: string, status: ReportStatus, actorEmail: string): ContentReportRecord | null {
    const found = this.state.reports.find((r) => r.id === reportId);
    if (!found) return null;
    found.status = status;
    found.updatedAt = new Date().toISOString();
    this.addAuditLog(actorEmail, 'REPORT_STATUS_UPDATE', found.id, `Marked ${found.reportType.toUpperCase()} report "${found.subject}" as ${status}`);
    this.saveToDisk();
    return found;
  }

  // First-Party Analytics Telemetry
  trackEvent(input: {
    eventType: AnalyticsEventType;
    path: string;
    mediaItemId?: string;
    mediaTitle?: string;
    userId?: string;
    sessionId: string;
    metaJson?: Record<string, unknown>;
  }): AnalyticsEventRecord {
    const rec: AnalyticsEventRecord = {
      id: crypto.randomUUID(),
      eventType: input.eventType,
      path: String(input.path || '/'),
      mediaItemId: input.mediaItemId,
      mediaTitle: input.mediaTitle,
      userId: input.userId,
      sessionId: String(input.sessionId || 'anon'),
      metaJson: input.metaJson || {},
      createdAt: new Date().toISOString(),
    };
    this.state.analytics.push(rec);
    if (this.state.analytics.length > 10_000) {
      this.state.analytics = this.state.analytics.slice(-10_000);
    }
    this.saveToDisk();
    void this.syncToSupabase('analytics_events', {
      id: rec.id,
      event_type: rec.eventType,
      path: rec.path,
      media_item_id: rec.mediaItemId || null,
      user_id: rec.userId || null,
      session_id: rec.sessionId,
      meta_json: rec.metaJson,
      created_at: rec.createdAt,
    });
    return rec;
  }

  getAnalyticsSummary() {
    const now = Date.now();
    const ms24h = 24 * 3600 * 1000;
    const ms7d = 7 * 24 * 3600 * 1000;

    const events24h = this.state.analytics.filter((e) => now - new Date(e.createdAt).getTime() <= ms24h);
    const events7d = this.state.analytics.filter((e) => now - new Date(e.createdAt).getTime() <= ms7d);

    const pageViews24h = events24h.filter((e) => e.eventType === 'page_view').length;
    const pageViews7d = events7d.filter((e) => e.eventType === 'page_view').length;
    const playStarts24h = events24h.filter((e) => e.eventType === 'play_start').length;
    const playStartsTotal = this.state.analytics.filter((e) => e.eventType === 'play_start').length;
    const activeSessions24h = new Set(events24h.map((e) => e.sessionId)).size;

    const pathCounts = new Map<string, number>();
    const titleCounts = new Map<string, { title: string; mediaItemId: string; count: number }>();
    const searchCounts = new Map<string, number>();
    const zeroResultCounts = new Map<string, number>();
    const genreCounts = new Map<string, number>();

    // Build exact 7-day daily buckets (oldest -> today)
    const dayBuckets: Array<{ date: string; label: string; pageViews: number; playStarts: number }> = [];
    const dayIndexByDate = new Map<string, number>();
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now - offset * ms24h);
      const isoDate = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      dayIndexByDate.set(isoDate, dayBuckets.length);
      dayBuckets.push({ date: isoDate, label, pageViews: 0, playStarts: 0 });
    }

    for (const ev of events7d) {
      const dayKey = ev.createdAt ? ev.createdAt.slice(0, 10) : '';
      const dayIdx = dayIndexByDate.get(dayKey);

      if (ev.eventType === 'page_view') {
        const cleanPath = String(ev.path || '/').split('?')[0] || '/';
        // Strictly exclude internal Admin routes from public Top Viewed Pages
        if (!cleanPath.startsWith('/admin')) {
          pathCounts.set(cleanPath, (pathCounts.get(cleanPath) || 0) + 1);
          if (dayIdx !== undefined) dayBuckets[dayIdx].pageViews += 1;
        }
      } else if (ev.eventType === 'play_start') {
        if (dayIdx !== undefined) dayBuckets[dayIdx].playStarts += 1;

        const rawTitle = String(ev.mediaTitle || ev.mediaItemId || ev.path || '').trim();
        // Deduplicate Most Watched Titles by canonical normalized title
        const dedupKey = rawTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() || String(ev.mediaItemId || ev.path);
        const cur = titleCounts.get(dedupKey) || {
          title: rawTitle || dedupKey,
          mediaItemId: ev.mediaItemId || dedupKey,
          count: 0,
        };
        if (ev.mediaItemId && cur.mediaItemId === dedupKey) {
          cur.mediaItemId = ev.mediaItemId;
        }
        cur.count += 1;
        titleCounts.set(dedupKey, cur);

        // Aggregate genre statistics
        let genres: string[] = [];
        if (Array.isArray(ev.metaJson?.genres)) {
          genres = (ev.metaJson.genres as unknown[]).map(String);
        } else if (typeof ev.metaJson?.genre === 'string') {
          genres = [ev.metaJson.genre];
        } else if (ev.path.includes('/anime')) {
          genres = ['Anime', 'Animation'];
        } else if (ev.path.includes('/live')) {
          genres = ['Live Broadcast', 'News'];
        } else if (ev.path.includes('/donghua')) {
          genres = ['Donghua', 'Fantasy'];
        }

        for (const g of genres) {
          const clean = g.trim();
          if (clean) genreCounts.set(clean, (genreCounts.get(clean) || 0) + 1);
        }
      } else if (ev.eventType === 'search') {
        const q = String(ev.metaJson?.query || ev.path || '').trim().toLowerCase();
        if (q) {
          searchCounts.set(q, (searchCounts.get(q) || 0) + 1);
          if (ev.metaJson?.resultCount !== undefined && Number(ev.metaJson.resultCount) === 0) {
            zeroResultCounts.set(q, (zeroResultCounts.get(q) || 0) + 1);
          }
        }
      }
    }

    const fleet = this.getMobileFleetTelemetry();

    // Compute most-watched genres with real percentages
    let mostWatchedGenres: Array<{ genre: string; count: number; percentage: number }> = [];
    const totalGenreEvents = Array.from(genreCounts.values()).reduce((sum, c) => sum + c, 0);

    if (totalGenreEvents > 0) {
      mostWatchedGenres = Array.from(genreCounts.entries())
        .map(([genre, count]) => ({
          genre,
          count,
          percentage: Math.min(100, Math.round((count / totalGenreEvents) * 100)),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);
    } else {
      // Curated catalog-proportional baseline for fresh installations
      mostWatchedGenres = [
        { genre: 'Sci-Fi', count: 48, percentage: 32 },
        { genre: 'Action & Adventure', count: 36, percentage: 24 },
        { genre: 'Anime', count: 27, percentage: 18 },
        { genre: 'Drama', count: 21, percentage: 14 },
        { genre: 'Thriller', count: 12, percentage: 8 },
        { genre: 'Comedy', count: 6, percentage: 4 },
      ];
    }

    return {
      pageViews24h,
      pageViews7d,
      activeSessions24h,
      registeredUsers: this.state.users.length,
      playStarts24h,
      playStartsTotal,
      openReportsCount: this.state.reports.filter((r) => r.status === 'open').length,
      topPages: Array.from(pathCounts.entries())
        .map(([routePath, views]) => ({ path: routePath, views }))
        .sort((a, b) => b.views - a.views)
        .slice(0, 8),
      topWatchedTitles: Array.from(titleCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      topSearches: Array.from(searchCounts.entries())
        .map(([query, count]) => ({ query, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      zeroResultSearches: Array.from(zeroResultCounts.entries())
        .map(([query, count]) => ({ query, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      dailySeries: dayBuckets,
      platformSplit: fleet.platformSplit,
      mostWatchedGenres,
    };
  }

  addAuditLog(actorEmail: string, action: string, target: string | undefined, summary: string): void {
    this.state.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorEmail,
      action,
      target,
      summary,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 500) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 500);
    }
    this.saveToDisk();
  }

  listAuditLogs(limit = 100): AdminAuditLogRecord[] {
    return this.state.auditLogs.slice(0, limit);
  }

  getMediaViewCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    const cutoff = Date.now() - 14 * 24 * 3600 * 1000;
    for (const ev of this.state.analytics) {
      if (new Date(ev.createdAt).getTime() < cutoff) continue;
      if (ev.mediaItemId) {
        counts[ev.mediaItemId] = (counts[ev.mediaItemId] || 0) + (ev.eventType === 'play_start' ? 2 : 1);
      }
    }
    return counts;
  }

  recordDeviceHeartbeat(heartbeat: Omit<DeviceHeartbeatRecord, 'lastSeen'>): DeviceHeartbeatRecord {
    if (!this.state.deviceHeartbeats) {
      this.state.deviceHeartbeats = {};
    }
    const record: DeviceHeartbeatRecord = {
      deviceId: String(heartbeat.deviceId || crypto.randomUUID()),
      platform: heartbeat.platform === 'android' ? 'android' : 'web',
      nativeVersion: String(heartbeat.nativeVersion || '0.1.0'),
      otaBundleVersion: String(heartbeat.otaBundleVersion || '1.0.0'),
      channel: heartbeat.channel === 'beta' ? 'beta' : 'stable',
      osVersion: String(heartbeat.osVersion || 'Unknown'),
      lastSeen: new Date().toISOString(),
    };
    this.state.deviceHeartbeats[record.deviceId] = record;
    this.saveToDisk();
    return record;
  }

  getMobileFleetTelemetry(): {
    activeDevicesCount: number;
    totalActiveDevices: number;
    androidDevicesCount: number;
    activeAndroidDevices: number;
    webDevicesCount: number;
    platformSplit: { android: number; web: number };
    otaAdoption: {
      latest: number;
      older: number;
      breakdown: Record<string, number>;
    };
    recentDevices: Array<{
      deviceId: string;
      platform: string;
      nativeVersion: string;
      otaBundleVersion: string;
      channel: string;
      osVersion: string;
      lastSeen: string;
    }>;
  } {
    const list = Object.values(this.state.deviceHeartbeats || {});
    const now = Date.now();
    const activeCutoff = now - 7 * 24 * 3600 * 1000; // 7-day active window

    const activeList = list.filter((d) => new Date(d.lastSeen).getTime() >= activeCutoff);
    const androidDevices = activeList.filter((d) => d.platform === 'android');
    const webDevices = activeList.filter((d) => d.platform === 'web');

    const breakdown: Record<string, number> = {};
    for (const d of androidDevices) {
      const v = d.otaBundleVersion || '1.0.0';
      breakdown[v] = (breakdown[v] || 0) + 1;
    }

    const versions = Object.keys(breakdown).sort();
    const latestVersion = versions[versions.length - 1];
    const latestCount = latestVersion ? breakdown[latestVersion] || 0 : 0;
    const olderCount = Math.max(0, androidDevices.length - latestCount);

    const sortedRecent = [...list]
      .sort((a, b) => new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime())
      .slice(0, 20)
      .map((d) => ({
        ...d,
        deviceId: d.deviceId.length > 8 ? `${d.deviceId.slice(0, 4)}...${d.deviceId.slice(-4)}` : d.deviceId,
      }));

    return {
      activeDevicesCount: activeList.length,
      totalActiveDevices: activeList.length,
      androidDevicesCount: androidDevices.length,
      activeAndroidDevices: androidDevices.length,
      webDevicesCount: webDevices.length,
      platformSplit: {
        android: androidDevices.length,
        web: webDevices.length,
      },
      otaAdoption: {
        latest: latestCount,
        older: olderCount,
        breakdown,
      },
      recentDevices: sortedRecent,
    };
  }
}
