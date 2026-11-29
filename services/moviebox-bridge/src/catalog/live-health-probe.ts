import { z } from 'zod';

export type LiveHealthStatus = 'unknown' | 'healthy' | 'degraded' | 'dead';

export interface LiveStreamProbeResult {
  streamId: string;
  status: LiveHealthStatus;
  browserCompatible: boolean;
  consecutiveFailures: number;
  latencyMs: number | null;
  checkedAt: string;
  error?: string | null;
}

const PlaylistCheckSchema = z.object({
  ok: z.boolean(),
  statusCode: z.number(),
  isPlaylist: z.boolean(),
  hasCors: z.boolean(),
  isHttps: z.boolean(),
});

/**
 * Validates whether a live HLS/IPTV stream endpoint responds cleanly within 4s,
 * carries #EXTM3U (for playlists) and exposes HTTPS + CORS headers required by browsers.
 * Non-CORS / plain HTTP streams are cleanly flagged `browserCompatible: false` so UI
 * renders "Best on Android App" instead of silently failing or hiding the channel.
 */
export async function probeLiveStream(
  streamId: string,
  streamUrl: string,
  prevFailures = 0,
  timeoutMs = 4000
): Promise<LiveStreamProbeResult> {
  const checkedAt = new Date().toISOString();
  const isHttps = streamUrl.trim().toLowerCase().startsWith('https://');
  const started = Date.now();

  try {
    const resp = await fetch(streamUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'VelCine/1.0 LiveHealthProbe',
        Range: 'bytes=0-4095',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    const latencyMs = Date.now() - started;
    const statusCode = resp.status;
    const acao = (resp.headers.get('access-control-allow-origin') || '').trim();
    const hasCors = Boolean(acao === '*' || acao.length > 0);
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();

    const bodySnippet = await resp
      .text()
      .then((t) => t.slice(0, 512))
      .catch(() => '');

    const isPlaylist =
      bodySnippet.includes('#EXTM3U') ||
      contentType.includes('mpegurl') ||
      contentType.includes('video/') ||
      streamUrl.toLowerCase().includes('.m3u8');

    const parsed = PlaylistCheckSchema.parse({
      ok: statusCode >= 200 && statusCode < 400,
      statusCode,
      isPlaylist,
      hasCors,
      isHttps,
    });

    if (parsed.ok && parsed.isPlaylist) {
      return {
        streamId,
        status: 'healthy',
        browserCompatible: parsed.isHttps && parsed.hasCors,
        consecutiveFailures: 0,
        latencyMs,
        checkedAt,
        error: parsed.isHttps
          ? parsed.hasCors
            ? null
            : 'Missing CORS Allow-Origin header'
          : 'Insecure HTTP stream requires native Android app',
      };
    }

    const failures = prevFailures + 1;
    return {
      streamId,
      status: failures >= 3 ? 'dead' : 'degraded',
      browserCompatible: false,
      consecutiveFailures: failures,
      latencyMs,
      checkedAt,
      error: !parsed.ok ? `HTTP ${statusCode}` : 'Missing #EXTM3U playlist header',
    };
  } catch (err: any) {
    const failures = prevFailures + 1;
    return {
      streamId,
      status: failures >= 3 ? 'dead' : 'degraded',
      browserCompatible: false,
      consecutiveFailures: failures,
      latencyMs: Date.now() - started,
      checkedAt,
      error: err?.message || 'Probe timeout or unreachable',
    };
  }
}

export async function probeLiveStreamBatch(
  targets: Array<{ streamId: string; streamUrl: string; prevFailures?: number }>,
  concurrency = 6,
  timeoutMs = 4000
): Promise<LiveStreamProbeResult[]> {
  const results: LiveStreamProbeResult[] = [];
  for (let i = 0; i < targets.length; i += concurrency) {
    const chunk = targets.slice(i, i + concurrency);
    const settled = await Promise.all(
      chunk.map((t) => probeLiveStream(t.streamId, t.streamUrl, t.prevFailures || 0, timeoutMs))
    );
    results.push(...settled);
  }
  return results;
}
