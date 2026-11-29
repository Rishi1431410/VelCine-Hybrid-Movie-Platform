import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Radio,
  Search,
  Smartphone,
  Tv,
  Volume2,
  CalendarClock,
  Globe,
  Languages,
  Star,
  History,
  Tag,
  PictureInPicture2,
  Maximize2,
  X,
} from 'lucide-react';
import { CanonicalMediaItem } from '@velcine/providers';
import { CatalogClient } from '../services/catalogClient';
import { LiveTvGridSkeleton } from '../components/common/CinemaSkeletons';
import { cn } from '../lib/utils';
import { isNativeApp } from '../config/runtimeConfig';
import {
  LiveFilterPopover,
  FilterPopoverOption,
  formatCountryOptionLabel,
  formatLanguageOptionLabel,
  SPOTLIGHT_COUNTRY_LABELS,
  SPOTLIGHT_LANGUAGE_LABELS,
} from '../components/live/LiveFilterPopover';

const FAVORITES_STORAGE_KEY = 'velcine_live_favorites_v1';
const RECENTS_STORAGE_KEY = 'velcine_live_recents_v1';

function readStoredChannels(key: string): LiveChannelItem[] {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c) => c && c.streamId && c.name) : [];
  } catch {
    return [];
  }
}

function writeStoredChannels(key: string, items: LiveChannelItem[]) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, JSON.stringify(items));
    }
  } catch {
    // ignore quota errors
  }
}

const LazyArtPlayerEngine = lazy(() =>
  import('../components/player/ArtPlayerEngine').then((m) => ({ default: m.ArtPlayerEngine }))
);

interface LiveChannelItem {
  channelId: string;
  streamId: string;
  name: string;
  country: string;
  languages: string[];
  categories: string[];
  logoUrl: string | null;
  website: string | null;
  streamUrl: string;
  playbackManifestUrl: string;
  backupStreams?: string[];
  backupManifestUrls?: string[];
  quality: string | null;
  hasGuide: boolean;
  healthStatus: string;
  browserCompatible: boolean;
  bestOnAndroidApp: boolean;
  androidBadge: string | null;
  supportsWatchPartySync: false;
}

const CURATED_LIVE_TABS: Array<{
  id: string;
  label: string;
  country?: string;
  category?: string;
}> = [
  { id: 'all', label: 'All', country: 'ALL', category: '' },
  { id: 'india', label: 'India', country: 'IN', category: '' },
  { id: 'news', label: 'News', category: 'news' },
  { id: 'movies', label: 'Movies', category: 'movies' },
  { id: 'sports', label: 'Sports', category: 'sports' },
  { id: 'anime', label: 'Anime', category: 'anime' },
  { id: 'entertainment', label: 'Entertainment', category: 'entertainment' },
  { id: 'animation_kids', label: 'Animation & Kids', category: 'animation,kids,family' },
  { id: 'music', label: 'Music', category: 'music' },
  { id: 'documentary', label: 'Documentary', category: 'documentary' },
  { id: 'global', label: 'Global', country: 'GLOBAL', category: '' },
];

