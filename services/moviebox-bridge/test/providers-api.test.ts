import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createMovieBoxBridgeApp } from '../src/server';
import { PlatformStore } from '../src/store/platform-store';

describe('Multi-Engine Providers, Watch Parties & Admin RBAC REST API', () => {
  it('enforces RBAC on /api/admin/* & provider mutations, allows admin template updates, and keeps 0 fake Watch Parties', async () => {
    const store = new PlatformStore({ inMemoryOnly: true });
    const adminSetup = store.signupUser({
      email: 'admin@velcine.test',
      password: 'admin-strong-password',
      username: 'Test Admin',
      role: 'admin',
    });
    const adminToken = adminSetup.token!;
    const memberSetup = store.signupUser({
      email: 'member@velcine.test',
      password: 'member-password',
      username: 'Normal Member',
      role: 'user',
    });
    const memberToken = memberSetup.token!;

    const app = createMovieBoxBridgeApp(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      store
    );

    // 0. RBAC Security Gate: unauthenticated -> 401, normal user -> 403
    expect((await request(app).get('/api/admin/analytics')).status).toBe(401);
    expect(
      (await request(app).get('/api/admin/analytics').set('Authorization', `Bearer ${memberToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/admin/analytics').set('Authorization', `Bearer ${adminToken}`)).status
    ).toBe(200);

    // 1. Zero hardcoded dummy watch parties
    const partiesInitial = await request(app).get('/api/parties');
    expect(partiesInitial.status).toBe(200);
    expect(partiesInitial.body.parties).toEqual([]);

    // 2. Host a live watch party and verify admin can terminate it
    const createdParty = await request(app)
      .post('/api/parties')
      .send({ roomCode: 'LIVE-1', hostName: 'Tester', movieTitle: 'Interstellar', mediaId: 'tt0816692' });
    expect(createdParty.status).toBe(201);

    const partiesAfterHost = await request(app).get('/api/parties');
    expect(partiesAfterHost.body.parties).toHaveLength(1);

    const deletedParty = await request(app)
      .delete(`/api/parties/${createdParty.body.party.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deletedParty.status).toBe(200);
    expect(deletedParty.body.parties).toEqual([]);

    // 3. List registered multi-engine playback providers
    const provResp = await request(app).get('/api/providers');
    expect(provResp.status).toBe(200);
    const ids = provResp.body.providers.map((p: any) => p.id);
    expect(ids).toContain('cinema-embed');
    expect(ids).toContain('moviebox-rust');
    expect(ids).toContain('stremio-addon');
    expect(ids).toContain('direct-hls-dash');
    expect(ids).toContain('jellyfin-server');

    // 4. Update CinemaEmbed URL template via Admin API (401 without admin token, 200 with admin token)
    expect(
      (await request(app).patch('/api/providers/cinema-embed').send({ config: { movieTemplate: '/v2/movie/{tmdbId}' } })).status
    ).toBe(401);

    const patchResp = await request(app)
      .patch('/api/providers/cinema-embed')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ config: { movieTemplate: '/v2/movie/{tmdbId}' } });
    expect(patchResp.status).toBe(200);
    expect(patchResp.body.provider.config.movieTemplate).toBe('/v2/movie/{tmdbId}');
  });
});
