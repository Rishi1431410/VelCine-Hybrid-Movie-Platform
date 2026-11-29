import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createMovieBoxBridgeApp } from '../src/server';
import { PlatformStore } from '../src/store/platform-store';

describe('OTT Admin Console APIs: Analytics Exclusions, Search Gaps, CMS Overrides, Ads & Provider Reorder', () => {
  it('excludes /admin from Top Pages, deduplicates Most Watched Titles, tracks 0-result searches, CMS pins, Ads CTR & Provider reorder', async () => {
    const store = new PlatformStore({ inMemoryOnly: true });
    const adminSetup = store.signupUser({
      email: 'admin@ott.test',
      password: 'strong-admin-password',
      username: 'OTT Operator',
      role: 'admin',
    });
    const adminToken = adminSetup.token!;
    const userSetup = store.signupUser({
      email: 'viewer@ott.test',
      password: 'viewer-password',
      username: 'Viewer',
      role: 'user',
    });
    const userToken = userSetup.token!;

    const app = createMovieBoxBridgeApp(undefined, undefined, undefined, undefined, undefined, undefined, store);

    // 1. Track public + admin page views, duplicate play starts under different IDs, and 0-result search
    await request(app).post('/api/analytics/event').send({ type: 'page_view', path: '/admin' });
    await request(app).post('/api/analytics/event').send({ type: 'page_view', path: '/admin/login' });
    await request(app).post('/api/analytics/event').send({ type: 'page_view', path: '/movies' });
    await request(app).post('/api/analytics/event').send({
      type: 'play_start',
      path: '/watch/movie/tmdb_157336',
      mediaItemId: 'tmdb_157336',
      mediaTitle: 'Interstellar',
      metaJson: { genres: ['Sci-Fi', 'Drama'] },
    });
    await request(app).post('/api/analytics/event').send({
      type: 'play_start',
      path: '/watch/movie/157336',
      mediaItemId: '157336',
      mediaTitle: 'Interstellar',
      metaJson: { genres: ['Sci-Fi'] },
    });
    await request(app).post('/api/analytics/event').send({
      type: 'search',
      query: 'nonexistent rare film',
      resultCount: 0,
      path: '/explore',
    });

    const anRes = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(anRes.status).toBe(200);
    const analytics = anRes.body.analytics;
    const topPaths = (analytics.topPages || []).map((p: any) => p.path);
    expect(topPaths).toContain('/movies');
    expect(topPaths).not.toContain('/admin');
    expect(topPaths).not.toContain('/admin/login');

    // Interstellar must be deduped into 1 row with count = 2
    const watched = (analytics.topWatchedTitles || []).filter((t: any) => t.title === 'Interstellar');
    expect(watched).toHaveLength(1);
    expect(watched[0].count).toBe(2);

    // Zero-result search logged cleanly
    expect((analytics.zeroResultSearches || []).some((z: any) => z.query === 'nonexistent rare film')).toBe(true);
    expect(Array.isArray(analytics.dailySeries)).toBe(true);
    expect(analytics.dailySeries).toHaveLength(7);

    // 2. CMS Pin & Hide RBAC + Persistence
    expect((await request(app).post('/api/admin/cms/pin').send({ mediaId: 'tmdb_157336' })).status).toBe(401);
    expect(
      (await request(app).post('/api/admin/cms/pin').set('Authorization', `Bearer ${userToken}`).send({ mediaId: 'tmdb_157336' })).status
    ).toBe(403);
    const pinRes = await request(app)
      .post('/api/admin/cms/pin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mediaId: 'tmdb_157336', pin: true });
    expect(pinRes.status).toBe(200);
    expect(pinRes.body.cmsOverrides.pinnedHeroIds).toContain('tmdb_157336');

    const hideRes = await request(app)
      .post('/api/admin/cms/hide')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mediaId: 'tmdb_999', hide: true });
    expect(hideRes.status).toBe(200);
    expect(hideRes.body.cmsOverrides.hiddenMediaIds).toContain('tmdb_999');

    // 3. Ads Impressions, Clicks & CTR %
    await request(app).post('/api/ads/event').send({ slot: 'home_top_strip', action: 'impression' });
    await request(app).post('/api/ads/event').send({ slot: 'home_top_strip', action: 'impression' });
    await request(app).post('/api/ads/event').send({ slot: 'home_top_strip', action: 'click' });
    const adsRes = await request(app)
      .get('/api/admin/ads')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adsRes.status).toBe(200);
    expect(adsRes.body.slotMetrics.home_top_strip.impressions).toBe(2);
    expect(adsRes.body.slotMetrics.home_top_strip.clicks).toBe(1);
    expect(adsRes.body.slotMetrics.home_top_strip.ctrPct).toBe(50);

    // 4. Provider Priority Reorder
    const listRes = await request(app).get('/api/providers');
    const provIds: string[] = (listRes.body.providers || []).map((p: any) => p.id);
    if (provIds.length >= 2) {
      const reversed = [...provIds].reverse();
      const reorderRes = await request(app)
        .post('/api/providers/reorder')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderedIds: reversed });
      expect(reorderRes.status).toBe(200);
      expect(reorderRes.body.providers[0].id).toBe(reversed[0]);
    }

    // 5. OTA Adoption cleanly exposes numbers & breakdown object (never stringified [object Object])
    store.recordDeviceHeartbeat({
      deviceId: 'dev_1',
      platform: 'android',
      nativeVersion: '0.1.0',
      otaBundleVersion: '0.1.0',
      channel: 'stable',
      osVersion: 'Android 14',
    });
    const fleet = store.getMobileFleetTelemetry();
    expect(typeof fleet.otaAdoption.latest).toBe('number');
    expect(typeof fleet.otaAdoption.older).toBe('number');
    expect(fleet.otaAdoption.breakdown['0.1.0']).toBe(1);
  });
});
