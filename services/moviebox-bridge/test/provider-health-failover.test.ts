import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { MultiEngineRegistry } from '@velcine/providers';
import { createMovieBoxBridgeApp } from '../src/server';
import { PlatformStore } from '../src/store/platform-store';

describe('Video Server Registry Health & Failover', () => {
  it('fails over across incompatible/disabled providers and records runtime health', async () => {
    const registry = new MultiEngineRegistry(true);
    registry.toggleProvider('cinema-embed', false);

    const failReport = registry.reportPlaybackHealth('moviebox-rust', false, 8100, 'Timeout > 8s');
    expect(failReport?.availabilityStatus).toBe('degraded');
    expect(failReport?.failureCount).toBe(1);
    expect(registry.getFailureLogs()[0].providerId).toBe('moviebox-rust');

    const okReport = registry.reportPlaybackHealth('moviebox-rust', true, 120);
    expect(okReport?.availabilityStatus).toBe('online');
    expect(okReport?.avgLatencyMs).toBe(120);

    const compat = registry.getCompatibleProviders('movie', true);
    expect(compat.some((p) => p.metadata.id === 'cinema-embed')).toBe(false);
    expect(compat[0].metadata.id).toBe('moviebox-rust');
  });

  it('records runtime playback health via POST /api/providers/:id/report-health and reflects in GET /api/providers', async () => {
    const store = new PlatformStore({ inMemoryOnly: true });
    const app = createMovieBoxBridgeApp(undefined, undefined, undefined, undefined, undefined, undefined, store);

    const reportRes = await request(app)
      .post('/api/providers/cinema-embed/report-health')
      .send({ ok: false, latencyMs: 8200, error: 'Embed iframe timed out (>8s)' });

    expect(reportRes.status).toBe(200);
    expect(reportRes.body.health.providerId).toBe('cinema-embed');
    expect(reportRes.body.health.availabilityStatus).toBe('degraded');

    const listRes = await request(app).get('/api/providers');
    expect(listRes.status).toBe(200);
    const embedHealth = (listRes.body.health || []).find((h: any) => h.providerId === 'cinema-embed');
    expect(embedHealth?.failureCount).toBeGreaterThanOrEqual(1);
  });
});
