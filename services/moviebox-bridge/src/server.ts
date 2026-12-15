import cors from 'cors';
import express, { Request, Response } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Server as HttpServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { MultiEngineRegistry, ProviderMetadata } from '@velcine/providers';
import { loadWorkspaceEnv, hasTmdbConfigured } from './config/env';
import { ProviderRegistry } from './providers/registry';
import { StreamRelayProxy } from './proxy/stream-relay';
import { SubtitleAggregator } from './subtitles/aggregator';
import { TheIntroDBService } from './introdb/theintrodb';
import { SmartFailoverEngine } from './providers/failover-engine';
import { ProviderConfigStore } from './providers/provider-store';
import { PlatformStore } from './store/platform-store';
import { CatalogService } from './catalog/catalog-service';
import { TitleToStreamResolver } from './catalog/stream-resolver';
import { LiveTvService } from './catalog/live-service';
import { LegalSourceId, sharedSourceClient } from './catalog/sources/source-client';
import { WatchPartyManager, LiveWatchPartyRoom } from './party/party-manager';
import { sharedColorExtractor } from './catalog/color-helper';
import { isSafeExternalUrl } from './proxy/ssrf-guard';
import { OtaService } from './ota/ota-service';
import { installCodexPetCli } from './pets/codex-pet-installer';

loadWorkspaceEnv();

export { LiveWatchPartyRoom };

