import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { OtaService } from '../src/ota/ota-service';
import { createMovieBoxBridgeApp } from '../src/server';
import { ProviderRegistry } from '../src/providers/registry';
import { StreamRelayProxy } from '../src/proxy/stream-relay';
import { TheIntroDBService } from '../src/introdb/theintrodb';
import { CatalogService } from '../src/catalog/catalog-service';
import { TitleToStreamResolver } from '../src/catalog/stream-resolver';
import { MultiEngineRegistry } from '@velcine/providers';
import { PlatformStore } from '../src/store/platform-store';
import { LiveTvService } from '../src/catalog/live-service';
import { WatchPartyManager } from '../src/party/party-manager';

describe('VelCine Self-Hosted OTA Service & HTTP Contract Suite', () => {
  let otaService: OtaService;
  let app: ReturnType<typeof createMovieBoxBridgeApp>;
  let platformStore: PlatformStore;
  let adminToken: string;
  let userToken: string;

  beforeEach(() => {
    otaService = new OtaService();
    platformStore = new PlatformStore();
    const registry = new ProviderRegistry();
    const proxy = new StreamRelayProxy();
    const introDb = new TheIntroDBService();
    const catalog = new CatalogService();
    const resolver = new TitleToStreamResolver();
    const engineRegistry = new MultiEngineRegistry();
    const liveService = new LiveTvService();
    const partyManager = new WatchPartyManager();

    app = createMovieBoxBridgeApp(
      registry,
      proxy,
      introDb,
      catalog,
      resolver,
      engineRegistry,
      platformStore,
      liveService,
      partyManager,
      otaService
    );

    const admin = platformStore.signupUser({
      email: 'admin_ota@velcine.test',
      password: 'AdminPassword123!',
      username: 'OtaAdmin',
      role: 'admin',
    });
    adminToken = admin.token!;

    const user = platformStore.signupUser({
      email: 'user_ota@velcine.test',
      password: 'UserPassword123!',
      username: 'RegularUser',
      role: 'user',
    });
    userToken = user.token!;
  });

  describe('OtaService Core Logic', () => {
    it('returns valid default manifest with semver comparison', () => {
      const manifestSame = otaService.getManifest('stable', '1.0.0', 'http://127.0.0.1:8080');
      expect(manifestSame.channel).toBe('stable');
      expect(manifestSame.updateAvailable).toBe(false);

      const manifestOld = otaService.getManifest('stable', '0.9.0', 'http://127.0.0.1:8080');
      expect(manifestOld.updateAvailable).toBe(true);
      expect(manifestOld.url).toContain('/api/ota/bundles/');
      expect(manifestOld.version).toBe('1.0.0');
    });

    it('rejects path traversal attempts in bundle filenames', () => {
      expect(otaService.getBundleFilePath('../../../etc/passwd').valid).toBe(false);
      expect(otaService.getBundleFilePath('..\\..\\windows\\system32').valid).toBe(false);
      expect(otaService.getBundleFilePath('manifest.json').valid).toBe(false);
      expect(otaService.getBundleFilePath('bundle.txt').valid).toBe(false);
      expect(otaService.getBundleFilePath('/absolute/path.zip').valid).toBe(false);
    });

    it('publishes and rolls back channels correctly', () => {
      otaService.publishRelease({
        version: '1.1.0',
        channel: 'stable',
        bundleFilename: 'velcine-web-1.1.0.zip',
        sha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
        releaseNotes: 'Performance improvements',
      });

      const overview = otaService.getAdminOverview();
      expect(overview.stableLatest?.version).toBe('1.1.0');
      expect(overview.history.stable.length).toBeGreaterThanOrEqual(2);

      const rollback = otaService.rollbackChannel('stable');
      expect(rollback.success).toBe(true);
      expect(rollback.rolledBackTo?.version).toBe('1.0.0');
    });
  });

  describe('OTA HTTP Endpoints', () => {
    it('GET /api/ota/manifest returns correct payload', async () => {
      const res = await request(app)
        .get('/api/ota/manifest?channel=stable&currentVersion=0.9.0')
        .expect(200);

      expect(res.body.updateAvailable).toBe(true);
      expect(res.body.version).toBeDefined();
      expect(res.body.channel).toBe('stable');
    });

    it('GET /api/ota/bundles/:filename defends against path traversal', async () => {
      const res = await request(app)
        .get('/api/ota/bundles/..%2F..%2Fpackage.json')
        .expect(400);

      expect(res.body.error).toContain('Invalid characters in bundle filename');
    });

    it('GET /api/ota/apk/latest returns graceful 404 when APK not yet built', async () => {
      const res = await request(app)
        .get('/api/ota/apk/latest')
        .expect(404);

      expect(res.body.available).toBe(false);
      expect(res.body.message).toContain('Android APK');
      expect(res.body.buildInstructions).toBeDefined();
    });

    it('GET /api/admin/ota/overview enforces RBAC', async () => {
      await request(app).get('/api/admin/ota/overview').expect(401);
      await request(app)
        .get('/api/admin/ota/overview')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      const adminRes = await request(app)
        .get('/api/admin/ota/overview')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(adminRes.body.stableLatest).toBeDefined();
      expect(adminRes.body.history).toBeDefined();
    });

    it('POST /api/admin/ota/publish creates new release and audits action', async () => {
      const res = await request(app)
        .post('/api/admin/ota/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          version: '1.2.0',
          channel: 'beta',
          bundleFilename: 'velcine-web-1.2.0.zip',
          sha256: 'fedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321',
          releaseNotes: 'Beta testing hotfix',
        })
        .expect(201);

      expect(res.body.release.version).toBe('1.2.0');
      expect(res.body.release.channel).toBe('beta');

      // Verify audit log was recorded
      const logs = platformStore.listAuditLogs();
      const otaLog = logs.find((l) => l.action === 'OTA_RELEASE_PUBLISH');
      expect(otaLog).toBeDefined();
    });

    it('POST /api/admin/ota/rollback rolls back specified channel', async () => {
      // First publish a new version so we have at least 2 versions to roll back from
      await request(app)
        .post('/api/admin/ota/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          version: '1.0.1',
          channel: 'stable',
          bundleFilename: 'velcine-web-1.0.1.zip',
          sha256: 'fedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321',
          releaseNotes: 'Hotfix',
        })
        .expect(201);

      const res = await request(app)
        .post('/api/admin/ota/rollback')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ channel: 'stable' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.rolledBackTo?.version).toBe('1.0.0');
    });

    it('POST /api/admin/ota/settings updates rollout policy with RBAC', async () => {
      // 401 unauthenticated
      await request(app)
        .post('/api/admin/ota/settings')
        .send({ rolloutMode: 'silent', minNativeVersion: '0.2.0' })
        .expect(401);

      // 403 standard user
      await request(app)
        .post('/api/admin/ota/settings')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ rolloutMode: 'silent', minNativeVersion: '0.2.0' })
        .expect(403);

      // 200 admin
      const res = await request(app)
        .post('/api/admin/ota/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ rolloutMode: 'silent', minNativeVersion: '0.2.0' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.settings.rolloutMode).toBe('silent');
      expect(res.body.settings.minNativeVersion).toBe('0.2.0');

      // Manifest reflects new rolloutMode & minNativeVersion
      const manifest = await request(app)
        .get('/api/ota/manifest?channel=stable&currentVersion=0.9.0')
        .expect(200);
      expect(manifest.body.rolloutMode).toBe('silent');
      expect(manifest.body.minNativeVersion).toBe('0.2.0');
    });

    it('POST /api/analytics/device-heartbeat records telemetry and GET /api/admin/mobile/fleet returns fleet stats', async () => {
      // Record web client heartbeat
      await request(app)
        .post('/api/analytics/device-heartbeat')
        .send({
          deviceId: 'web_client_1',
          platform: 'web',
          nativeVersion: '0.1.0',
          otaBundleVersion: '1.0.0',
          channel: 'stable',
          osVersion: 'Chrome/131',
        })
        .expect(200);

      // Record android device heartbeat
      await request(app)
        .post('/api/analytics/device-heartbeat')
        .send({
          deviceId: 'android_device_1',
          platform: 'android',
          nativeVersion: '0.1.0',
          otaBundleVersion: '1.0.0',
          channel: 'stable',
          osVersion: 'Android 14',
        })
        .expect(200);

      // Fleet requires admin
      await request(app).get('/api/admin/mobile/fleet').expect(401);
      await request(app)
        .get('/api/admin/mobile/fleet')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      const fleetRes = await request(app)
        .get('/api/admin/mobile/fleet')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(fleetRes.body.activeAndroidDevices).toBeGreaterThanOrEqual(1);
      expect(fleetRes.body.platformSplit.android).toBeGreaterThanOrEqual(1);
      expect(fleetRes.body.platformSplit.web).toBeGreaterThanOrEqual(1);
      expect(fleetRes.body.otaAdoption.breakdown['1.0.0']).toBeGreaterThanOrEqual(1);
    });
  });
});