export function LiveTvPage() {
  const [channels, setChannels] = useState<LiveChannelItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [activePreset, setActivePreset] = useState('all');
  const [country, setCountry] = useState('ALL');
  const [language, setLanguage] = useState('');
  const [category, setCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [httpsOnly, setHttpsOnly] = useState(!isNativeApp());
  const [loadingMore, setLoadingMore] = useState(false);
  const [favorites, setFavorites] = useState<LiveChannelItem[]>(() =>
    readStoredChannels(FAVORITES_STORAGE_KEY)
  );
  const [recents, setRecents] = useState<LiveChannelItem[]>(() =>
    readStoredChannels(RECENTS_STORAGE_KEY)
  );
  const [liveFailoverStatus, setLiveFailoverStatus] = useState<string | null>(null);
  const [facets, setFacets] = useState<{ countries: string[]; languages: string[]; categories: string[] }>({
    countries: ['IN', 'US', 'GB', 'JP', 'KR'],
    languages: ['hin', 'eng', 'tam', 'tel', 'mal', 'kan', 'mar', 'ben', 'pan', 'jpn', 'kor', 'zho', 'spa', 'ara'],
    categories: [],
  });
  const [loading, setLoading] = useState(true);
  const [activeChannel, setActiveChannel] = useState<LiveChannelItem | null>(null);
  const [isMiniPlayerOpen, setIsMiniPlayerOpen] = useState(false);
  const [favPopKey, setFavPopKey] = useState(0);
  const [epgConfigured, setEpgConfigured] = useState(false);
  const [epgPrograms, setEpgPrograms] = useState<
    Array<{ channelId: string; title: string; description: string; startIso: string; stopIso: string }>
  >([]);

  const loadChannels = useCallback(async (targetPage = 1, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const data = await CatalogClient.fetchLiveChannels({
        country,
        language: language || undefined,
        category: category || undefined,
        q: searchQuery.trim() || undefined,
        httpsOnly,
        page: targetPage,
        limit: 240,
      });
      if (data) {
        setChannels((prev) => {
          if (!append) return data.channels;
          const seen = new Set(prev.map((c) => c.streamId));
          return [...prev, ...data.channels.filter((c) => !seen.has(c.streamId))];
        });
        setPage(targetPage);
        setHasMore(Boolean(data.hasMore));
        setTotal(data.total);
        if (data.facets) setFacets(data.facets);
        if (!append) {
          setActiveChannel((prev) => {
            if (prev && data.channels.some((c) => c.streamId === prev.streamId)) return prev;
            return data.channels.find((c) => c.browserCompatible) || data.channels[0] || null;
          });
        }
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [country, language, category, searchQuery, httpsOnly]);

  useEffect(() => {
    void loadChannels(1, false);
  }, [loadChannels]);

  useEffect(() => {
    CatalogClient.fetchLiveEpg().then((res) => {
      setEpgConfigured(Boolean(res.configured));
      setEpgPrograms(res.programs || []);
    });
    return () => {
      setIsMiniPlayerOpen(false);
      setActiveChannel(null);
    };
  }, []);

  // Support Android TV D-pad Left/Right channel step while watching Live TV
  useEffect(() => {
    const onTvChannelStep = (e: Event) => {
      const delta = (e as CustomEvent<{ delta?: number }>).detail?.delta || 1;
      if (channels.length === 0) return;
      const curIdx = activeChannel ? channels.findIndex((c) => c.streamId === activeChannel.streamId) : -1;
      const nextIdx = curIdx >= 0 ? (curIdx + delta + channels.length) % channels.length : 0;
      selectChannel(channels[nextIdx]);
    };
    window.addEventListener('velcine-tv-channel-step', onTvChannelStep);
    return () => window.removeEventListener('velcine-tv-channel-step', onTvChannelStep);
  }, [channels, activeChannel]);

  const liveCanonicalItem: CanonicalMediaItem | null = activeChannel
    ? {
        id: activeChannel.streamId,
        mediaType: 'tv',
        title: activeChannel.name,
        releaseYear: 2026,
        posterUrl: activeChannel.logoUrl,
        backdropUrl: activeChannel.logoUrl,
        overview: `Live broadcast • ${activeChannel.country} • ${activeChannel.categories.join(', ')}`,
        genres: activeChannel.categories,
        ratingAvg: 8.0,
        maxQuality: activeChannel.quality || 'HD Live',
        canonicalKey: `live::${activeChannel.channelId}`,
        externalIds: { iptv_channel: activeChannel.channelId },
      }
    : null;

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.streamId)), [favorites]);

  const toggleFavorite = useCallback((ch: LiveChannelItem) => {
    setFavPopKey((k) => k + 1);
    setFavorites((prev) => {
      const exists = prev.some((item) => item.streamId === ch.streamId);
      const next = exists ? prev.filter((item) => item.streamId !== ch.streamId) : [ch, ...prev].slice(0, 36);
      writeStoredChannels(FAVORITES_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const selectChannel = useCallback((ch: LiveChannelItem) => {
    setLiveFailoverStatus(null);
    setActiveChannel(ch);
    setRecents((prev) => {
      const next = [ch, ...prev.filter((item) => item.streamId !== ch.streamId)].slice(0, 12);
      writeStoredChannels(RECENTS_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const countryOptions = useMemo<FilterPopoverOption[]>(() => {
    const spotCodes = ['ALL', 'IN', 'US', 'GB', 'JP', 'KR', 'GLOBAL'];
    const opts: FilterPopoverOption[] = [
      { value: 'ALL', label: 'All Spotlight', spotlight: true },
      { value: 'IN', label: 'India (IN)', badge: 'Priority', spotlight: true },
      { value: 'US', label: 'United States (US)', spotlight: true },
      { value: 'GB', label: 'United Kingdom (GB)', spotlight: true },
      { value: 'JP', label: 'Japan (JP)', spotlight: true },
      { value: 'KR', label: 'South Korea (KR)', spotlight: true },
      { value: 'GLOBAL', label: 'Global / Other', spotlight: true },
    ];
    for (const code of facets.countries) {
      const upper = code.toUpperCase();
      if (spotCodes.includes(upper)) continue;
      opts.push({
        value: upper,
        label: formatCountryOptionLabel(upper),
        spotlight: Boolean(SPOTLIGHT_COUNTRY_LABELS[upper]),
      });
    }
    return opts;
  }, [facets.countries]);

  const languageOptions = useMemo<FilterPopoverOption[]>(() => {
    const pinnedCodes = ['hin', 'eng', 'tam', 'tel', 'mal', 'kan', 'mar', 'ben', 'pan', 'jpn', 'kor', 'zho', 'spa', 'ara'];
    const opts: FilterPopoverOption[] = [
      { value: '', label: 'All Languages', spotlight: true },
      ...pinnedCodes.map((code) => ({
        value: code,
        label: formatLanguageOptionLabel(code),
        badge: code.toUpperCase(),
        spotlight: true,
      })),
    ];
    for (const lang of facets.languages) {
      const lower = lang.toLowerCase();
      if (!lower || pinnedCodes.includes(lower)) continue;
      opts.push({
        value: lower,
        label: `${formatLanguageOptionLabel(lower)} (${lower.toUpperCase()})`,
        spotlight: Boolean(SPOTLIGHT_LANGUAGE_LABELS[lower]),
      });
    }
    return opts;
  }, [facets.languages]);

  const categoryOptions = useMemo<FilterPopoverOption[]>(() => {
    const opts: FilterPopoverOption[] = [
      { value: '', label: 'All Categories', spotlight: true },
      { value: 'news', label: 'News', spotlight: true },
      { value: 'movies', label: 'Movies', spotlight: true },
      { value: 'sports', label: 'Sports', spotlight: true },
      { value: 'anime', label: 'Anime Channels', spotlight: true },
      { value: 'entertainment', label: 'Entertainment', spotlight: true },
      { value: 'animation,kids,family', label: 'Animation & Kids', spotlight: true },
      { value: 'music', label: 'Music', spotlight: true },
      { value: 'documentary', label: 'Documentary', spotlight: true },
    ];
    const seen = new Set(opts.map((o) => o.value));
    for (const c of facets.categories) {
      const lower = c.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      opts.push({ value: lower, label: c.charAt(0).toUpperCase() + c.slice(1) });
    }
    return opts;
  }, [facets.categories]);

  const activeEpg = activeChannel
    ? epgPrograms.filter((p) => p.channelId === activeChannel.channelId).slice(0, 4)
    : [];

  return (
    <div
      data-testid="live-tv-page"
      className="w-full max-w-7xl mx-auto px-4 sm:px-8 pt-4 pb-24 lg:pb-16 space-y-6 text-[#F4F1EA] overflow-x-hidden"
    >
      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-[#12151C] border border-white/10 flex flex-wrap items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#E11D48]/15 border border-[#E11D48]/30 text-[10px] font-mono uppercase tracking-widest text-[#E11D48]">
            <Radio size={11} className="animate-pulse" />
            <span>Live Public Broadcasts</span>
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#F4F1EA]">
            VelCine Live TV
          </h1>
          <p className="text-xs text-[#8E95A5]">
            Free open public streams • India (IN) &amp; Global Directory • Safe filtered catalog ({total.toLocaleString()} channels)
          </p>
        </div>

        {/* Filters Bar */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto min-w-0">
          <div className="relative w-full sm:w-auto min-w-0">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
            <input
              type="text"
              data-testid="live-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search channels..."
              className="w-full sm:w-48 pl-8 pr-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-[#F4F1EA] placeholder-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
            />
          </div>

          <LiveFilterPopover
            label="Region"
            testId="live-country-filter"
            value={country}
            options={countryOptions}
            onChange={(val) => {
              setCountry(val);
              setActivePreset(val === 'IN' ? 'india' : val === 'GLOBAL' ? 'global' : 'all');
            }}
            searchPlaceholder="Search country (e.g. IN, US, Japan)..."
            icon={<Globe size={13} className="text-[#E11D48] shrink-0" />}
          />

          <LiveFilterPopover
            label="Category"
            testId="live-category-filter"
            value={category}
            options={categoryOptions}
            onChange={(val) => setCategory(val)}
            searchPlaceholder="Search categories..."
            icon={<Tag size={13} className="text-[#F59E0B] shrink-0" />}
          />

          <LiveFilterPopover
            label="Language"
            testId="live-language-filter"
            value={language}
            options={languageOptions}
            onChange={(val) => setLanguage(val)}
            searchPlaceholder="Search language (Hindi, Tamil, eng...)"
            icon={<Languages size={13} className="text-emerald-400 shrink-0" />}
          />

          <button
            type="button"
            data-testid="live-https-toggle"
            onClick={() => setHttpsOnly((v) => !v)}
            className={cn(
              'px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors',
              !httpsOnly
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                : 'bg-black/50 border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
            )}
            title="Include non-HTTPS Android-native HTTP streams"
          >
            {httpsOnly ? 'Show Android HTTP' : 'Android HTTP: ON'}
          </button>
        </div>
      </div>

      {/* Multi-Category Quick Pills */}
      <div
        data-testid="live-category-pills"
        className="flex flex-wrap items-center gap-2 pb-1 w-full max-w-full"
      >
        {CURATED_LIVE_TABS.map((tab) => {
          const isSelected = activePreset === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`live-cat-pill-${tab.id}`}
              onClick={() => {
                setActivePreset(tab.id);
                if (tab.country !== undefined) setCountry(tab.country);
                else setCountry('ALL');
                setCategory(tab.category ?? '');
              }}
              className={cn(
                'px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer shrink-0',
                isSelected
                  ? 'bg-[#E11D48] border-[#E11D48] text-white shadow-md'
                  : 'bg-[#12151C] border-white/10 text-[#8E95A5] hover:text-[#F4F1EA] hover:border-white/25'
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Inline Live Viewer (ArtPlayerEngine + hls.js, WatchParty Sync = false) */}
      {activeChannel && liveCanonicalItem && (
        <div className="rounded-3xl bg-[#12151C] border border-white/10 overflow-hidden p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-3">
              {activeChannel.logoUrl ? (
                <img
                  src={activeChannel.logoUrl}
                  alt={activeChannel.name}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    const fallback = e.currentTarget.parentElement?.querySelector('.active-monogram') as HTMLElement | null;
                    if (fallback) fallback.style.display = 'flex';
                  }}
                  className="w-10 h-10 rounded-xl object-contain bg-black/60 p-1 border border-white/10"
                />
              ) : null}
              <div
                className="active-monogram w-10 h-10 rounded-xl bg-white/5 items-center justify-center border border-white/10"
                style={{ display: activeChannel.logoUrl ? 'none' : 'flex' }}
              >
                <Tv size={18} className="text-[#E11D48]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-editorial text-lg font-bold text-[#F4F1EA]">{activeChannel.name}</h2>
                  <span className="px-2 py-0.5 rounded bg-[#E11D48]/20 text-[#E11D48] border border-[#E11D48]/30 text-[10px] font-mono font-bold">
                    LIVE
                  </span>
                  {activeChannel.bestOnAndroidApp && (
                    <span
                      data-testid="best-on-android-badge"
                      className="px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 text-[10px] font-mono font-semibold flex items-center gap-1"
                    >
                      <Smartphone size={11} />
                      {isNativeApp() ? 'Native Stream Ready' : 'Best on Android App'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-[#8E95A5]">
                  {activeChannel.country} • {activeChannel.categories.join(', ')} • Direct Broadcast Mode
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                key={`fav-btn-${favPopKey}`}
                type="button"
                data-testid="live-active-fav-btn"
                onClick={() => toggleFavorite(activeChannel)}
                className={cn(
                  'px-2.5 py-1 rounded-full border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors active:scale-[0.97]',
                  favPopKey > 0 && 'velcine-star-pop',
                  favoriteIds.has(activeChannel.streamId)
                    ? 'bg-[#F59E0B]/20 border-[#F59E0B]/50 text-[#F59E0B]'
                    : 'bg-white/5 border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                <Star size={12} fill={favoriteIds.has(activeChannel.streamId) ? 'currentColor' : 'none'} />
                <span>{favoriteIds.has(activeChannel.streamId) ? 'Favorited' : 'Favorite'}</span>
              </button>
              {activeChannel.browserCompatible && (
                <button
                  type="button"
                  data-testid="live-mini-player-toggle"
                  onClick={() => setIsMiniPlayerOpen((v) => !v)}
                  className={cn(
                    'px-2.5 py-1 rounded-full border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors active:scale-[0.97]',
                    isMiniPlayerOpen
                      ? 'bg-[#E11D48] border-[#E11D48] text-white'
                      : 'bg-white/5 border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
                  )}
                >
                  <PictureInPicture2 size={12} />
                  <span>{isMiniPlayerOpen ? 'Dock Back' : 'Mini-Player'}</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#8E95A5]">
                <Volume2 size={12} className="text-[#F59E0B]" />
                <span>{liveFailoverStatus || 'Real-time HLS Stream'}</span>
              </span>
            </div>
          </div>

          {activeChannel.browserCompatible ? (
            <div
              data-testid={isMiniPlayerOpen ? 'live-mini-player-dock' : 'live-inline-player-stage'}
              className={cn(
                isMiniPlayerOpen
                  ? 'fixed bottom-20 right-3 z-40 w-[220px] max-w-[60vw] rounded-2xl overflow-hidden bg-[#12151C] border border-white/20 shadow-2xl velcine-modal-in'
                  : 'h-[360px] sm:h-[460px] w-full rounded-2xl overflow-hidden bg-black'
              )}
            >
              {isMiniPlayerOpen && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#08090C]/95 border-b border-white/10 text-[10px] font-mono">
                  <span className="truncate font-semibold text-[#F4F1EA]">{activeChannel.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid="live-mini-expand-btn"
                      aria-label="Expand Live Player"
                      onClick={() => setIsMiniPlayerOpen(false)}
                      className="p-1 rounded bg-white/10 hover:bg-white/20 text-[#F4F1EA] cursor-pointer"
                    >
                      <Maximize2 size={11} />
                    </button>
                    <button
                      type="button"
                      data-testid="live-mini-close-btn"
                      aria-label="Close Mini-Player"
                      onClick={() => {
                        setIsMiniPlayerOpen(false);
                        setActiveChannel(null);
                      }}
                      className="p-1 rounded bg-white/10 hover:bg-[#E11D48] text-[#F4F1EA] cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                </div>
              )}
              <div className={cn(isMiniPlayerOpen ? 'aspect-video w-full bg-black' : 'w-full h-full')}>
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[#8E95A5]">
                      Initializing Live Player...
                    </div>
                  }
                >
                  <LazyArtPlayerEngine
                    key={activeChannel.streamId}
                    canonicalItem={liveCanonicalItem}
                    streamUrl={activeChannel.playbackManifestUrl}
                    backupStreamUrls={activeChannel.backupManifestUrls || []}
                    onBackupStatusChange={setLiveFailoverStatus}
                    supportsDownloads={false}
                    isLive={true}
                  />
                </Suspense>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-2xl bg-black/50 border border-[#F59E0B]/25 text-center space-y-2">
              <Smartphone size={28} className="mx-auto text-[#F59E0B]" />
              <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                {isNativeApp() ? 'Native Stream Ready' : 'Best on Android App'}
              </h3>
              <p className="text-xs text-[#8E95A5] max-w-lg mx-auto">
                {isNativeApp()
                  ? 'This broadcaster stream plays natively with direct hardware acceleration inside VelCine Android.'
                  : "This broadcaster's stream restricts cross-origin web playback (HTTP/CORS blocked in browsers) and plays best inside the native VelCine Android app."}
              </p>
            </div>
          )}

          {/* Option 2A: Configurable EPG Strip — cleanly hidden unless EPG_XMLTV_URL is configured */}
          {epgConfigured && activeEpg.length > 0 && (
            <div
              data-testid="live-epg-strip"
              className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-2"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-[#F59E0B]">
                <CalendarClock size={12} />
                <span>Program Guide (EPG)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {activeEpg.map((prog, idx) => (
                  <div key={`${prog.channelId}-${idx}`} className="p-2.5 rounded-xl bg-white/5 border border-white/5">
                    <p className="text-xs font-semibold text-[#F4F1EA] line-clamp-1">{prog.title}</p>
                    <p className="text-[10px] font-mono text-[#8E95A5] mt-0.5">
                      {prog.startIso.slice(11, 16)} – {prog.stopIso.slice(11, 16)} UTC
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Persisted Favorites & Recently Watched One-Tap Strip */}
      {(favorites.length > 0 || recents.length > 0) && (
        <div className="space-y-3" data-testid="live-saved-rails">
          {favorites.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#F59E0B]">
                <Star size={12} fill="currentColor" />
                <span>Favorites ({favorites.length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {favorites.map((ch) => (
                  <button
                    key={`fav_${ch.streamId}`}
                    type="button"
                    data-testid="live-favorite-chip"
                    onClick={() => selectChannel(ch)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition-colors',
                      activeChannel?.streamId === ch.streamId
                        ? 'bg-[#E11D48] border-[#E11D48] text-white'
                        : 'bg-[#12151C] border-white/10 text-[#F4F1EA] hover:border-[#F59E0B]/50'
                    )}
                  >
                    <Star size={11} className="text-[#F59E0B]" fill="currentColor" />
                    <span className="truncate max-w-[140px]">{ch.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {recents.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#8E95A5]">
                <History size={12} />
                <span>Recently Watched</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {recents.slice(0, 8).map((ch) => (
                  <button
                    key={`rec_${ch.streamId}`}
                    type="button"
                    data-testid="live-recent-chip"
                    onClick={() => selectChannel(ch)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition-colors',
                      activeChannel?.streamId === ch.streamId
                        ? 'bg-white/20 border-white/30 text-[#F4F1EA]'
                        : 'bg-[#12151C] border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
                    )}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span className="truncate max-w-[140px]">{ch.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Channel Grid */}
      {loading && channels.length === 0 ? (
        <LiveTvGridSkeleton count={8} />
      ) : channels.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#12151C] border border-white/10 text-center space-y-2">
          <Tv size={28} className="mx-auto text-[#8E95A5]" />
          <p className="text-sm font-semibold text-[#F4F1EA]">No matching channels right now</p>
          <p className="text-xs text-[#8E95A5]">Try switching Country to All Spotlight or clearing filters.</p>
        </div>
      ) : (
        <div
          className={cn(
            'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 transition-opacity',
            loading ? 'opacity-60' : 'opacity-100'
          )}
        >
          {channels.map((ch) => {
            const isSelected = activeChannel?.streamId === ch.streamId;
            const isFav = favoriteIds.has(ch.streamId);
            const primaryLang = formatLanguageOptionLabel(ch.languages[0] || 'eng');
            const backupCount = ch.backupManifestUrls?.length || ch.backupStreams?.length || 0;
            return (
              <div
                key={ch.streamId}
                role="button"
                tabIndex={0}
                data-testid="live-channel-card"
                onClick={() => selectChannel(ch)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectChannel(ch);
                  }
                }}
                className={cn(
                  'p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3',
                  isSelected
                    ? 'bg-[#E11D48]/15 border-[#E11D48]/60 shadow-lg'
                    : 'bg-[#12151C] border-white/10 hover:border-white/25'
                )}
              >
                <div className="flex items-start gap-3">
                  {ch.logoUrl ? (
                    <img
                      src={ch.logoUrl}
                      alt={ch.name}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        const fallback = e.currentTarget.parentElement?.querySelector('.ch-monogram') as HTMLElement | null;
                        if (fallback) fallback.style.display = 'flex';
                      }}
                      className="w-11 h-11 rounded-xl object-contain bg-black/60 p-1 border border-white/10 shrink-0"
                    />
                  ) : null}
                  <div
                    className="ch-monogram w-11 h-11 rounded-xl bg-white/5 items-center justify-center border border-white/10 shrink-0"
                    style={{ display: ch.logoUrl ? 'none' : 'flex' }}
                  >
                    <Tv size={18} className="text-[#8E95A5]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-sm text-[#F4F1EA] truncate">{ch.name}</h3>
                    <p className="text-[11px] text-[#8E95A5] truncate mt-0.5">
                      {ch.country} • {ch.categories.slice(0, 2).join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid={`live-fav-toggle-${ch.channelId}`}
                    aria-label={isFav ? `Remove ${ch.name} from favorites` : `Favorite ${ch.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(ch);
                    }}
                    className={cn(
                      'p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0',
                      isFav
                        ? 'bg-[#F59E0B]/20 border-[#F59E0B]/40 text-[#F59E0B]'
                        : 'bg-white/5 border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
                    )}
                  >
                    <Star size={12} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-2 py-0.5 rounded bg-white/5 text-[#8E95A5] border border-white/10 truncate max-w-[90px]">
                      {primaryLang}
                    </span>
                    {backupCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-white/5 text-[#8E95A5] border border-white/10">
                        +{backupCount} backup
                      </span>
                    )}
                  </div>
                  {ch.bestOnAndroidApp ? (
                    <span
                      data-testid="best-on-android-badge"
                      className="px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 font-semibold flex items-center gap-1 shrink-0"
                    >
                      <Smartphone size={10} />
                      {isNativeApp() ? 'Native Stream' : 'Android HTTP'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold shrink-0">
                      HLS
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && !loading && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            data-testid="live-load-more-btn"
            onClick={() => void loadChannels(page + 1, true)}
            disabled={loadingMore}
            className="px-6 py-3 rounded-full bg-white/10 hover:bg-[#E11D48] border border-white/15 text-xs font-semibold text-[#F4F1EA] transition-all cursor-pointer disabled:opacity-50"
          >
            {loadingMore
              ? 'Loading More Channels...'
              : `Load More Channels (${channels.length.toLocaleString()} of ${total.toLocaleString()} shown)`}
          </button>
        </div>
      )}

      <p className="text-[11px] font-mono text-[#8E95A5] text-center">
        Open public broadcasts indexed via iptv-org (NSFW &amp; DMCA blocklisted feeds excluded).
      </p>
    </div>
  );
}