export function attachWatchPartyWebSocket(server: HttpServer, manager: WatchPartyManager): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    try {
      const { pathname } = new URL(request.url || '', `http://${request.headers.host || '127.0.0.1'}`);
      const match = pathname.match(/^\/ws\/party\/([A-Za-z0-9_-]+)/i);
      if (match) {
        const roomCode = match[1];
        wss.handleUpgrade(request, socket, head, (ws) => {
          manager.handleConnection(ws, request, roomCode);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });
  return wss;
}

export function createMovieBoxBridgeApp(
  registry = new ProviderRegistry(),
  proxy = new StreamRelayProxy(),
  introDb = new TheIntroDBService(),
  catalog = new CatalogService(),
  resolver = new TitleToStreamResolver(),
  engineRegistry = new MultiEngineRegistry(),
  platformStore = new PlatformStore(),
  liveService = new LiveTvService(),
  partyManager = new WatchPartyManager(),
  otaService = new OtaService()
): express.Express {
  const app = express();
  sharedSourceClient.setEnabled('jikan', platformStore.getSiteSettings().jikanEnabled ?? true);
  catalog.syncManager.setRuntimeHooks({
    onCacheInvalidate: () => catalog.invalidateCaches(),
    getOwnViewsByMediaId: () => platformStore.getMediaViewCounts(),
    liveRefreshFn: () =>
      liveService
        .refreshChannels({
          probeCountry: 'IN',
          probeLimit: 24,
          customM3uUrl: platformStore.getSiteSettings().iptvPlaylistUrl,
        })
        .then(() => undefined),
  });
  const failoverEngine = new SmartFailoverEngine(registry);
  const providerStore = new ProviderConfigStore();
  providerStore.hydrateInto(engineRegistry);
  (app as any).partyManager = partyManager;

  const originalListen = app.listen.bind(app);
  app.listen = function (...args: any[]) {
    const srv = originalListen(...args);
    attachWatchPartyWebSocket(srv, partyManager);
    return srv;
  } as any;

  const extractToken = (req: Request): string | null => {
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7).trim();
    }
    const rawCookie = String(req.headers.cookie || '');
    const m = rawCookie.match(/(?:^|;\s*)velcine_token=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };

  const getRequestClaims = (req: Request) => {
    const token = extractToken(req);
    return token ? platformStore.verifyToken(token) : null;
  };

  const requireAdmin = (req: Request, res: Response, next: express.NextFunction) => {
    const claims = getRequestClaims(req);
    if (!claims) {
      res.status(401).json({ error: 'Administrator authentication required' });
      return;
    }
    if (claims.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Administrator role required' });
      return;
    }
    (req as any).adminClaims = claims;
    next();
  };

  app.use(cors({ origin: '*', exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length'] }));
  app.use(express.json());

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      service: 'moviebox-bridge',
      uptime_sec: Math.floor(process.uptime()),
      tmdbConfigured: hasTmdbConfigured(),
      providers: registry.getProviders().map(p => ({ name: p.name, priority: p.priority }))
    });
  });

  app.get('/api/catalog/status', (_req: Request, res: Response) => {
    res.json({
      tmdbConfigured: hasTmdbConfigured(),
      sources: {
        tmdb: hasTmdbConfigured(),
        cinemeta: true,
        anilist: true,
        anizip: true,
        opensubtitles: true,
      },
    });
  });

  app.get('/api/catalog/color', async (req: Request, res: Response) => {
    try {
      const url = req.query.url ? String(req.query.url) : null;
      const genres = req.query.genres ? String(req.query.genres).split(',') : undefined;
      const color = await sharedColorExtractor.getColor(url, genres);
      res.json(color);
    } catch {
      res.json({ color: '#E11D48', rgb: { r: 225, g: 29, b: 72 } });
    }
  });

  // SMART CATALOG ENDPOINTS (Part B)
  app.get('/api/catalog/home', async (_req: Request, res: Response) => {
    try {
      const rails = await catalog.getHomeRails();
      const cms = platformStore.getSiteSettings().cmsOverrides;
      res.json(catalog.applyHomeCmsOverrides(rails, cms));
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to build catalog home rails', details: err?.message });
    }
  });

  app.get('/api/catalog/movies', async (_req: Request, res: Response) => {
    try {
      res.json(await catalog.getMoviesHub());
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to build movies catalog', details: err?.message });
    }
  });

  app.get('/api/catalog/tv', async (_req: Request, res: Response) => {
    try {
      res.json(await catalog.getTvHub());
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to build TV catalog', details: err?.message });
    }
  });

  app.get('/api/catalog/anime', async (_req: Request, res: Response) => {
    try {
      res.json(await catalog.getAnimeHub());
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to build anime catalog', details: err?.message });
    }
  });

  app.get('/api/catalog/resolve-id', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.query.mediaType || 'movie');
      const mediaType = rawType === 'anime' ? 'anime' : rawType === 'tv' || rawType === 'series' ? 'tv' : 'movie';
      const title = String(req.query.title || '').trim();
      const year = req.query.year ? parseInt(String(req.query.year), 10) : undefined;
      const imdbId = req.query.imdbId ? String(req.query.imdbId).trim() : undefined;
      if (!title && !imdbId) {
        res.status(400).json({ error: 'title or imdbId is required' });
        return;
      }
      const resolved = await catalog.resolveCanonicalExternalId({
        mediaType,
        title,
        year: year && !isNaN(year) ? year : undefined,
        imdbId,
      });
      res.json(resolved);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to resolve canonical ID', details: err?.message });
    }
  });

  app.get('/api/catalog/genre/:type/:slug', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.params.type || 'movie');
      const mediaType = rawType === 'anime' ? 'anime' : rawType === 'tv' || rawType === 'series' ? 'tv' : 'movie';
      const slug = String(req.params.slug || '28-action');
      const sort = req.query.sort ? String(req.query.sort) : 'popularity.desc';
      const industry = req.query.industry ? String(req.query.industry) : 'all';
      const origin = req.query.origin === 'CN' || req.query.origin === 'JP' ? req.query.origin : 'all';
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
      res.json(
        await catalog.getGenrePage({
          mediaType,
          slug,
          sort: sort as any,
          industry: industry as any,
          origin,
          page: isNaN(page) ? 1 : page,
        })
      );
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load genre catalog', details: err?.message });
    }
  });

  app.get('/api/catalog/latest', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.query.type || 'all').toLowerCase();
      const type = ['movie', 'tv', 'anime', 'donghua'].includes(rawType)
        ? (rawType as 'movie' | 'tv' | 'anime' | 'donghua')
        : 'all';
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 24;
      res.json(
        await catalog.getLatestByPillar({
          type,
          page: isNaN(page) ? 1 : page,
          limit: isNaN(limit) ? 24 : limit,
        })
      );
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load latest releases', details: err?.message });
    }
  });

  app.get('/api/catalog/verify-playback-ids/:id', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.query.mediaType || req.query.type || '');
      const typeHint =
        rawType === 'anime'
          ? 'anime'
          : rawType === 'tv' || rawType === 'series'
            ? 'tv'
            : rawType === 'movie'
              ? 'movie'
              : undefined;
      const titleHint = req.query.title ? String(req.query.title) : undefined;
      const yearHint = req.query.year ? parseInt(String(req.query.year), 10) : undefined;
      const verified = await catalog.verifyPlaybackIds(
        String(req.params.id),
        typeHint,
        titleHint,
        yearHint && !isNaN(yearHint) ? yearHint : undefined
      );
      res.json(verified);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to verify playback IDs', details: err?.message });
    }
  });

  app.get('/api/catalog/trending', async (req: Request, res: Response) => {
    try {
      const windowVal = req.query.window === 'day' ? 'day' : 'week';
      const rawType = String(req.query.mediaType || 'all');
      const mediaType = ['movie', 'tv', 'anime'].includes(rawType) ? (rawType as 'movie' | 'tv' | 'anime') : 'all';
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
      res.json(await catalog.getTrendingFeed({ window: windowVal, mediaType, page: isNaN(page) ? 1 : page }));
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load trending feed', details: err?.message });
    }
  });

  app.get('/api/catalog/donghua', async (_req: Request, res: Response) => {
    try {
      res.json(await catalog.getDonghuaHub());
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load Donghua hub', details: err?.message });
    }
  });

  app.get('/api/catalog/highlights', async (_req: Request, res: Response) => {
    try {
      res.json(await catalog.getHighlightsHub());
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load Highlights hub', details: err?.message });
    }
  });

  app.get('/api/catalog/collections', async (req: Request, res: Response) => {
    try {
      const q = req.query.q ? String(req.query.q) : undefined;
      res.json({ collections: await catalog.getCollectionsList(q) });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load collections', details: err?.message });
    }
  });

  app.get('/api/catalog/collections/:id', async (req: Request, res: Response) => {
    try {
      const detail = await catalog.getCollectionDetail(String(req.params.id));
      if (!detail) {
        res.status(200).json({ collection: null });
        return;
      }
      res.json({ collection: detail });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load collection detail', details: err?.message });
    }
  });

  app.get('/api/catalog/people', async (req: Request, res: Response) => {
    try {
      const mode = req.query.mode === 'trending' ? 'trending' : 'popular';
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
      res.json({ people: await catalog.getPeopleList(mode, isNaN(page) ? 1 : page) });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load people hub', details: err?.message });
    }
  });

  app.get('/api/catalog/person/:id', async (req: Request, res: Response) => {
    try {
      const person = await catalog.getPersonDetail(String(req.params.id));
      res.json({ person });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load person filmography', details: err?.message });
    }
  });

  app.get('/api/catalog/playlists', async (_req: Request, res: Response) => {
    try {
      res.json({ playlists: await catalog.getEditorialPlaylists() });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load curated playlists', details: err?.message });
    }
  });

  app.get('/api/search', async (req: Request, res: Response) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) {
        res.json({ count: 0, results: [], people: [], collections: [] });
        return;
      }
      const data = await catalog.searchMultiExtended(q);
      res.json({
        count: data.items.length,
        results: data.items,
        people: data.people,
        collections: data.collections,
      });
    } catch (err: any) {
      res.status(500).json({ error: 'Catalog search failed', details: err?.message });
    }
  });

  app.get('/api/engine/health', async (_req: Request, res: Response) => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const upstream = await fetch(`${process.env.MEDIA_ENGINE_URL || 'http://127.0.0.1:8787'}/health`, {
        signal: controller.signal,
      }).catch(() => null);
      clearTimeout(timer);
      if (upstream && upstream.ok) {
        res.json(await upstream.json());
        return;
      }
    } catch {
      // Non-fatal fallback
    }
    res.json({ status: 'healthy', engine: 'VelCine Core', port: 8080, providers: [] });
  });

  app.get('/api/catalog/discover', async (req: Request, res: Response) => {
    try {
      const category = req.query.category ? String(req.query.category) : undefined;
      const genre = req.query.genre ? String(req.query.genre) : undefined;
      const sort = req.query.sort ? String(req.query.sort) : undefined;
      const origin = req.query.origin === 'CN' || req.query.origin === 'JP' ? req.query.origin : undefined;
      const rawTypeParam = String(req.query.type || '');
      const type =
        rawTypeParam === 'series' || rawTypeParam === 'tv'
          ? 'tv'
          : rawTypeParam === 'anime'
            ? 'anime'
            : rawTypeParam === 'donghua'
              ? 'donghua'
              : 'movie';
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 24;

      const effectiveCategory =
        category ||
        (origin === 'CN'
          ? 'donghua'
          : type === 'donghua'
            ? 'donghua'
            : type === 'anime'
              ? 'anime'
              : type === 'tv'
                ? 'tv'
                : undefined);

      const paged = await catalog.discoverPaginated({
        category: effectiveCategory,
        genre,
        sort: sort as any,
        origin,
        page: isNaN(page) ? 1 : page,
        limit: isNaN(limit) ? 24 : limit,
      });
      res.json({ count: paged.items.length, ...paged });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to discover catalog items', details: err?.message });
    }
  });

  // Admin Catalog Sync & Freshness Telemetry (Protected RBAC)
  app.post('/api/admin/catalog/sync', requireAdmin, async (req: Request, res: Response) => {
    try {
      const actor = ((req as any).adminClaims?.email as string) || 'admin';
      const { force = true, sources, pages = 3 } = req.body || {};
      const status = await catalog.syncManager.forceSync({
        force: Boolean(force),
        sources: Array.isArray(sources) ? sources : undefined,
        pages: Number(pages) || 3,
      });
      catalog.invalidateCaches();
      await Promise.allSettled([
        catalog.getHomeRails(),
        catalog.getMoviesHub(),
        catalog.getTvHub(),
        catalog.getAnimeHub(),
      ]);
      platformStore.addAuditLog(actor, 'CATALOG_FORCE_SYNC', 'catalog', `Synced ${status.counts.total} unique catalog items`);
      res.status(200).json(status);
    } catch (err: any) {
      res.status(500).json({ error: 'Catalog sync failed', details: err?.message });
    }
  });

  app.get('/api/admin/catalog/sync/status', requireAdmin, (_req: Request, res: Response) => {
    res.status(200).json(catalog.syncManager.getStatus());
  });

  app.get('/api/catalog/:mediaType/:id/episodes', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.params.mediaType || 'tv');
      const mediaType = rawType === 'anime' ? 'anime' : rawType === 'movie' ? 'movie' : 'tv';
      const id = String(req.params.id || '');
      const season = req.query.season ? parseInt(String(req.query.season), 10) : 1;
      const data = await catalog.getEpisodes(mediaType, id, isNaN(season) ? 1 : season);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to fetch episode list', details: err?.message });
    }
  });

  app.get('/api/catalog/subtitles/:type/:id', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.params.type || 'movie');
      const type = rawType === 'anime' ? 'anime' : rawType === 'tv' || rawType === 'series' ? 'tv' : 'movie';
      const id = String(req.params.id || '');
      const season = req.query.season ? parseInt(String(req.query.season), 10) : 1;
      const episode = req.query.episode ? parseInt(String(req.query.episode), 10) : 1;
      const subtitles = await catalog.getFallbackSubtitles(type, id, season, episode);
      res.json({ subtitles });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to fetch fallback subtitles', details: err?.message });
    }
  });

  app.get('/api/catalog/item/:id', async (req: Request, res: Response) => {
    try {
      const rawId = String(req.params.id || '');
      const rawType = String(req.query.type || '');
      const typeHint =
        rawType === 'anime'
          ? 'anime'
          : rawType === 'tv' || rawType === 'series'
            ? 'tv'
            : rawType === 'movie'
              ? 'movie'
              : undefined;
      const item = await catalog.getCatalogItemById(rawId, typeHint);
      if (!item) {
        res.status(200).json({ found: false });
        return;
      }
      res.json({ found: true, ...item });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to resolve catalog item', details: err?.message });
    }
  });

  app.get('/api/catalog/meta/:type/:id', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.params.type || 'movie');
      const type = rawType === 'anime' ? 'anime' : rawType === 'tv' || rawType === 'series' ? 'tv' : 'movie';
      const id = String(req.params.id || '');
      const meta = (await catalog.getCatalogItemById(id, type)) || (await catalog.getDetails(type, id));
      if (!meta) {
        res.status(200).json({ found: false });
        return;
      }
      res.json({ found: true, ...meta });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to fetch meta', details: err?.message });
    }
  });

  app.get('/api/catalog/similar/:mediaType/:id', async (req: Request, res: Response) => {
    try {
      const rawType = String(req.params.mediaType || 'movie');
      const mediaType =
        rawType === 'anime' ? 'anime' : rawType === 'tv' || rawType === 'series' ? 'tv' : 'movie';
      const id = String(req.params.id || '');
      const limit = req.query.limit ? Math.min(24, Math.max(4, parseInt(String(req.query.limit), 10) || 16)) : 16;
      const items = await catalog.getSimilarTitles(mediaType, id, limit);
      res.json({ count: items.length, items });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to compute similar titles', details: err?.message });
    }
  });

  app.post('/api/ml/blend', async (req: Request, res: Response) => {
    try {
      const { firstId, secondId, mediaTypeFilter = 'all', limit = 16 } = req.body || {};
      if (!firstId || !secondId) {
        res.status(400).json({ error: 'Both firstId and secondId are required' });
        return;
      }
      const normFilter = ['movie', 'tv', 'anime'].includes(String(mediaTypeFilter))
        ? (String(mediaTypeFilter) as 'movie' | 'tv' | 'anime')
        : 'all';
      const blend = await catalog.blendTitles({
        firstId: String(firstId),
        secondId: String(secondId),
        mediaTypeFilter: normFilter,
        limit: Math.min(24, Math.max(4, Number(limit) || 16)),
      });
      if (!blend.firstItem || !blend.secondItem) {
        res.status(200).json({ found: false, firstItem: blend.firstItem, secondItem: blend.secondItem, results: [], count: 0 });
        return;
      }
      res.json({ found: true, ...blend, count: blend.results.length });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to blend titles', details: err?.message });
    }
  });

  app.post('/api/catalog/resolve-play', async (req: Request, res: Response) => {
    try {
      const {
        title,
        year,
        season = 1,
        episode = 1,
        preferredDub,
        imdbId,
        mediaType = 'movie',
        preferredProvider,
        preferredProviderMediaId,
      } = req.body || {};
      if (!title) {
        res.status(400).json({ error: 'Field "title" is required' });
        return;
      }
      const bundle = await resolver.resolvePlay(
        title,
        year,
        season,
        episode,
        preferredDub,
        imdbId,
        mediaType,
        preferredProvider && preferredProviderMediaId
          ? { provider: String(preferredProvider), providerMediaId: String(preferredProviderMediaId) }
          : undefined
      );
      if (!bundle || !bundle.matched || !bundle.streamUrl) {
        res.status(200).json({
          found: false,
          matched: false,
          reason: bundle?.reason || 'No verified title match on this server',
          mediaId: title,
          streamUrl: null,
          directStreamUrl: null,
          availableQualities: [],
          availableDubs: bundle?.availableDubs || [],
          subtitles: [],
          alternateCandidates: bundle?.alternateCandidates || [],
        });
        return;
      }
      res.json({ found: true, ...bundle });
    } catch (err: any) {
      res.status(500).json({ error: 'Title-to-stream resolution failed', details: err?.message });
    }
  });

  // LRU Cache stats (Suggestion 3)
  app.get('/api/cache/stats', (_req: Request, res: Response) => {
    res.json(proxy.getCache().getStats());
  });

  // Unified Multi-Server Provider Resolution (TMDB/AniList Gate + Server 1 Embed + Server 2 Rust + Server 3 Stremio + Server 4 Direct)
  const providerResolveCache = new Map<string, { expiresAt: number; payload: any }>();
  const providerResolveInFlight = new Map<string, Promise<any>>();

  app.post('/api/providers/resolve', async (req: Request, res: Response) => {
    try {
      const {
        id,
        mediaType = 'movie',
        title,
        originalTitle,
        year,
        season = 1,
        episode = 1,
        imdbId,
        tmdbId,
        anilistId,
        preferredDub,
        preferredCandidateProvider,
        preferredCandidateId,
      } = req.body || {};

      const normType: 'movie' | 'tv' | 'anime' =
        mediaType === 'anime' ? 'anime' : mediaType === 'tv' || mediaType === 'series' ? 'tv' : 'movie';

      const lookupKey = id
        ? String(id)
        : normType === 'anime' && anilistId
          ? `anilist_${String(anilistId).replace(/^anilist_/i, '')}`
          : tmdbId
            ? `tmdb_${String(tmdbId).replace(/^tmdb_(movie_|tv_)?/i, '')}`
            : imdbId
              ? String(imdbId)
              : String(title || '');

      const resolveCacheKey = `${normType}::${lookupKey}::${String(title || '').toLowerCase()}::${Number(season) || 1}:${Number(episode) || 1}::${preferredDub || ''}::${preferredCandidateProvider || ''}:${preferredCandidateId || ''}`;
      const cachedHit = providerResolveCache.get(resolveCacheKey);
      if (cachedHit && cachedHit.expiresAt > Date.now()) {
        res.json(cachedHit.payload);
        return;
      }

      let work = providerResolveInFlight.get(resolveCacheKey);
      if (!work) {
        work = (async () => {
          let item = id ? await catalog.getCatalogItemById(String(id), normType) : null;
          let resolvedTitle = item?.title || String(title || '').trim();
          let resolvedOriginalTitle =
            (item as any)?.originalTitle || (originalTitle ? String(originalTitle).trim() : undefined);
          let resolvedYear = item?.releaseYear || (year ? Number(year) : undefined);

          // Run Live TMDB/AniList Verification Gate before building ANY embed or direct playback URL
          const verification = lookupKey
            ? await catalog
                .verifyPlaybackIds(lookupKey, normType, resolvedTitle, resolvedYear)
                .catch(() => null)
            : null;

          if (verification?.matchedTitle && !resolvedTitle) {
            resolvedTitle = verification.matchedTitle;
          }
          if (verification?.matchedYear && !resolvedYear) {
            resolvedYear = verification.matchedYear;
          }

          const tmdbNsKey = normType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
          const verifiedTmdb = verification?.tmdbId || (tmdbId ? String(tmdbId).replace(/^tmdb_(movie_|tv_)?/i, '') : undefined);
          const mergedExternalIds: Record<string, string> = {
            ...(item?.externalIds || {}),
            ...(verifiedTmdb ? { tmdb: verifiedTmdb, [tmdbNsKey]: verifiedTmdb } : {}),
            ...(verification?.imdbId || imdbId ? { imdb: verification?.imdbId || String(imdbId) } : {}),
            ...(verification?.anilistId || anilistId
              ? { anilist: (verification?.anilistId || String(anilistId)).replace(/^anilist_/i, '') }
              : {}),
          };

          const canonicalItem = {
            id: String(item?.id || id || resolvedTitle || 'media'),
            mediaType: normType,
            title: resolvedTitle || 'Untitled',
            originalTitle: resolvedOriginalTitle,
            releaseYear: resolvedYear || 2024,
            posterUrl: item?.posterUrl || null,
            backdropUrl: item?.backdropUrl || null,
            overview: item?.overview || '',
            genres: item?.genres || ['Cinema'],
            ratingAvg: item?.rating || 7.5,
            maxQuality: item?.maxQuality || '1080p',
            canonicalKey: item?.canonicalKey || `${normType}::${resolvedTitle}::${resolvedYear || 2024}`,
            externalIds: mergedExternalIds,
          };

          const embedProvider = engineRegistry.getProvider('cinema-embed');
          const [embedUrl, rustBundle] = await Promise.all([
            embedProvider
              ? embedProvider
                  .resolvePlayback({
                    canonicalItem,
                    season: Number(season) || 1,
                    episode: Number(episode) || 1,
                  })
                  .catch(() => null)
              : Promise.resolve(null),
            resolvedTitle
              ? resolver
                  .resolvePlay(
                    resolvedTitle,
                    resolvedYear,
                    Number(season) || 1,
                    Number(episode) || 1,
                    preferredDub,
                    mergedExternalIds.imdb,
                    normType,
                    preferredCandidateProvider && preferredCandidateId
                      ? { provider: String(preferredCandidateProvider), providerMediaId: String(preferredCandidateId) }
                      : undefined,
                    resolvedOriginalTitle
                  )
                  .catch(() => null)
              : Promise.resolve(null),
          ]);

          // Probe configured Stremio HTTP addon (Server 3) ONLY if manifest supports 'stream' resources
          let stremioPlayback: Awaited<ReturnType<NonNullable<ReturnType<typeof engineRegistry.getProvider>>['resolvePlayback']>> = null;
          const stremioProviders = engineRegistry
            .listProviders()
            .filter((p) => p.enabled && (p.id === 'stremio-addon' || p.id.startsWith('stremio_')) && p.config.manifestUrl && !p.config.manifestUrl.includes('v3-cinemeta.strem.io'));
          for (const spMeta of stremioProviders) {
            const sp = engineRegistry.getProvider(spMeta.id);
            if (!sp || !mergedExternalIds.imdb) continue;
            const hit = await sp.resolvePlayback({ canonicalItem, season: Number(season) || 1, episode: Number(episode) || 1 }).catch(() => null);
            if (hit && hit.url) {
              stremioPlayback = hit;
              break;
            }
          }

          const server1Available = Boolean(embedUrl?.url);
          const server2Available = Boolean(rustBundle?.matched && rustBundle?.streamUrl);
          const server3Configured = stremioProviders.length > 0;
          const server3Available = Boolean(stremioPlayback?.url);
          const jellyfinProv = engineRegistry.getProvider('jellyfin-server');
          const server4Configured = Boolean(jellyfinProv?.metadata.enabled && mergedExternalIds.jellyfin);

          const payload = {
            found: server1Available || server2Available || server3Available,
            id: item?.id || id,
            title: resolvedTitle,
            originalTitle: resolvedOriginalTitle,
            releaseYear: resolvedYear,
            mediaType: normType,
            titleMatched: verification ? verification.titleMatched : true,
            matchedTitle: verification?.matchedTitle || resolvedTitle,
            matchedYear: verification?.matchedYear || resolvedYear,
            repaired: Boolean(verification?.repaired),
            tmdbId: verifiedTmdb || mergedExternalIds.tmdb || null,
            anilistId: mergedExternalIds.anilist || null,
            imdbId: mergedExternalIds.imdb || null,
            externalIds: mergedExternalIds,
            alternateCandidates: rustBundle?.alternateCandidates || [],
            servers: [
              {
                id: 'cinema-embed',
                label: 'Server 1',
                configured: true,
                available: server1Available,
                method: 'iframe',
                url: embedUrl?.url || null,
              },
              {
                id: 'moviebox-rust',
                label: 'Server 2 (Multi-Audio)',
                configured: true,
                available: server2Available,
                reason: !server2Available ? rustBundle?.reason || 'No verified title match on this server' : undefined,
                matchedTitle: rustBundle?.matchedTitle,
                matchedYear: rustBundle?.matchedYear,
                matchConfidence: rustBundle?.matchConfidence,
                method: 'stream',
                provider: rustBundle?.provider,
                providerMediaId: rustBundle?.providerMediaId,
                url: server2Available ? rustBundle!.streamUrl : null,
                directStreamUrl: server2Available ? rustBundle!.directStreamUrl : null,
                quality: server2Available ? rustBundle!.quality : null,
                availableQualities: server2Available ? rustBundle!.availableQualities : [],
                availableDubs: server2Available ? rustBundle!.availableDubs : [],
                subtitles: server2Available ? rustBundle!.subtitles : [],
              },
              {
                id: 'stremio-addon',
                label: 'Server 3',
                configured: server3Configured,
                available: server3Available,
                method: 'stream',
                url: stremioPlayback?.url || null,
                availableQualities: stremioPlayback?.qualities || [],
                subtitles: stremioPlayback?.subtitles || [],
              },
              {
                id: 'direct-hls-dash',
                label: 'Server 4',
                configured: server4Configured,
                available: server4Configured,
                method: 'stream',
                url: null,
              },
            ],
          };
          if (server2Available) {
            providerResolveCache.set(resolveCacheKey, { expiresAt: Date.now() + 180_000, payload });
          }
          return payload;
        })().finally(() => {
          providerResolveInFlight.delete(resolveCacheKey);
        });
        providerResolveInFlight.set(resolveCacheKey, work);
      }

      const payload = await work;
      res.json(payload);
    } catch (err: any) {
      res.status(200).json({ found: false, titleMatched: false, servers: [], externalIds: {}, details: err?.message });
    }
  });

  // 1. GET /api/providers/search?q=...&media_type=...
  app.get('/api/providers/search', async (req: Request, res: Response) => {
    const query = String(req.query.q || '').trim();
    const mediaType = req.query.media_type as 'movie' | 'series' | undefined;

    if (!query) {
      res.status(400).json({ error: 'Query parameter "q" is required' });
      return;
    }

    const results = await registry.searchAll(query, mediaType);
    res.json({ count: results.length, results });
  });

  // 2. GET /api/providers/details/:id
  app.get('/api/providers/details/:id', async (req: Request, res: Response) => {
    const mediaId = String(req.params.id);
    const details = await registry.getDetails(mediaId);
    if (!details) {
      res.status(404).json({ error: 'Media details not found across registered providers' });
      return;
    }
    res.json(details);
  });

  // 3. GET /api/providers/streams/:id?season=1&episode=1
  app.get('/api/providers/streams/:id', async (req: Request, res: Response) => {
    const mediaId = String(req.params.id);
    const season = req.query.season ? parseInt(String(req.query.season), 10) : 1;
    const episode = req.query.episode ? parseInt(String(req.query.episode), 10) : 1;

    const bundle = await registry.getStreams(mediaId, season, episode);
    if (!bundle) {
      res.status(404).json({ error: 'Stream resolutions not available' });
      return;
    }

    // Rewrite HLS/DASH manifest streams through local proxy
    const proxiedStreams = bundle.streams.map(s => {
      if (s.type === 'hls' || s.type === 'dash') {
        return {
          ...s,
          url: `/api/proxy/manifest?url=${encodeURIComponent(s.url)}`
        };
      }
      return s;
    });

    const aggregatedSubtitles = SubtitleAggregator.aggregateTracks(bundle.subtitles);

    res.json({
      ...bundle,
      streams: proxiedStreams,
      subtitles: aggregatedSubtitles
    });
  });

  // 4. GET /api/streams/:id/failover (Smart Failover Engine / Server Guardian)
  app.get('/api/streams/:id/failover', async (req: Request, res: Response) => {
    const mediaId = String(req.params.id);
    const season = req.query.season ? parseInt(String(req.query.season), 10) : 1;
    const episode = req.query.episode ? parseInt(String(req.query.episode), 10) : 1;

    const result = await failoverEngine.resolveBestStream(mediaId, season, episode);
    res.json(result);
  });

  // 5. GET /api/introdb/:tmdbId (TheIntroDB Skip Segment Timestamps)
  app.get('/api/introdb/:tmdbId', async (req: Request, res: Response) => {
    const tmdbId = String(req.params.tmdbId);
    const season = req.query.season ? parseInt(String(req.query.season), 10) : 1;
    const episode = req.query.episode ? parseInt(String(req.query.episode), 10) : 1;

    const data = await introDb.getSegments(tmdbId, season, episode);
    res.json(data);
  });

  // 6. GET /api/proxy/manifest?url=...
  app.get('/api/proxy/manifest', async (req: Request, res: Response) => {
    const targetUrl = String(req.query.url || '');
    if (!targetUrl) {
      res.status(400).json({ error: 'Missing target url parameter' });
      return;
    }

    const guard = isSafeExternalUrl(targetUrl);
    if (!guard.safe) {
      res.status(400).json({ error: 'Blocked by SSRF guard: internal or loopback destinations prohibited', reason: guard.reason });
      return;
    }

    try {
      const result = await proxy.fetchWithProxy(targetUrl, '/api/proxy/manifest');
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('X-Cache-Status', result.cached ? 'HIT' : 'MISS');
      res.send(result.content);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({ error: 'StreamRelay upstream fetch failure', details: msg });
    }
  });

  // 6b. GET /api/proxy/subtitle?url=... OR ?raw=... (CORS-enabled SRT/ASS -> WebVTT Converter)
  app.get('/api/proxy/subtitle', async (req: Request, res: Response) => {
    const rawSrt = req.query.raw ? String(req.query.raw) : '';
    const targetUrl = String(req.query.url || '').trim();

    if (!rawSrt && !targetUrl) {
      res.status(400).json({ error: 'Missing subtitle url or raw parameter' });
      return;
    }

    if (targetUrl) {
      const guard = isSafeExternalUrl(targetUrl);
      if (!guard.safe) {
        res.status(400).json({ error: 'Blocked by SSRF guard: internal or loopback destinations prohibited', reason: guard.reason });
        return;
      }
    }

    try {
      let text = rawSrt;
      if (!text && targetUrl) {
        const resp = await fetch(targetUrl, {
          headers: { 'User-Agent': 'VelCine/1.0' },
        });
        if (!resp.ok) {
          res.status(502).json({ error: `Upstream subtitle fetch failed (${resp.status})` });
          return;
        }
        text = await resp.text();
      }

      const vtt = SubtitleAggregator.srtToVtt(text);
      res.status(200);
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.send(vtt);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({ error: 'Subtitle proxy conversion failure', details: msg });
    }
  });

  // 7. POST /api/downloads/start
  app.post('/api/downloads/start', async (req: Request, res: Response) => {
    const { id, quality = '1080p', season = 1, episode = 1 } = req.body || {};

    if (!id) {
      res.status(400).json({ error: 'Missing id in download request' });
      return;
    }

    const bundle = await registry.getStreams(id, season, episode);
    if (!bundle) {
      res.status(404).json({ error: 'Media stream not found for download initialization' });
      return;
    }

    const matchedStream = bundle.streams.find(s => s.quality === quality) || bundle.streams[0];

    const downloadJob = {
      job_id: `dl_job_${crypto.randomUUID()}`,
      media_id: id,
      title: bundle.title,
      selected_quality: matchedStream.quality,
      stream_url: matchedStream.url,
      stream_type: matchedStream.type,
      subtitles: bundle.subtitles,
      status: 'queued',
      created_at: new Date().toISOString()
    };

    res.status(202).json(downloadJob);
  });

  // 8. POST /api/subtitles/offset (Shift subtitle timing by offsetMs)
  app.post('/api/subtitles/offset', async (req: Request, res: Response) => {
    const { content, offsetMs = 0, format = 'vtt' } = req.body || {};
    if (!content) {
      res.status(400).json({ error: 'Missing subtitle content' });
      return;
    }
    const { SubtitleEditor } = await import('./subtitles/subtitle-editor');
    const editor = SubtitleEditor.fromString(String(content));
    editor.shiftTimestamps(Number(offsetMs));
    const result = format === 'srt' ? editor.exportSRT() : editor.exportWebVTT();
    res.json({ success: true, offsetMs, cueCount: editor.getCueCount(), content: result });
  });

  // 9. POST /api/subtitles/replace (Search and replace text in subtitles)
  app.post('/api/subtitles/replace', async (req: Request, res: Response) => {
    const { content, search, replacement = '', caseSensitive = false } = req.body || {};
    if (!content || !search) {
      res.status(400).json({ error: 'Both content and search query are required' });
      return;
    }
    const { SubtitleEditor } = await import('./subtitles/subtitle-editor');
    const editor = SubtitleEditor.fromString(String(content));
    const replaceResult = editor.findAndReplace(String(search), String(replacement), { caseSensitive: Boolean(caseSensitive) });
    res.json({
      success: true,
      modifiedCount: replaceResult.modifiedCount,
      matchedCueIds: replaceResult.matchedCueIds,
      content: editor.exportWebVTT()
    });
  });

  // 10. MULTI-ENGINE COMPATIBILITY REGISTRY & ADMIN PROVIDER ROUTES
  app.get('/api/providers', (_req: Request, res: Response) => {
    res.json({
      providers: engineRegistry.listProviders(),
      health: engineRegistry.getHealthRecords(),
      failureLogs: engineRegistry.getFailureLogs(),
    });
  });

  app.post('/api/providers', requireAdmin, (req: Request, res: Response) => {
    const metadata = req.body as ProviderMetadata;
    if (!metadata?.id || !metadata?.name || !metadata?.playbackMethod) {
      res.status(400).json({ error: 'Provider id, name, and playbackMethod are required' });
      return;
    }
    engineRegistry.addCustomTemplateProvider(metadata);
    void providerStore.persist(engineRegistry);
    platformStore.addAuditLog(((req as any).adminClaims?.email as string) || 'admin', 'PROVIDER_ADD', metadata.id, `Added provider ${metadata.name}`);
    res.status(201).json({ provider: engineRegistry.getProvider(metadata.id)?.metadata });
  });

  app.patch('/api/providers/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id);
    const updated = engineRegistry.updateProviderConfig(id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    void providerStore.persist(engineRegistry);
    platformStore.addAuditLog(((req as any).adminClaims?.email as string) || 'admin', 'PROVIDER_UPDATE', id, `Updated config for provider ${updated.name}`);
    res.json({ provider: updated });
  });

  app.post('/api/providers/:id/default', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id);
    const ok = engineRegistry.setDefaultProvider(id);
    if (!ok) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    void providerStore.persist(engineRegistry);
    platformStore.addAuditLog(((req as any).adminClaims?.email as string) || 'admin', 'PROVIDER_DEFAULT', id, `Set default provider to ${id}`);
    res.json({ providers: engineRegistry.listProviders() });
  });

  app.post('/api/providers/:id/health', requireAdmin, async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const record = await engineRegistry.runHealthCheck(id);
    if (!record) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    res.json({ health: record });
  });

  app.post('/api/providers/:id/report-health', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const ok = Boolean(req.body?.ok);
    const latencyMs = Number(req.body?.latencyMs || 0);
    const error = typeof req.body?.error === 'string' ? req.body.error.slice(0, 200) : undefined;
    const record = engineRegistry.reportPlaybackHealth(id, ok, latencyMs, error);
    if (!record) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    res.json({ health: record });
  });

  app.post('/api/providers/reorder', requireAdmin, (req: Request, res: Response) => {
    const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]).map(String) : [];
    if (orderedIds.length === 0) {
      res.status(400).json({ error: 'orderedIds array is required' });
      return;
    }
    orderedIds.forEach((id, index) => {
      engineRegistry.updateProviderConfig(id, { priority: index + 1 });
    });
    void providerStore.persist(engineRegistry);
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    platformStore.addAuditLog(actor, 'PROVIDER_REORDER', 'providers', `Updated provider priorities: ${orderedIds.join(' > ')}`);
    res.json({ providers: engineRegistry.listProviders() });
  });

  // 11. LIVE WATCH PARTIES ROUTES (Real Synced Rooms)
  app.get('/api/parties', (req: Request, res: Response) => {
    const q = req.query.q ? String(req.query.q) : undefined;
    res.json({ parties: partyManager.listRooms(q, false) });
  });

  app.get('/api/parties/:roomCode', (req: Request, res: Response) => {
    const code = String(req.params.roomCode || '');
    const party = partyManager.getRoomByCode(code) || partyManager.getRoomById(code);
    if (!party) {
      res.status(404).json({ error: 'Watch party room not found' });
      return;
    }
    res.json({ party });
  });

  app.post('/api/parties', (req: Request, res: Response) => {
    const { roomCode, hostId, hostName, movieTitle, mediaId, mediaItem, isPrivate, season, episode } = req.body || {};
    const title = movieTitle || mediaItem?.title;
    if (!title && !roomCode) {
      res.status(400).json({ error: 'movieTitle or mediaItem is required' });
      return;
    }
    const room = partyManager.createRoom({
      roomCode,
      hostId,
      hostName: hostName || 'VelCine Host',
      movieTitle: title || 'Cinema Stream',
      mediaId: mediaId || mediaItem?.id,
      mediaItem,
      isPrivate: Boolean(isPrivate),
      season: typeof season === 'number' ? season : 0,
      episode: typeof episode === 'number' ? episode : 0,
    });
    res.status(201).json({ party: room });
  });

  app.delete('/api/parties/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id);
    const deleted = partyManager.deleteRoom(id);
    if (!deleted) {
      res.status(404).json({ error: 'Watch party room not found' });
      return;
    }
    platformStore.addAuditLog(((req as any).adminClaims?.email as string) || 'admin', 'PARTY_TERMINATED', id, `Terminated live party ${id}`);
    res.json({ success: true, parties: partyManager.listRooms() });
  });

  // 12. PUBLIC LEGAL & ISSUE REPORTING ROUTES
  app.post('/api/reports/dmca', (req: Request, res: Response) => {
    const { email, subject, details, mediaItemId } = req.body || {};
    if (!email || !String(email).includes('@') || !subject || !details) {
      res.status(400).json({ error: 'Valid email, subject, and details are required' });
      return;
    }
    const report = platformStore.submitReport({
      reportType: 'dmca',
      email: String(email),
      subject: String(subject),
      details: String(details),
      mediaItemId: mediaItemId ? String(mediaItemId) : undefined,
    });
    res.status(201).json({ success: true, report });
  });

  app.post('/api/reports/contact', (req: Request, res: Response) => {
    const { reportType = 'contact', email, subject, details, mediaItemId } = req.body || {};
    if (!email || !String(email).includes('@') || !subject || !details) {
      res.status(400).json({ error: 'Valid email, subject, and details are required' });
      return;
    }
    const safeType =
      reportType === 'bug' || reportType === 'broken_stream' ? reportType : 'contact';
    const report = platformStore.submitReport({
      reportType: safeType,
      email: String(email),
      subject: String(subject),
      details: String(details),
      mediaItemId: mediaItemId ? String(mediaItemId) : undefined,
    });
    res.status(201).json({ success: true, report });
  });

  // 13. USER & ADMIN AUTHENTICATION + RBAC SESSION HELPERS
  const setSessionCookie = (res: Response, token: string) => {
    res.setHeader(
      'Set-Cookie',
      `velcine_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`
    );
  };

  const clearSessionCookie = (res: Response) => {
    res.setHeader('Set-Cookie', 'velcine_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  };

  // First-Run Admin Setup: ONLY succeeds when zero admins exist; locks permanently afterward
  app.post('/api/auth/admin/setup', (req: Request, res: Response) => {
    if (platformStore.getAdminCount() > 0) {
      res.status(403).json({ error: 'Initial admin setup is permanently locked (admin already exists).' });
      return;
    }
    const { email, password, username } = req.body || {};
    const out = platformStore.signupUser({
      email: String(email || ''),
      password: String(password || ''),
      username: username ? String(username) : 'VelCine Admin',
      role: 'admin',
    });
    if (out.error || !out.user || !out.token) {
      res.status(400).json({ error: out.error || 'Admin setup failed' });
      return;
    }
    platformStore.addAuditLog(out.user.email, 'ADMIN_INITIAL_SETUP', out.user.id, 'Bootstrapped first administrator account');
    setSessionCookie(res, out.token);
    res.status(201).json({ user: out.user, token: out.token });
  });

  // 14. PUBLIC SITE SETTINGS & FIRST-PARTY TELEMETRY
  app.get('/api/settings/public', (_req: Request, res: Response) => {
    const s = platformStore.getSiteSettings();
    res.json({
      settings: {
        ...s,
        epgXmltvUrl: undefined,
        epgConfigured: Boolean(s.epgXmltvUrl),
      },
    });
  });

  // 14b. LIVE TV & PUBLIC LEGAL EPG ROUTES
  app.get('/api/live/channels', async (req: Request, res: Response) => {
    try {
      const country = req.query.country !== undefined ? String(req.query.country) : 'IN';
      const language = req.query.language ? String(req.query.language) : undefined;
      const category = req.query.category ? String(req.query.category) : undefined;
      const q = req.query.q ? String(req.query.q) : undefined;
      const page = req.query.page ? Number(req.query.page) : 1;
      const limit = req.query.limit ? Number(req.query.limit) : 60;
      const httpsOnly = req.query.httpsOnly === 'true' || req.query.httpsOnly === '1';
      const data = await liveService.listChannels({ country, language, category, q, httpsOnly, page, limit });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to list Live TV channels', details: err?.message });
    }
  });

  app.get('/api/live/epg', async (_req: Request, res: Response) => {
    try {
      const settings = platformStore.getSiteSettings();
      const epg = await liveService.getEpgPrograms(settings.epgXmltvUrl);
      res.json(epg);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load Live TV guide', details: err?.message });
    }
  });

  app.get('/api/live/epg/on-now', async (req: Request, res: Response) => {
    try {
      const country = String(req.query.country || 'US').trim().toUpperCase() || 'US';
      const limit = Math.min(40, Math.max(1, Number(req.query.limit || 20)));
      const slots = await liveService.getOnNowTvGuide(country, limit);
      res.json({ country, count: slots.length, slots });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load keyless TVmaze On-Now guide', details: err?.message });
    }
  });

  app.get('/api/live/manifest-proxy', async (req: Request, res: Response) => {
    const streamId = String(req.query.streamId || '').trim();
    if (!streamId) {
      res.status(400).json({ error: 'streamId UUID query parameter is required' });
      return;
    }
    const rawBackupIdx = req.query.backupIdx;
    const backupIdx =
      rawBackupIdx !== undefined && rawBackupIdx !== '' ? Number(rawBackupIdx) : undefined;
    const result = await liveService.proxyManifestByStreamId(streamId, backupIdx);
    if (result.status !== 200 || !result.body) {
      res.status(result.status).json({ error: result.error || 'Live stream manifest unavailable' });
      return;
    }
    res.setHeader('Content-Type', result.contentType || 'application/vnd.apple.mpegurl; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(result.body);
  });

  app.post('/api/analytics/track', (req: Request, res: Response) => {
    const { eventType, path: routePath = '/', mediaItemId, mediaTitle, sessionId = 'anon', metaJson } = req.body || {};
    const validTypes = ['page_view', 'play_start', 'search', 'server_switch', 'signup'];
    if (!validTypes.includes(String(eventType))) {
      res.status(400).json({ error: 'Invalid eventType' });
      return;
    }
    const claims = getRequestClaims(req);
    const ev = platformStore.trackEvent({
      eventType: String(eventType) as any,
      path: String(routePath),
      mediaItemId: mediaItemId ? String(mediaItemId) : undefined,
      mediaTitle: mediaTitle ? String(mediaTitle) : undefined,
      userId: claims?.sub,
      sessionId: String(sessionId),
      metaJson: metaJson && typeof metaJson === 'object' ? metaJson : {},
    });
    res.status(201).json({ tracked: true, id: ev.id });
  });

  app.post('/api/analytics/event', (req: Request, res: Response) => {
    const { type, query, resultCount, path: routePath = '/', mediaItemId, mediaTitle, sessionId = 'anon', metaJson } = req.body || {};
    const validTypes = ['page_view', 'play_start', 'search', 'server_switch', 'signup'];
    if (!validTypes.includes(String(type))) {
      res.status(400).json({ error: 'Invalid analytics event type' });
      return;
    }
    const claims = getRequestClaims(req);
    const mergedMeta: Record<string, unknown> = {
      ...(metaJson && typeof metaJson === 'object' ? metaJson : {}),
      ...(query !== undefined ? { query: String(query) } : {}),
      ...(resultCount !== undefined ? { resultCount: Number(resultCount) } : {}),
    };
    const ev = platformStore.trackEvent({
      eventType: String(type) as any,
      path: String(routePath),
      mediaItemId: mediaItemId ? String(mediaItemId) : undefined,
      mediaTitle: mediaTitle ? String(mediaTitle) : undefined,
      userId: claims?.sub,
      sessionId: String(sessionId),
      metaJson: mergedMeta,
    });
    res.status(201).json({ tracked: true, id: ev.id });
  });

  app.post('/api/ads/event', (req: Request, res: Response) => {
    const slot = String(req.body?.slot || '').trim();
    const action = req.body?.action === 'click' ? 'click' : 'impression';
    if (!slot) {
      res.status(400).json({ error: 'slot is required' });
      return;
    }
    const metrics = platformStore.trackAdEvent(slot, action);
    res.status(201).json({ tracked: true, slot, ...metrics });
  });

  // 15. STRICT ADMIN-ONLY MANAGEMENT APIS
  app.get('/api/admin/analytics', requireAdmin, (_req: Request, res: Response) => {
    res.json({
      analytics: platformStore.getAnalyticsSummary(),
      health: engineRegistry.getHealthRecords(),
      providersCount: engineRegistry.listProviders().length,
    });
  });

  app.get('/api/admin/ads', requireAdmin, (_req: Request, res: Response) => {
    res.json(platformStore.getAdsOverview());
  });

  app.get('/api/admin/cms', requireAdmin, async (req: Request, res: Response) => {
    const q = req.query.q ? String(req.query.q) : '';
    const cms = platformStore.getSiteSettings().cmsOverrides || { pinnedHeroIds: [], hiddenMediaIds: [] };
    const candidates = await catalog.searchSyncedPool(q, 24);
    const pinnedItems = (await Promise.all(cms.pinnedHeroIds.map((id) => catalog.getCatalogItemById(id).catch(() => null)))).filter(Boolean);
    const hiddenItems = (await Promise.all(cms.hiddenMediaIds.map((id) => catalog.getCatalogItemById(id).catch(() => null)))).filter(Boolean);
    res.json({
      ...cms,
      candidates,
      pinnedItems,
      hiddenItems,
    });
  });

  app.post('/api/admin/cms/pin', requireAdmin, (req: Request, res: Response) => {
    const mediaId = String(req.body?.mediaId || '').trim();
    const pin = req.body?.pin !== false;
    if (!mediaId) {
      res.status(400).json({ error: 'mediaId is required' });
      return;
    }
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const cms = platformStore.pinHeroMedia(mediaId, pin, actor);
    catalog.invalidateCaches();
    res.json({ cmsOverrides: cms });
  });

  app.post('/api/admin/cms/hide', requireAdmin, (req: Request, res: Response) => {
    const mediaId = String(req.body?.mediaId || '').trim();
    const hide = req.body?.hide !== false;
    if (!mediaId) {
      res.status(400).json({ error: 'mediaId is required' });
      return;
    }
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const cms = platformStore.hideCatalogMedia(mediaId, hide, actor);
    catalog.invalidateCaches();
    res.json({ cmsOverrides: cms });
  });

  app.get('/api/admin/system/ping', requireAdmin, async (_req: Request, res: Response) => {
    const pingEndpoint = async (
      id: string,
      name: string,
      url: string,
      options?: RequestInit
    ): Promise<{ id: string; name: string; ok: boolean; status: number; latencyMs: number; endpoint: string }> => {
      const start = Date.now();
      try {
        const resp = await fetch(url, {
          ...options,
          signal: AbortSignal.timeout(1800),
        });
        return {
          id,
          name,
          ok: resp.ok,
          status: resp.status,
          latencyMs: Date.now() - start,
          endpoint: url,
        };
      } catch {
        return {
          id,
          name,
          ok: false,
          status: 0,
          latencyMs: Date.now() - start,
          endpoint: url,
        };
      }
    };

    const rustBase = (process.env.ENGINE_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');
    const mlBase = (process.env.ML_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

    const services = await Promise.all([
      Promise.resolve({ id: 'bridge', name: 'Express API Bridge (:8080)', ok: true, status: 200, latencyMs: 1, endpoint: 'local' }),
      pingEndpoint('rust-engine', 'Rust Media Engine (:8787)', `${rustBase}/health`),
      pingEndpoint('ml-api', 'Python ML API (:8000)', `${mlBase}/health`),
      pingEndpoint('tmdb', 'TMDB Metadata API', 'https://api.themoviedb.org/3/configuration', { method: 'HEAD' }),
      pingEndpoint('anilist', 'AniList GraphQL API', 'https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '{ __typename }' }),
      }),
      pingEndpoint('bangumi', 'Bangumi Donghua API', 'https://api.bgm.tv/calendar', { method: 'HEAD' }),
      pingEndpoint('iptv', 'IPTV Broadcast Index', 'https://iptv-org.github.io/api/streams.json', { method: 'HEAD' }),
    ]);

    res.json({ checkedAt: new Date().toISOString(), services });
  });

  app.get('/api/admin/settings', requireAdmin, (_req: Request, res: Response) => {
    res.json({ settings: platformStore.getSiteSettings() });
  });

  app.patch('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const updated = platformStore.updateSiteSettings(req.body || {}, actor);
    if (typeof updated.jikanEnabled === 'boolean') {
      sharedSourceClient.setEnabled('jikan', updated.jikanEnabled);
    }
    res.json({ settings: updated });
  });

  app.post('/api/admin/live/refresh', requireAdmin, async (req: Request, res: Response) => {
    try {
      const actor = ((req as any).adminClaims?.email as string) || 'admin';
      const country = req.body?.country ? String(req.body.country) : 'IN';
      const probeLimit = req.body?.probeLimit !== undefined ? Number(req.body.probeLimit) : 24;
      const customM3uUrl =
        req.body?.customM3uUrl !== undefined
          ? String(req.body.customM3uUrl)
          : platformStore.getSiteSettings().iptvPlaylistUrl;
      const summary = await liveService.refreshChannels({
        probeCountry: country,
        probeLimit,
        customM3uUrl,
      });
      platformStore.addAuditLog(
        actor,
        'LIVE_TV_REFRESH',
        country,
        `Refreshed Live TV channels (${summary.totalChannels} active, ${summary.indiaChannels} IN)`
      );
      res.json({ summary });
    } catch (err: any) {
      res.status(500).json({ error: 'Live TV refresh failed', details: err?.message });
    }
  });

  app.get('/api/admin/sources/status', requireAdmin, (_req: Request, res: Response) => {
    const settings = platformStore.getSiteSettings();
    res.json({
      sources: sharedSourceClient.getAllSourceTelemetry(),
      liveTv: liveService.getSummary(),
      epgConfigured: Boolean(settings.epgXmltvUrl),
      epgXmltvUrl: settings.epgXmltvUrl,
      jikanEnabled: settings.jikanEnabled,
    });
  });

  app.patch('/api/admin/sources/:source', requireAdmin, (req: Request, res: Response) => {
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const src = String(req.params.source) as LegalSourceId;
    if (!['tmdb', 'anilist', 'jikan', 'tvmaze', 'iptv', 'bangumi'].includes(src)) {
      res.status(404).json({ error: 'Unknown legal source ID' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    sharedSourceClient.setEnabled(src, enabled);
    if (src === 'jikan') {
      platformStore.updateSiteSettings({ jikanEnabled: enabled }, actor);
    }
    platformStore.addAuditLog(actor, 'SOURCE_TOGGLE', src, `Set legal source ${src} enabled=${enabled}`);
    res.json({ sources: sharedSourceClient.getAllSourceTelemetry() });
  });

  app.get('/api/admin/config/api-keys', requireAdmin, (_req: Request, res: Response) => {
    const keys = [
      {
        name: 'TMDB_API_KEY',
        label: 'TMDB API Key / Read Access Token',
        description: 'Required for global movie & TV metadata, trending rails, cast, and search.',
        required: true,
        configured: Boolean(process.env.TMDB_API_KEY && process.env.TMDB_API_KEY.trim().length > 0),
        getKeyUrl: 'https://www.themoviedb.org/settings/api',
      },
      {
        name: 'VELCINE_ADMIN_EMAIL',
        label: 'Admin Operator Email',
        description: 'Root operator email configured for VelCine Admin Console access.',
        required: true,
        configured: Boolean(process.env.VELCINE_ADMIN_EMAIL && process.env.VELCINE_ADMIN_EMAIL.trim().length > 0),
        getKeyUrl: 'https://github.com/velcine/velcine#admin-setup',
      },
      {
        name: 'VELCINE_ADMIN_PASSWORD',
        label: 'Admin Operator Password',
        description: 'Root operator password for VelCine Admin Console access.',
        required: true,
        configured: Boolean(process.env.VELCINE_ADMIN_PASSWORD && process.env.VELCINE_ADMIN_PASSWORD.trim().length > 0),
        getKeyUrl: 'https://github.com/velcine/velcine#admin-setup',
      },
      {
        name: 'VELCINE_JWT_SECRET',
        label: 'JWT Cryptographic Secret',
        description: 'Used to cryptographically sign session tokens and ensure RBAC token integrity.',
        required: true,
        configured: Boolean(process.env.VELCINE_JWT_SECRET && process.env.VELCINE_JWT_SECRET.trim().length > 0),
        getKeyUrl: 'https://generate-secret.vercel.app/32',
      },
      {
        name: 'BANGUMI_ACCESS_TOKEN',
        label: 'Bangumi.tv Access Token',
        description: 'Optional API token for higher-volume Chinese Donghua and ACG subject search.',
        required: false,
        configured: Boolean(process.env.BANGUMI_ACCESS_TOKEN && process.env.BANGUMI_ACCESS_TOKEN.trim().length > 0),
        getKeyUrl: 'https://next.bgm.tv/demo/access-token',
      },
      {
        name: 'SUPABASE_URL',
        label: 'Supabase Project URL',
        description: 'Optional cloud database URL for remote bookmarks, multi-device sync, and cloud backup.',
        required: false,
        configured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_URL.trim().length > 0),
        getKeyUrl: 'https://supabase.com/dashboard/projects',
      },
      {
        name: 'SUPABASE_SERVICE_ROLE_KEY',
        label: 'Supabase Service Role Key',
        description: 'Optional service role secret for secure server-side cloud table synchronization.',
        required: false,
        configured: Boolean(
          (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0) ||
            (process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_ANON_KEY.trim().length > 0)
        ),
        getKeyUrl: 'https://supabase.com/dashboard/project/_/settings/api',
      },
      {
        name: 'EPG_XMLTV_URL',
        label: 'IPTV XMLTV EPG Guide URL',
        description: 'Optional electronic program guide XMLTV URL for 1,000+ live broadcast channels.',
        required: false,
        configured: Boolean(process.env.EPG_XMLTV_URL && process.env.EPG_XMLTV_URL.trim().length > 0),
        getKeyUrl: 'https://github.com/iptv-org/epg',
      },
      {
        name: 'GOOGLE_OAUTH_CLIENT_ID',
        label: 'Google OAuth Client ID',
        description: 'Optional Google OAuth Client ID for 1-click Google Sign-In on Web and Mobile.',
        required: false,
        configured: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_ID.trim().length > 0),
        getKeyUrl: 'https://console.cloud.google.com/apis/credentials',
      },
      {
        name: 'GEMINI_API_KEY',
        label: 'Google Gemini API Key (Sync AI)',
        description: 'Optional server-side AI fallback key for Sync Voice Concierge & recommendations.',
        required: false,
        configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
        getKeyUrl: 'https://aistudio.google.com/app/apikey',
      },
    ];

    res.json({ keys, checkedAt: new Date().toISOString() });
  });

  app.get('/api/admin/users', requireAdmin, (_req: Request, res: Response) => {
    res.json({ users: platformStore.listUsers() });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req: Request, res: Response) => {
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const userId = String(req.params.id);
    const { role, disabled } = req.body || {};
    const updated = platformStore.updateUserAdmin(
      userId,
      { role, disabled },
      actor
    );
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: updated });
  });

  app.get('/api/admin/reports', requireAdmin, (req: Request, res: Response) => {
    const status = req.query.status ? String(req.query.status) : undefined;
    const validStatus = status === 'open' || status === 'reviewed' || status === 'resolved' ? status : undefined;
    res.json({ reports: platformStore.listReports(validStatus) });
  });

  app.patch('/api/admin/reports/:id', requireAdmin, (req: Request, res: Response) => {
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const id = String(req.params.id);
    const { status } = req.body || {};
    if (!['open', 'reviewed', 'resolved'].includes(String(status))) {
      res.status(400).json({ error: 'Invalid report status' });
      return;
    }
    const updated = platformStore.updateReportStatus(id, status, actor);
    if (!updated) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    res.json({ report: updated });
  });

  app.get('/api/admin/audit-logs', requireAdmin, (_req: Request, res: Response) => {
    res.json({ logs: platformStore.listAuditLogs(100) });
  });

  // OTA Client Routes
  app.get('/api/ota/manifest', (req: Request, res: Response) => {
    const channel = (req.query.channel === 'beta' ? 'beta' : 'stable') as 'stable' | 'beta';
    const currentVersion = req.query.currentVersion ? String(req.query.currentVersion) : undefined;
    const host = `${req.protocol}://${req.get('host')}`;
    const manifest = otaService.getManifest(channel, currentVersion, host);
    res.json(manifest);
  });

  app.get('/api/ota/bundles/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const check = otaService.getBundleFilePath(filename);
    if (!check.valid || !check.safePath) {
      res.status(400).json({ error: check.error || 'Invalid bundle filename' });
      return;
    }
    if (!fs.existsSync(check.safePath)) {
      res.status(404).json({ error: 'Bundle file not found on disk' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    fs.createReadStream(check.safePath).pipe(res);
  });

  app.get('/api/ota/apk/latest', (_req: Request, res: Response) => {
    const possiblePaths = [
      path.resolve(process.cwd(), 'dist-android/velcine-latest.apk'),
      path.resolve(process.cwd(), 'dist-android/velcine-debug.apk'),
      path.resolve(process.cwd(), 'apps/web/android/app/build/outputs/apk/debug/app-debug.apk'),
    ];
    for (const apkPath of possiblePaths) {
      if (fs.existsSync(apkPath)) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="velcine-latest.apk"');
        fs.createReadStream(apkPath).pipe(res);
        return;
      }
    }
    res.status(404).json({
      available: false,
      message: 'Android APK has not been compiled yet on this host.',
      buildInstructions: 'Run `npx cap sync android` and `./gradlew assembleDebug` in apps/web/android/ to generate APK.',
    });
  });

  // OTA Admin Routes
  app.get('/api/admin/ota/overview', requireAdmin, (_req: Request, res: Response) => {
    res.json(otaService.getAdminOverview());
  });

  app.post('/api/admin/ota/publish', requireAdmin, (req: Request, res: Response) => {
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const { version, channel, bundleFilename, sha256, sizeBytes, releaseNotes, mandatory } = req.body || {};
    if (!version || !bundleFilename || !sha256) {
      res.status(400).json({ error: 'Missing required release fields (version, bundleFilename, sha256)' });
      return;
    }
    const published = otaService.publishRelease({
      version: String(version),
      channel: channel === 'beta' ? 'beta' : 'stable',
      bundleFilename: String(bundleFilename),
      sha256: String(sha256),
      sizeBytes: Number(sizeBytes) || 0,
      releaseNotes: String(releaseNotes || 'OTA Web App Bundle'),
      mandatory: Boolean(mandatory),
    });
    platformStore.addAuditLog(actor, 'OTA_RELEASE_PUBLISH', version, `Published bundle ${bundleFilename} to ${channel || 'stable'}`);
    res.status(201).json({ release: published });
  });

  app.post('/api/admin/ota/rollback', requireAdmin, (req: Request, res: Response) => {
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const { channel } = req.body || {};
    const targetChannel = channel === 'beta' ? 'beta' : 'stable';
    const result = otaService.rollbackChannel(targetChannel);
    if (!result.success) {
      res.status(400).json({ error: `Cannot rollback channel '${targetChannel}' (insufficient release history)` });
      return;
    }
    platformStore.addAuditLog(actor, 'OTA_RELEASE_ROLLBACK', targetChannel, `Rolled back to ${result.rolledBackTo?.version}`);
    res.status(200).json(result);
  });

  app.post('/api/admin/ota/settings', requireAdmin, (req: Request, res: Response) => {
    const actor = ((req as any).adminClaims?.email as string) || 'admin';
    const { rolloutMode, minNativeVersion } = req.body || {};
    const updated = otaService.setRolloutSettings({ rolloutMode, minNativeVersion });
    platformStore.addAuditLog(actor, 'OTA_SETTINGS_UPDATE', 'rollout_policy', `Updated OTA rolloutMode=${updated.rolloutMode}, minNativeVersion=${updated.minNativeVersion}`);
    res.json({ success: true, settings: updated });
  });

  app.post('/api/analytics/device-heartbeat', (req: Request, res: Response) => {
    const { deviceId, platform, nativeVersion, otaBundleVersion, channel, osVersion } = req.body || {};
    const record = platformStore.recordDeviceHeartbeat({
      deviceId: String(deviceId || ''),
      platform: platform === 'android' ? 'android' : 'web',
      nativeVersion: String(nativeVersion || '0.1.0'),
      otaBundleVersion: String(otaBundleVersion || '1.0.0'),
      channel: channel === 'beta' ? 'beta' : 'stable',
      osVersion: String(osVersion || 'Unknown'),
    });
    res.json({ success: true, record });
  });

  app.get('/api/admin/mobile/fleet', requireAdmin, (_req: Request, res: Response) => {
    res.json(platformStore.getMobileFleetTelemetry());
  });

  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const { email, password, username } = req.body || {};
    const out = platformStore.signupUser({
      email: String(email || ''),
      password: String(password || ''),
      username: username ? String(username) : undefined,
    });
    if (out.error || !out.user || !out.token) {
      res.status(400).json({ error: out.error || 'Signup failed' });
      return;
    }
    platformStore.trackEvent({
      eventType: 'signup',
      path: '/signup',
      userId: out.user.id,
      sessionId: out.user.id,
      metaJson: { username: out.user.username },
    });
    setSessionCookie(res, out.token);
    res.status(201).json({ user: out.user, token: out.token });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body || {};
    const out = platformStore.loginUser(String(email || ''), String(password || ''));
    if (out.error || !out.user || !out.token) {
      res.status(401).json({ error: out.error || 'Invalid credentials' });
      return;
    }
    setSessionCookie(res, out.token);
    res.status(200).json({ user: out.user, token: out.token });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.status(200).json({ success: true });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const token = extractToken(req);
    const claims = token ? platformStore.verifyToken(token) : null;
    if (!claims) {
      res.status(200).json({ authenticated: false, user: null, adminExists: platformStore.getAdminCount() > 0 });
      return;
    }
    res.status(200).json({
      authenticated: true,
      adminExists: platformStore.getAdminCount() > 0,
      user: {
        id: claims.sub,
        email: claims.email,
        username: claims.username,
        role: claims.role,
      },
    });
  });

  app.get('/api/auth/google/url', (_req: Request, res: Response) => {
    const supaUrl = process.env.SUPABASE_URL;
    const googleClientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    if (supaUrl) {
      const redirectTo = process.env.PUBLIC_WEB_URL || 'http://localhost:5173/';
      res.json({
        configured: true,
        url: `${supaUrl.replace(/\/+$/, '')}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`,
      });
      return;
    }
    if (googleClientId) {
      const redirectUri = `${process.env.PUBLIC_WEB_URL || 'http://localhost:5173'}/auth/callback`;
      res.json({
        configured: true,
        url: `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(googleClientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=email%20profile`,
      });
      return;
    }
    res.json({
      configured: false,
      message: 'Google OAuth is not configured locally (set SUPABASE_URL or GOOGLE_OAUTH_CLIENT_ID in .env). Please use Email & Password or Guest Mode.',
    });
  });

  app.get('/api/pets', (_req: Request, res: Response) => {
    const publicDir = path.resolve(process.cwd(), 'apps', 'web', 'public', 'codex-pets');
    const altPublicDir = path.resolve(process.cwd(), '..', '..', 'apps', 'web', 'public', 'codex-pets');
    const bundledDir = fs.existsSync(publicDir) ? publicDir : altPublicDir;
    const codexHome = process.env.CODEX_HOME ? path.resolve(process.env.CODEX_HOME) : path.join(os.homedir(), '.codex');
    const localPetsDir = path.join(codexHome, 'pets');

    const map = new Map<string, any>();
    const scan = (baseDir: string, source: 'bundled' | 'local-cli', urlPrefix: string) => {
      if (!fs.existsSync(baseDir)) return;
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const manifestPath = path.join(baseDir, entry.name, 'pet.json');
        if (!fs.existsSync(manifestPath)) continue;
        try {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          const id = String(manifest.id || entry.name).trim();
          const sheet = path.basename(String(manifest.spritesheetPath || 'spritesheet.webp'));
          if (!id || !fs.existsSync(path.join(baseDir, entry.name, sheet))) continue;
          map.set(id, {
            id,
            displayName: String(manifest.displayName || id),
            description: String(manifest.description || ''),
            spritesheetPath: sheet,
            spriteVersionNumber: Number(manifest.spriteVersionNumber || 2),
            kind: String(manifest.kind || 'creature'),
            baseUrl: `${urlPrefix}/${id}`,
            source,
          });
        } catch {
          // Skip invalid manifest
        }
      }
    };

    scan(bundledDir, 'bundled', '/codex-pets');
    scan(localPetsDir, 'local-cli', '/api/pets');

    const pets = Array.from(map.values()).sort((a, b) => {
      if (a.id === 'eva-coder') return -1;
      if (b.id === 'eva-coder') return 1;
      return a.displayName.localeCompare(b.displayName);
    });
    res.json({ defaultPetId: pets.some((p) => p.id === 'eva-coder') ? 'eva-coder' : pets[0]?.id || 'eva-coder', pets });
  });

  app.get('/api/pets/:petId/:file', (req: Request, res: Response) => {
    const petId = String(req.params.petId || '');
    const file = String(req.params.file || '');
    if (!/^[a-z0-9-]+$/i.test(petId) || !/^(pet\.json|spritesheet\.(webp|png))$/i.test(file)) {
      res.status(400).json({ error: 'Invalid pet asset identifier' });
      return;
    }
    const codexHome = process.env.CODEX_HOME ? path.resolve(process.env.CODEX_HOME) : path.join(os.homedir(), '.codex');
    const candidateLocal = path.join(codexHome, 'pets', petId, file);
    const candidateBundled = path.resolve(process.cwd(), 'apps', 'web', 'public', 'codex-pets', petId, file);
    const target = fs.existsSync(candidateLocal) ? candidateLocal : fs.existsSync(candidateBundled) ? candidateBundled : null;
    if (!target) {
      res.status(404).json({ error: 'Pet asset not found' });
      return;
    }
    res.sendFile(target);
  });

  app.post('/api/pets/install', async (req: Request, res: Response) => {
    const result = await installCodexPetCli(req.body?.commandOrId);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, pet: result.pet, pets: result.pets });
  });

  return app;
}

// Start standalone server when run directly
if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  const port = process.env.PORT || 8080;
  const catalog = new CatalogService();
  const app = createMovieBoxBridgeApp(
    new ProviderRegistry(),
    new StreamRelayProxy(),
    new TheIntroDBService(),
    catalog
  );
  app.listen(port, () => {
    console.log(`VelCine Catalog & Media Bridge running on http://localhost:${port}`);
    void catalog.pingTmdbOnStartup();
    catalog.syncManager.startScheduler();
    void catalog.getHomeRails().catch(() => null);
    void catalog.getMoviesHub().catch(() => null);
    void catalog.getTvHub().catch(() => null);
    void catalog.getAnimeHub().catch(() => null);
    void catalog.getDonghuaHub().catch(() => null);
    void catalog.getTrendingFeed({ window: 'day', mediaType: 'all', page: 1 }).catch(() => null);
  });
}
