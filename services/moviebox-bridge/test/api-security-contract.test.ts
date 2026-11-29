import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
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

describe('VelCine Supertest API Contract, Security & RBAC Suite', () => {
  let app: ReturnType<typeof createMovieBoxBridgeApp>;
  let platformStore: PlatformStore;
  let adminToken: string;
  let userToken: string;

  beforeEach(() => {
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
      partyManager
    );

    // Bootstrap an admin user and standard user for RBAC tests
    const adminRes = platformStore.signupUser({
      email: 'admin@velcine.test',
      password: 'AdminPassword123!',
      username: 'SystemAdmin',
      role: 'admin',
    });
    adminToken = adminRes.token!;

    const userRes = platformStore.signupUser({
      email: 'member@velcine.test',
      password: 'MemberPassword123!',
      username: 'ActiveMember',
      role: 'user',
    });
    userToken = userRes.token!;
  });

  describe('1. Service Health & Status Contracts', () => {
    it('GET /api/health returns 200 with healthy status and registered providers', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('healthy');
      expect(res.body.service).toBe('moviebox-bridge');
      expect(Array.isArray(res.body.providers)).toBe(true);
      expect(res.body.providers.length).toBeGreaterThanOrEqual(1);
    });

    it('GET /api/catalog/status returns upstream availability flags', async () => {
      const res = await request(app).get('/api/catalog/status');
      expect(res.status).toBe(200);
      expect(typeof res.body.sources).toBe('object');
      expect(res.body.sources.cinemeta).toBe(true);
      expect(res.body.sources.anilist).toBe(true);
    });
  });

  describe('2. User Auth Lifecycle & Session Security', () => {
    it('GET /api/auth/me returns authenticated: false when no token provided', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(200);
      expect(res.body.authenticated).toBe(false);
      expect(res.body.user).toBeNull();
      expect(res.body.adminExists).toBe(true);
    });

    it('POST /api/auth/signup registers a new user with valid credentials', async () => {
      const res = await request(app).post('/api/auth/signup').send({
        email: 'newuser@velcine.test',
        password: 'SecurePassword123!',
        username: 'NewExplorer',
      });
      expect(res.status).toBe(201);
      expect(res.body.user).toBeDefined();
      expect(res.body.user.email).toBe('newuser@velcine.test');
      expect(res.body.user.role).toBe('user');
      expect(res.body.token).toBeDefined();
      expect(res.headers['set-cookie']).toBeDefined();
      expect(res.headers['set-cookie'][0]).toContain('velcine_token=');
    });

    it('POST /api/auth/signup rejects duplicate email registration', async () => {
      const res = await request(app).post('/api/auth/signup').send({
        email: 'member@velcine.test',
        password: 'Password123!',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('already exists');
    });

    it('POST /api/auth/login authenticates registered user and issues valid token', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'member@velcine.test',
        password: 'MemberPassword123!',
      });
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('member@velcine.test');
      expect(res.body.token).toBeDefined();
    });

    it('POST /api/auth/login rejects incorrect password with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'member@velcine.test',
        password: 'WrongPassword!',
      });
      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('GET /api/auth/me verifies user session with Bearer token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${userToken}`);
      expect(res.status).toBe(200);
      expect(res.body.authenticated).toBe(true);
      expect(res.body.user.email).toBe('member@velcine.test');
      expect(res.body.user.role).toBe('user');
    });

    it('POST /api/auth/logout clears session cookie', async () => {
      const res = await request(app).post('/api/auth/logout');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.headers['set-cookie'][0]).toContain('Max-Age=0');
    });
  });

  describe('3. Admin RBAC & Route Access Control', () => {
    it('rejects unauthenticated requests to /api/admin/settings with 401', async () => {
      const res = await request(app).get('/api/admin/settings');
      expect(res.status).toBe(401);
      expect(res.body.error).toContain('Administrator authentication required');
    });

    it('rejects regular non-admin user requests to /api/admin/settings with 403', async () => {
      const res = await request(app)
        .get('/api/admin/settings')
        .set('Authorization', `Bearer ${userToken}`);
      expect(res.status).toBe(403);
      expect(res.body.error).toContain('Forbidden');
    });

    it('allows verified admin requests to /api/admin/settings with 200', async () => {
      const res = await request(app)
        .get('/api/admin/settings')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.settings).toBeDefined();
      expect(typeof res.body.settings.maintenanceMode).toBe('boolean');
    });

    it('allows admin to update site settings with audit logging', async () => {
      const res = await request(app)
        .patch('/api/admin/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ bannerText: 'Scheduled Maintenance at Midnight' });
      expect(res.status).toBe(200);
      expect(res.body.settings.bannerText).toBe('Scheduled Maintenance at Midnight');

      // Verify audit log captured
      const logsRes = await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(logsRes.status).toBe(200);
      expect(Array.isArray(logsRes.body.logs)).toBe(true);
      expect(logsRes.body.logs.some((l: any) => l.action === 'SITE_SETTINGS_UPDATE')).toBe(true);
    });

    it('allows admin to access platform analytics with audience genre insights', async () => {
      const res = await request(app)
        .get('/api/admin/analytics')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.analytics).toBeDefined();
      expect(typeof res.body.analytics.pageViews24h).toBe('number');
      expect(typeof res.body.analytics.activeSessions24h).toBe('number');
      expect(Array.isArray(res.body.analytics.mostWatchedGenres)).toBe(true);
      expect(res.body.analytics.mostWatchedGenres.length).toBeGreaterThan(0);
      const topGenre = res.body.analytics.mostWatchedGenres[0];
      expect(topGenre.genre).toBeDefined();
      expect(typeof topGenre.percentage).toBe('number');
    });
  });

  describe('4. SSRF & Network Boundary Defense', () => {
    it('blocks loopback IP 127.0.0.1 in /api/proxy/manifest', async () => {
      const res = await request(app).get('/api/proxy/manifest?url=http://127.0.0.1:8080/api/admin/settings');
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Blocked by SSRF guard');
    });

    it('blocks localhost in /api/proxy/manifest', async () => {
      const res = await request(app).get('/api/proxy/manifest?url=http://localhost:5173/admin');
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Blocked by SSRF guard');
    });

    it('blocks AWS/GCP cloud metadata IP 169.254.169.254 in /api/proxy/manifest', async () => {
      const res = await request(app).get('/api/proxy/manifest?url=http://169.254.169.254/latest/meta-data/');
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Blocked by SSRF guard');
    });

    it('blocks private 10.0.0.0/8 and 192.168.0.0/16 ranges in /api/proxy/manifest', async () => {
      const res10 = await request(app).get('/api/proxy/manifest?url=http://10.1.2.3:8080/manifest.m3u8');
      expect(res10.status).toBe(400);
      expect(res10.body.error).toContain('Blocked by SSRF guard');

      const res192 = await request(app).get('/api/proxy/manifest?url=http://192.168.1.100/stream.m3u8');
      expect(res192.status).toBe(400);
      expect(res192.body.error).toContain('Blocked by SSRF guard');
    });

    it('blocks loopback in /api/proxy/subtitle', async () => {
      const res = await request(app).get('/api/proxy/subtitle?url=http://127.0.0.1:3000/sub.srt');
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Blocked by SSRF guard');
    });

    it('blocks non-HTTP protocols (e.g. ftp://, file://) in /api/proxy/subtitle', async () => {
      const res = await request(app).get('/api/proxy/subtitle?url=file:///etc/passwd');
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Blocked by SSRF guard');
    });
  });

  describe('5. Input Sanitization & Boundary Validation', () => {
    it('POST /api/reports/contact rejects submissions without valid email', async () => {
      const res = await request(app).post('/api/reports/contact').send({
        email: 'invalid-email',
        subject: 'Bug report',
        details: 'Something is broken',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Valid email');
    });

    it('POST /api/reports/contact accepts valid submission and creates record', async () => {
      const res = await request(app).post('/api/reports/contact').send({
        email: 'viewer@velcine.test',
        subject: 'Feature request',
        details: 'Please add more 4K options',
      });
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.report.id).toBeDefined();
    });

    it('POST /api/parties rejects creation without title or roomCode', async () => {
      const res = await request(app).post('/api/parties').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it('POST /api/parties successfully creates a live watch party room', async () => {
      const res = await request(app).post('/api/parties').send({
        roomCode: 'TEST-ROOM-123',
        movieTitle: 'Interstellar',
        hostName: 'TestHost',
      });
      expect(res.status).toBe(201);
      expect(res.body.party.roomCode).toBe('TEST-ROOM-123');
      expect(res.body.party.movieTitle).toBe('Interstellar');
    });

    it('GET /api/catalog/resolve-id rejects requests without title or imdbId', async () => {
      const res = await request(app).get('/api/catalog/resolve-id');
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('title or imdbId is required');
    });

    it('POST /api/analytics/track rejects invalid eventType', async () => {
      const res = await request(app).post('/api/analytics/track').send({
        eventType: 'unsupported_event_type',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid eventType');
    });
  });
});
