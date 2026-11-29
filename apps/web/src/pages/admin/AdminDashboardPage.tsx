import { useEffect, useState, useCallback } from 'react';
import {
  Shield,
  BarChart3,
  Database,
  Server,
  Users,
  Inbox,
  Activity,
  RefreshCw,
  LogOut,
  Plus,
  Star,
  CheckCircle2,
  Megaphone,
  Radio,
  Smartphone,
  RotateCcw,
  DownloadCloud,
  Sliders,
  Menu,
  X,
  Wifi,
  Key,
  ArrowUp,
  ArrowDown,
  Pin,
  EyeOff,
  Eye,
  Search,
  DollarSign,
  Sparkles,
} from 'lucide-react';
import { ProviderHealthRecord, ProviderMetadata } from '@velcine/providers';
import { AuthClient, AuthUserProfile } from '../../services/authClient';
import { cn } from '../../lib/utils';
import {
  BRAND_LOGO_OPTIONS,
  BrandLogoPresetId,
  VelCineBrandMark,
  VelCineLogoIcon,
} from '../../components/brand/VelCineLogo';

export interface AdSlotConfigState {
  enabled: boolean;
  sponsorName: string;
  headline: string;
  imageUrl: string;
  targetUrl: string;
  ctaLabel: string;
}

export interface SiteSettingsState {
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
  epgXmltvUrl?: string;
  iptvPlaylistUrl?: string;
  jikanEnabled?: boolean;
  brandLogoPreset?: BrandLogoPresetId;
  brandCustomLogoUrl?: string;
  cmsOverrides?: {
    pinnedHeroIds: string[];
    hiddenMediaIds: string[];
  };
  adsConfig?: {
    webAdsEnabled: boolean;
    androidAdsEnabled: boolean;
    adFreeForAdminAndVip: boolean;
    admobAppId?: string;
    admobBannerId?: string;
    admobInterstitialId?: string;
    admobRewardedId?: string;
    slots: Record<string, AdSlotConfigState>;
  };
  featureFlags: {
    watchParty: boolean;
    syncAi: boolean;
    downloads: boolean;
    liveTv?: boolean;
    haptics?: boolean;
    ambientTrailers?: boolean;
    nativeSwipeGestures?: boolean;
  };
  updatedBy?: string;
  updatedAt?: string;
}

interface AdminDashboardPageProps {
  adminUser: AuthUserProfile;
  onCatalogSynced?: () => void;
  onSettingsUpdated?: (next: SiteSettingsState) => void;
  onLogout: () => void;
}

type AdminSectionId =
  | 'overview'
  | 'settings'
  | 'catalog'
  | 'ads'
  | 'ota'
  | 'providers'
  | 'sources'
  | 'users'
  | 'reports'
  | 'operations';

const AD_SLOT_META: Array<{ id: string; label: string; hint: string }> = [
  { id: 'home_top_strip', label: 'Home Top Sponsor Strip', hint: 'Subtle dismissible banner below Hero spotlight' },
  { id: 'catalog_in_feed', label: 'Explore In-Feed Banner', hint: 'Displayed in catalog discovery grid' },
  { id: 'detail_banner', label: 'Media Detail Banner', hint: 'Below cast & watch strip on detail views' },
  { id: 'download_page_banner', label: 'Download Page Sponsor', hint: 'Partner promo on /download APK & PWA hub' },
  { id: 'player_preroll', label: 'Player Pre-Roll (5s Skip)', hint: 'Optional skippable 5-second sponsor bumper' },
];

function PillToggle({
  checked,
  onChange,
  label,
  description,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  testId?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#08090C] border border-white/10 cursor-pointer min-h-[44px] hover:border-white/20 transition-colors">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#F4F1EA]">{label}</p>
        {description && <p className="text-[11px] text-[#8E95A5] mt-0.5">{description}</p>}
      </div>
      <div className="relative inline-flex items-center shrink-0">
        <input
          type="checkbox"
          data-testid={testId}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only peer"
        />
        <span className="w-10 h-5.5 rounded-full bg-white/15 border border-white/15 peer-checked:bg-[#E11D48] peer-checked:border-[#E11D48] transition-colors relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
      </div>
    </label>
  );
}

export function AdminDashboardPage({
  adminUser,
  onCatalogSynced,
  onSettingsUpdated,
  onLogout,
}: AdminDashboardPageProps) {
  const [section, setSection] = useState<AdminSectionId>('overview');
  const [analytics, setAnalytics] = useState<any>(null);
  const [otaOverview, setOtaOverview] = useState<any>(null);
  const [mobileFleet, setMobileFleet] = useState<any>(null);
  const [otaActionMsg, setOtaActionMsg] = useState<string | null>(null);
  const [rolloutMode, setRolloutMode] = useState<'silent' | 'prompt' | 'mandatory'>('prompt');
  const [minNativeVersion, setMinNativeVersion] = useState<string>('0.1.0');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<SiteSettingsState>({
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
    adsConfig: {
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
    },
    featureFlags: {
      watchParty: true,
      syncAi: true,
      downloads: true,
      liveTv: true,
      haptics: true,
      ambientTrailers: true,
      nativeSwipeGestures: true,
    },
  });
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<any>(null);
  const [isForcingSync, setIsForcingSync] = useState(false);
  const [cmsQuery, setCmsQuery] = useState('');
  const [cmsData, setCmsData] = useState<{
    pinnedHeroIds: string[];
    hiddenMediaIds: string[];
    candidates: any[];
    pinnedItems: any[];
    hiddenItems: any[];
  }>({ pinnedHeroIds: [], hiddenMediaIds: [], candidates: [], pinnedItems: [], hiddenItems: [] });
  const [cmsActionMsg, setCmsActionMsg] = useState<string | null>(null);
  const [adMetrics, setAdMetrics] = useState<Record<string, { impressions: number; clicks: number; ctrPct: number }>>({});
  const [sourcesStatus, setSourcesStatus] = useState<any>(null);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [sourcesActionMsg, setSourcesActionMsg] = useState<string | null>(null);
  const [providers, setProviders] = useState<ProviderMetadata[]>([]);
  const [healthRecords, setHealthRecords] = useState<ProviderHealthRecord[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'reviewed' | 'resolved'>('all');
  const [parties, setParties] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [apiKeysStatus, setApiKeysStatus] = useState<any[]>([]);
  const [systemPingServices, setSystemPingServices] = useState<any[]>([]);
  const [isPingingServices, setIsPingingServices] = useState(false);
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonManifest, setNewAddonManifest] = useState('');
  const [editingProvId, setEditingProvId] = useState<string | null>(null);
  const [templateDraft, setTemplateDraft] = useState({
    originUrl: '',
    movieTemplate: '',
    tvTemplate: '',
    animeTemplate: '',
    manifestUrl: '',
  });

  const loadCmsData = useCallback(async (q = cmsQuery) => {
    const headers = AuthClient.getAuthHeaders();
    const resp = await fetch(`/api/admin/cms?q=${encodeURIComponent(q)}`, { headers, credentials: 'include' }).catch(() => null);
    if (resp?.ok) {
      const data = await resp.json();
      setCmsData({
        pinnedHeroIds: data.pinnedHeroIds || [],
        hiddenMediaIds: data.hiddenMediaIds || [],
        candidates: data.candidates || [],
        pinnedItems: data.pinnedItems || [],
        hiddenItems: data.hiddenItems || [],
      });
    }
  }, [cmsQuery]);

  const handlePingAllServices = useCallback(async () => {
    setIsPingingServices(true);
    try {
      const resp = await fetch('/api/admin/system/ping', {
        headers: AuthClient.getAuthHeaders(),
        credentials: 'include',
      }).catch(() => null);
      if (resp?.ok) {
        const data = await resp.json();
        setSystemPingServices(data.services || []);
      }
    } finally {
      setIsPingingServices(false);
    }
  }, []);

  const loadAllAdminData = useCallback(async () => {
    const headers = AuthClient.getAuthHeaders();
    const [anR, setR, syncR, provR, srcR, usrR, repR, partyR, logR, otaR, fleetR, keyR, adsR] = await Promise.all([
      fetch('/api/admin/analytics', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/settings', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/catalog/sync/status', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/providers', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/sources/status', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/users', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/reports', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/parties', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/audit-logs', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/ota/overview', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/mobile/fleet', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/config/api-keys', { headers, credentials: 'include' }).catch(() => null),
      fetch('/api/admin/ads', { headers, credentials: 'include' }).catch(() => null),
    ]);

    if (anR?.ok) {
      const d = await anR.json();
      setAnalytics(d.analytics || null);
    }
    if (setR?.ok) {
      const d = await setR.json();
      if (d.settings) {
        setSettings((prev) => ({
          ...prev,
          ...d.settings,
          adsConfig: {
            ...prev.adsConfig!,
            ...(d.settings.adsConfig || {}),
            slots: {
              ...(prev.adsConfig?.slots || {}),
              ...(d.settings.adsConfig?.slots || {}),
            },
          },
          featureFlags: {
            ...prev.featureFlags,
            ...(d.settings.featureFlags || {}),
          },
        }));
      }
    }
    if (syncR?.ok) {
      setSyncStatus(await syncR.json());
    }
    if (srcR?.ok) {
      setSourcesStatus(await srcR.json());
    }
    if (provR?.ok) {
      const d = await provR.json();
      setProviders(d.providers || []);
      setHealthRecords(d.health || []);
    }
    if (usrR?.ok) {
      const d = await usrR.json();
      setUsers(d.users || []);
    }
    if (repR?.ok) {
      const d = await repR.json();
      setReports(d.reports || []);
    }
    if (partyR?.ok) {
      const d = await partyR.json();
      setParties(d.parties || []);
    }
    if (logR?.ok) {
      const d = await logR.json();
      setAuditLogs(d.logs || []);
    }
    if (otaR?.ok) {
      const otaData = await otaR.json();
      setOtaOverview(otaData);
      if (otaData.rolloutMode) setRolloutMode(otaData.rolloutMode);
      if (otaData.minNativeVersion) setMinNativeVersion(otaData.minNativeVersion);
    }
    if (fleetR?.ok) {
      setMobileFleet(await fleetR.json());
    }
    if (keyR?.ok) {
      const d = await keyR.json();
      setApiKeysStatus(d.keys || []);
    }
    if (adsR?.ok) {
      const d = await adsR.json();
      setAdMetrics(d.slotMetrics || {});
    }
  }, []);

  useEffect(() => {
    void loadAllAdminData();
    void loadCmsData('');
    void handlePingAllServices();
  }, [loadAllAdminData, loadCmsData, handlePingAllServices]);

  const handleSaveSettings = async () => {
    setSettingsSavedMsg(null);
    const resp = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify(settings),
    });
    if (resp.ok) {
      const data = await resp.json();
      setSettings((prev) => ({ ...prev, ...(data.settings || {}) }));
      onSettingsUpdated?.(data.settings);
      setSettingsSavedMsg('Broadcasts, ads, and platform settings saved.');
      setTimeout(() => setSettingsSavedMsg(null), 4000);
      void loadAllAdminData();
    }
  };

  const handleForceCatalogSync = async () => {
    setIsForcingSync(true);
    try {
      const resp = await fetch('/api/admin/catalog/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ force: true, sources: ['moviebox', 'tmdb', 'anilist'], pages: 3 }),
      });
      if (resp.ok) {
        setSyncStatus(await resp.json());
        onCatalogSynced?.();
        void loadAllAdminData();
        void loadCmsData(cmsQuery);
      }
    } finally {
      setIsForcingSync(false);
    }
  };

  const handlePinHero = async (mediaId: string, pin: boolean) => {
    setCmsActionMsg(null);
    const resp = await fetch('/api/admin/cms/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ mediaId, pin }),
    });
    if (resp.ok) {
      setCmsActionMsg(pin ? 'Pinned title to Home Hero Spotlight.' : 'Removed title from Home Hero Spotlight.');
      onCatalogSynced?.();
      void loadCmsData(cmsQuery);
    }
  };

  const handleHideMedia = async (mediaId: string, hide: boolean) => {
    setCmsActionMsg(null);
    const resp = await fetch('/api/admin/cms/hide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ mediaId, hide }),
    });
    if (resp.ok) {
      setCmsActionMsg(hide ? 'Hidden title from Home catalog.' : 'Restored title to Home catalog.');
      onCatalogSynced?.();
      void loadCmsData(cmsQuery);
    }
  };

  const handleRefreshLiveTv = async () => {
    setIsRefreshingLive(true);
    setSourcesActionMsg(null);
    try {
      const resp = await fetch('/api/admin/live/refresh', {
        method: 'POST',
        headers: AuthClient.getAuthHeaders(),
        credentials: 'include',
      });
      if (resp.ok) {
        setSourcesActionMsg('IPTV channels synced & stream health probes updated.');
        void loadAllAdminData();
      }
    } finally {
      setIsRefreshingLive(false);
    }
  };

  const handleToggleSource = async (source: string, enabled: boolean) => {
    setSourcesActionMsg(null);
    const resp = await fetch(`/api/admin/sources/${encodeURIComponent(source)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ enabled }),
    });
    if (resp.ok) {
      setSourcesActionMsg(`Updated source "${source}" to ${enabled ? 'Enabled' : 'Paused'}.`);
      void loadAllAdminData();
    }
  };

  const handleToggleProvider = async (prov: ProviderMetadata) => {
    await fetch(`/api/providers/${encodeURIComponent(prov.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ enabled: !prov.enabled }),
    });
    void loadAllAdminData();
  };

  const handleMoveProvider = async (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= providers.length) return;
    const reordered = [...providers];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, moved);
    setProviders(reordered);
    await fetch('/api/providers/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ orderedIds: reordered.map((p) => p.id) }),
    });
    void loadAllAdminData();
  };

  const handleSetDefaultProvider = async (id: string) => {
    await fetch(`/api/providers/${encodeURIComponent(id)}/default`, {
      method: 'POST',
      headers: AuthClient.getAuthHeaders(),
      credentials: 'include',
    });
    void loadAllAdminData();
  };

  const handleSaveTemplate = async () => {
    if (!editingProvId) return;
    await fetch(`/api/providers/${encodeURIComponent(editingProvId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ config: templateDraft }),
    });
    setEditingProvId(null);
    void loadAllAdminData();
  };

  const handleAddAddon = async () => {
    if (!newAddonName.trim() || !newAddonManifest.trim()) return;
    await fetch('/api/providers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({
        id: `stremio_${Date.now()}`,
        name: newAddonName.trim(),
        priority: providers.length + 1,
        enabled: true,
        isDefault: false,
        supportedMediaTypes: ['movie', 'tv'],
        supportedIdTypes: ['imdb'],
        playbackMethod: 'hls',
        authMethod: 'none',
        availabilityStatus: 'online',
        capabilities: {
          supports4k: true,
          supportsMultiAudio: false,
          supportsWatchPartySync: true,
          supportsDownloads: true,
          supportsProgressPostMessage: false,
          supportsThemeColor: false,
        },
        config: { manifestUrl: newAddonManifest.trim() },
      }),
    });
    setNewAddonName('');
    setNewAddonManifest('');
    void loadAllAdminData();
  };

  const handleUpdateUserRole = async (userId: string, role: string, disabled?: boolean) => {
    await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ role, ...(typeof disabled === 'boolean' ? { disabled } : {}) }),
    });
    void loadAllAdminData();
  };

  const handleUpdateReportStatus = async (id: string, status: 'open' | 'reviewed' | 'resolved') => {
    await fetch(`/api/admin/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ status }),
    });
    void loadAllAdminData();
  };

  const handleRollbackOta = async (channel: 'stable' | 'beta') => {
    setOtaActionMsg(null);
    const resp = await fetch('/api/admin/ota/rollback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ channel }),
    });
    if (resp.ok) {
      const data = await resp.json();
      setOtaActionMsg(`Channel ${channel} rolled back to v${data.rolledBackTo?.version || 'previous'}`);
      void loadAllAdminData();
    } else {
      const err = await resp.json().catch(() => ({}));
      setOtaActionMsg(`Rollback failed: ${err.error || 'No earlier release found'}`);
    }
  };

  const handleSaveOtaSettings = async () => {
    setOtaActionMsg(null);
    const resp = await fetch('/api/admin/ota/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ rolloutMode, minNativeVersion }),
    });
    if (resp.ok) {
      setOtaActionMsg(`OTA rollout policy updated: mode=${rolloutMode}, minNativeVersion=${minNativeVersion}`);
      setTimeout(() => setOtaActionMsg(null), 4000);
      void loadAllAdminData();
    } else {
      setOtaActionMsg('Failed to update OTA settings.');
    }
  };

  const visibleReports = reports.filter((r) => (reportFilter === 'all' ? true : r.status === reportFilter));

  const NAV_GROUPS: Array<{
    groupLabel: string;
    items: Array<{ id: AdminSectionId; label: string; shortLabel: string; icon: typeof Shield }>;
  }> = [
      {
        groupLabel: 'Command & CMS',
        items: [
          { id: 'overview', label: 'Overview & Analytics', shortLabel: 'Overview', icon: BarChart3 },
          { id: 'settings', label: 'Announcements & Updates', shortLabel: 'Broadcast', icon: Megaphone },
          { id: 'catalog', label: 'Catalog & Hero CMS', shortLabel: 'CMS', icon: Database },
          { id: 'ads', label: 'Ads & Monetization', shortLabel: 'Ads', icon: DollarSign },
        ],
      },
      {
        groupLabel: 'Apps & Engines',
        items: [
          { id: 'ota', label: 'Mobile App & OTA', shortLabel: 'OTA', icon: Smartphone },
          { id: 'providers', label: 'Playback Engines', shortLabel: 'Engines', icon: Server },
          { id: 'sources', label: 'Live TV & Sources', shortLabel: 'Live TV', icon: Radio },
        ],
      },
      {
        groupLabel: 'Trust & System',
        items: [
          { id: 'users', label: 'Users & Roles', shortLabel: 'Users', icon: Users },
          { id: 'reports', label: 'DMCA & Reports', shortLabel: 'Reports', icon: Inbox },
          { id: 'operations', label: 'System Health & Audit', shortLabel: 'System', icon: Activity },
        ],
      },
    ];

  const ALL_TABS = NAV_GROUPS.flatMap((g) => g.items);
  const activeTabObj = ALL_TABS.find((t) => t.id === section) || ALL_TABS[0];

  const dailySeries: Array<{ date: string; label: string; pageViews: number; playStarts: number }> =
    Array.isArray(analytics?.dailySeries) ? analytics.dailySeries : [];
  const maxDailyViews = Math.max(1, ...dailySeries.map((d) => Math.max(d.pageViews, d.playStarts)));

  const webClients = analytics?.platformSplit?.web ?? mobileFleet?.platformSplit?.web ?? 0;
  const androidClients = analytics?.platformSplit?.android ?? mobileFleet?.platformSplit?.android ?? 0;
  const totalPlatformClients = Math.max(1, webClients + androidClients);

  return (
    <div
      data-testid="admin-dashboard"
      className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-10 text-[#F4F1EA]"
    >
      {/* Mobile & Tablet Sticky Header (< 1024px) */}
      <div className="lg:hidden sticky top-16 z-30 mb-4 p-3 rounded-2xl bg-[#12151C]/95 backdrop-blur-xl border border-white/10 flex items-center justify-between gap-2 shadow-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="admin-mobile-drawer-btn"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Admin Navigation Drawer"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F4F1EA] cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#E11D48] block">
              OTT Admin Console
            </span>
            <span className="text-sm font-bold text-[#F4F1EA] truncate block">{activeTabObj.label}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadAllAdminData()}
            aria-label="Refresh Admin Data"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#F4F1EA] cursor-pointer"
          >
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign Out"
            className="min-h-[44px] px-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>

      {/* Mobile Slide-Out Drawer (< 1024px) */}
      {mobileMenuOpen && (
        <div
          data-testid="admin-mobile-drawer"
          className="lg:hidden mb-4 p-3 rounded-2xl bg-[#12151C] border border-white/15 space-y-3 shadow-2xl"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.groupLabel} className="space-y-1.5">
              <p className="px-2 text-[10px] font-mono uppercase tracking-wider text-[#8E95A5]">
                {group.groupLabel}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {group.items.map((t) => {
                  const Icon = t.icon;
                  const active = section === t.id;
                  return (
                    <button
                      key={`mob-${t.id}`}
                      type="button"
                      onClick={() => {
                        setSection(t.id);
                        setMobileMenuOpen(false);
                      }}
                      className={cn(
                        'min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold border text-left cursor-pointer transition-colors',
                        active
                          ? 'bg-[#E11D48] text-white border-[#E11D48]'
                          : 'bg-[#08090C] text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Icon size={15} className="shrink-0" />
                        <span className="truncate">{t.label}</span>
                      </span>
                      {t.id === 'reports' && analytics?.openReportsCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-[#F59E0B] text-[10px] font-mono">
                          {analytics.openReportsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Desktop Split Shell (>= 1024px): Fixed Left Sidebar + Fluid Content Pane */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <aside
          data-testid="admin-desktop-sidebar"
          className="hidden lg:flex flex-col w-64 shrink-0 sticky top-24 p-4 rounded-3xl bg-[#12151C] border border-white/10 space-y-5 shadow-2xl"
        >
          <div className="flex items-center gap-3 pb-3 border-b border-white/10">
            <div className="p-2 rounded-xl bg-[#E11D48]/20 text-[#E11D48] border border-[#E11D48]/30 shrink-0">
              <Shield size={18} />
            </div>
            <div className="min-w-0">
              <p className="font-editorial text-sm font-bold text-[#F4F1EA] truncate">OTT Command</p>
              <p className="text-[10px] font-mono text-[#8E95A5] truncate">{adminUser.email}</p>
            </div>
          </div>

          <nav className="space-y-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.groupLabel} className="space-y-1">
                <p className="px-2.5 text-[10px] font-mono uppercase tracking-wider text-[#8E95A5]">
                  {group.groupLabel}
                </p>
                {group.items.map((t) => {
                  const Icon = t.icon;
                  const active = section === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`admin-tab-${t.id}`}
                      onClick={() => setSection(t.id)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left',
                        active
                          ? 'bg-[#E11D48] text-white shadow-md shadow-rose-950/30'
                          : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon size={14} className="shrink-0" />
                        <span className="truncate">{t.label}</span>
                      </span>
                      {t.id === 'reports' && analytics?.openReportsCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-[#F59E0B] text-[10px] font-mono">
                          {analytics.openReportsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              className="w-full px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Refresh Telemetry</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut size={13} />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Desktop Section Header */}
          <div className="hidden lg:flex items-center justify-between p-5 rounded-3xl bg-[#12151C] border border-white/10">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
                VelCine Production OTT Console
              </span>
              <h1 className="font-editorial text-2xl font-bold text-[#F4F1EA]">{activeTabObj.label}</h1>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
              RBAC Active • Live Store
            </span>
          </div>

          {/* SECTION 1: Overview & Analytics */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
                {[
                  { label: 'Page Views (24h)', value: analytics?.pageViews24h ?? 0, testId: 'stat-page-views' },
                  { label: 'Page Views (7d)', value: analytics?.pageViews7d ?? 0 },
                  { label: 'Active Sessions', value: analytics?.activeSessions24h ?? 0 },
                  { label: 'Registered Users', value: analytics?.registeredUsers ?? users.length },
                  { label: 'Play Starts', value: analytics?.playStartsTotal ?? 0 },
                  { label: 'Open Reports', value: analytics?.openReportsCount ?? 0 },
                ].map((card) => (
                  <div
                    key={card.label}
                    data-testid={card.testId}
                    className="p-4 rounded-2xl bg-[#12151C] border border-white/10"
                  >
                    <span className="text-[11px] font-mono text-[#8E95A5] block">{card.label}</span>
                    <span className="text-2xl font-editorial font-bold text-[#F4F1EA] mt-1 block">
                      {card.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* Responsive 7-Day SVG Activity Chart + Platform Split */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#F4F1EA]">7-Day Page Views &amp; Play Starts</h3>
                      <p className="text-[11px] text-[#8E95A5]">Public viewer traffic (admin routes excluded)</p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono">
                      <span className="flex items-center gap-1 text-[#E11D48]">
                        <span className="w-2 h-2 rounded-full bg-[#E11D48]" /> Views
                      </span>
                      <span className="flex items-center gap-1 text-[#F59E0B]">
                        <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Plays
                      </span>
                    </div>
                  </div>
                  <div className="w-full overflow-hidden">
                    <svg viewBox="0 0 420 120" className="w-full h-32">
                      {(dailySeries.length > 0
                        ? dailySeries
                        : [{ label: 'Today', pageViews: analytics?.pageViews24h ?? 0, playStarts: analytics?.playStarts24h ?? 0 }]
                      ).map((d, i, arr) => {
                        const slotW = 420 / Math.max(1, arr.length);
                        const xBase = i * slotW + slotW * 0.2;
                        const barW = Math.max(8, Math.min(18, slotW * 0.25));
                        const hViews = Math.max(3, Math.round((d.pageViews / maxDailyViews) * 82));
                        const hPlays = Math.max(2, Math.round((d.playStarts / maxDailyViews) * 82));
                        return (
                          <g key={d.label + i}>
                            <rect
                              x={xBase}
                              y={94 - hViews}
                              width={barW}
                              height={hViews}
                              rx={3}
                              fill="#E11D48"
                              opacity={0.88}
                            />
                            <rect
                              x={xBase + barW + 4}
                              y={94 - hPlays}
                              width={barW}
                              height={hPlays}
                              rx={3}
                              fill="#F59E0B"
                              opacity={0.92}
                            />
                            <text
                              x={xBase + barW}
                              y={112}
                              textAnchor="middle"
                              fill="#8E95A5"
                              fontSize="9"
                              fontFamily="monospace"
                            >
                              {d.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* Web vs Android Platform Split */}
                <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F4F1EA]">Platform Split</h3>
                    <p className="text-[11px] text-[#8E95A5]">Active devices connected in last 7 days</p>
                  </div>
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-[#F4F1EA]">Web Browsers</span>
                        <span className="text-sky-400">{webClients}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-sky-400 rounded-full"
                          style={{ width: `${Math.round((webClients / totalPlatformClients) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-[#F4F1EA]">Android App</span>
                        <span className="text-emerald-400">{androidClients}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 rounded-full"
                          style={{ width: `${Math.round((androidClients / totalPlatformClients) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Telemetry Breakdowns: Top Pages, Most Watched, Top Searches, Zero-Result Gaps */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold">Top Viewed Pages</h3>
                  <div className="space-y-2 text-xs">
                    {(analytics?.topPages || []).length === 0 ? (
                      <p className="text-[#8E95A5]">No public page views tracked yet.</p>
                    ) : (
                      (analytics.topPages as any[]).map((row) => (
                        <div key={row.path} className="flex justify-between gap-2 font-mono border-b border-white/5 pb-1.5">
                          <span className="text-[#F4F1EA] truncate">{row.path}</span>
                          <span className="text-[#F59E0B] shrink-0">{row.views}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold">Most Watched Titles</h3>
                  <div className="space-y-2 text-xs">
                    {(analytics?.topWatchedTitles || []).length === 0 ? (
                      <p className="text-[#8E95A5]">No playback starts recorded yet.</p>
                    ) : (
                      (analytics.topWatchedTitles as any[]).map((row) => (
                        <div key={row.mediaItemId} className="flex justify-between gap-2 font-mono border-b border-white/5 pb-1.5">
                          <span className="text-[#F4F1EA] truncate">{row.title}</span>
                          <span className="text-[#E11D48] shrink-0">{row.count}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold">Top Search Queries</h3>
                  <div className="space-y-2 text-xs">
                    {(analytics?.topSearches || []).length === 0 ? (
                      <p className="text-[#8E95A5]">No search queries logged yet.</p>
                    ) : (
                      (analytics.topSearches as any[]).map((row) => (
                        <div key={row.query} className="flex justify-between gap-2 font-mono border-b border-white/5 pb-1.5">
                          <span className="text-[#F4F1EA] truncate">{row.query}</span>
                          <span className="text-emerald-400 shrink-0">{row.count}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div data-testid="admin-zero-result-searches" className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold">Zero-Result Searches</h3>
                  <div className="space-y-2 text-xs">
                    {(analytics?.zeroResultSearches || []).length === 0 ? (
                      <p className="text-[#8E95A5]">0 catalog gaps detected this week.</p>
                    ) : (
                      (analytics.zeroResultSearches as any[]).map((row) => (
                        <div key={`zero-${row.query}`} className="flex justify-between gap-2 font-mono border-b border-white/5 pb-1.5">
                          <span className="text-rose-300 truncate">{row.query}</span>
                          <span className="text-[#F59E0B] shrink-0">{row.count}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Most-Watched Genres */}
              <div
                data-testid="audience-genre-insights"
                className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F4F1EA]">Most-Watched Genres</h3>
                    <p className="text-xs text-[#8E95A5]">Horizontal share computed from verified playback starts.</p>
                  </div>
                  <span className="text-[11px] font-mono text-[#F59E0B] px-2.5 py-1 rounded-full bg-[#F59E0B]/10 border border-[#F59E0B]/20">
                    7-Day Rolling Share
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {((analytics?.mostWatchedGenres as any[]) || []).map((item, idx) => {
                    const colors = ['#E11D48', '#F59E0B', '#38BDF8', '#10B981', '#A855F7', '#EC4899'];
                    const accent = colors[idx % colors.length];
                    return (
                      <div key={item.genre} className="p-3.5 rounded-xl bg-[#08090C] border border-white/5 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#F4F1EA] truncate">{item.genre}</span>
                          <span className="font-mono text-[#8E95A5]">{item.percentage}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(item.percentage, 5)}%`, backgroundColor: accent }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-[#8E95A5] block">
                          {item.count} play starts recorded
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: Announcements, Update Modals, Maintenance & Settings */}
          {section === 'settings' && (
            <div className="p-5 sm:p-6 rounded-2xl bg-[#12151C] border border-white/10 space-y-5 max-w-4xl">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Megaphone size={16} className="text-[#F59E0B]" />
                <span>Announcements, What&apos;s New &amp; Maintenance</span>
              </div>

              {settingsSavedMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 size={14} />
                  <span>{settingsSavedMsg}</span>
                </div>
              )}

              <div className="space-y-4">
                {/* Top Announcement Banner */}
                <div className="p-4 rounded-2xl bg-[#08090C] border border-white/10 space-y-3">
                  <PillToggle
                    checked={settings.announcementEnabled}
                    onChange={(next) => setSettings({ ...settings, announcementEnabled: next })}
                    label="Show Top Announcement Banner"
                    description="Displays a dismissible global notice strip across target clients."
                    testId="toggle-announcement-banner"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="sm:col-span-2 space-y-1 text-xs">
                      <span className="text-[#8E95A5]">Announcement Banner Message</span>
                      <input
                        type="text"
                        data-testid="announcement-text-input"
                        value={settings.announcementText}
                        onChange={(e) => setSettings({ ...settings, announcementText: e.target.value })}
                        placeholder="e.g. Scheduled upgrade tonight at 02:00 UTC"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[#8E95A5]">Target Platform</span>
                      <select
                        value={settings.announcementTarget || 'all'}
                        onChange={(e) => setSettings({ ...settings, announcementTarget: e.target.value as any })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                      >
                        <option value="all">All Clients (Web + Android)</option>
                        <option value="web">Web Only</option>
                        <option value="android">Android Only</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* What's New Modal Broadcast */}
                <div className="p-4 rounded-2xl bg-[#08090C] border border-white/10 space-y-3">
                  <PillToggle
                    checked={Boolean(settings.whatsNewEnabled)}
                    onChange={(next) => setSettings({ ...settings, whatsNewEnabled: next })}
                    label="Show What's New Update Modal"
                    description="Shows a versioned release modal once per version to targeted clients."
                    testId="toggle-whats-new-modal"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[#8E95A5]">Release Version Tag</span>
                      <input
                        type="text"
                        value={settings.whatsNewVersion || ''}
                        onChange={(e) => setSettings({ ...settings, whatsNewVersion: e.target.value })}
                        placeholder="0.2.0"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA] font-mono"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[#8E95A5]">Modal Title</span>
                      <input
                        type="text"
                        value={settings.whatsNewTitle || ''}
                        onChange={(e) => setSettings({ ...settings, whatsNewTitle: e.target.value })}
                        placeholder="Faster 4K Player & Taste Tuner"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[#8E95A5]">Target Audience</span>
                      <select
                        value={settings.whatsNewTarget || 'all'}
                        onChange={(e) => setSettings({ ...settings, whatsNewTarget: e.target.value as any })}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                      >
                        <option value="all">All</option>
                        <option value="web">Web</option>
                        <option value="android">Android</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#8E95A5]">Highlights / Changelog Body</span>
                    <textarea
                      rows={2}
                      value={settings.whatsNewBody || ''}
                      onChange={(e) => setSettings({ ...settings, whatsNewBody: e.target.value })}
                      placeholder="Describe new features, performance upgrades, or APK highlights..."
                      className="w-full px-3 py-2 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                    />
                  </label>
                </div>

                {/* Maintenance & Feature Switches */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <PillToggle
                    checked={settings.maintenanceMode}
                    onChange={(next) => setSettings({ ...settings, maintenanceMode: next })}
                    label="Maintenance Mode Screen"
                    description="Public routes show maintenance screen; /admin/* always bypasses."
                  />
                  <PillToggle
                    checked={settings.allowGuestBrowsing}
                    onChange={(next) => setSettings({ ...settings, allowGuestBrowsing: next })}
                    label="Allow Guest Browsing"
                  />
                  {(['watchParty', 'syncAi', 'downloads'] as const).map((flagKey) => (
                    <PillToggle
                      key={flagKey}
                      checked={settings.featureFlags[flagKey]}
                      onChange={(next) =>
                        setSettings({
                          ...settings,
                          featureFlags: { ...settings.featureFlags, [flagKey]: next },
                        })
                      }
                      label={`Feature: ${flagKey === 'watchParty' ? 'Watch Party' : flagKey === 'syncAi' ? 'Sync AI' : 'Downloads'
                        }`}
                    />
                  ))}
                </div>

                {settings.maintenanceMode && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#8E95A5]">Custom Maintenance Message</span>
                    <input
                      type="text"
                      value={settings.maintenanceMessage || ''}
                      onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
                      placeholder="Scheduled database upgrade in progress. Back shortly."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                    />
                  </label>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-[#8E95A5]">Default Preferred Video Quality</span>
                    <select
                      value={settings.defaultQuality}
                      onChange={(e) => setSettings({ ...settings, defaultQuality: e.target.value as any })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                    >
                      <option value="Auto">Auto</option>
                      <option value="4K">4K</option>
                      <option value="1080p">1080p</option>
                      <option value="720p">720p</option>
                    </select>
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-[#8E95A5]">Default Audio Language</span>
                    <select
                      value={settings.defaultAudioLanguage}
                      onChange={(e) => setSettings({ ...settings, defaultAudioLanguage: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                    >
                      <option value="en">English</option>
                      <option value="original">Original Audio</option>
                      <option value="hi">Hindi</option>
                      <option value="ja">Japanese</option>
                    </select>
                  </label>
                </div>

                {/* Brand Identity & 4 Logos + GIF */}
                <div
                  data-testid="admin-brand-logo-manager"
                  className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#F4F1EA]">Website Logo &amp; Brand Icon</p>
                      <p className="text-[11px] text-[#8E95A5]">
                        Select from 4 curated VelCine emblems or upload a custom animated GIF / PNG / SVG logo.
                      </p>
                    </div>
                    <div className="px-3 py-1.5 rounded-lg bg-[#12151C] border border-white/10">
                      <VelCineBrandMark
                        preset={settings.brandLogoPreset || 'vanguard-blade'}
                        customUrl={settings.brandCustomLogoUrl}
                        size={26}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {BRAND_LOGO_OPTIONS.map((opt) => {
                      const active = (settings.brandLogoPreset || 'vanguard-blade') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`brand-preset-${opt.id}`}
                          onClick={() => setSettings({ ...settings, brandLogoPreset: opt.id })}
                          className={cn(
                            'min-h-[44px] flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer',
                            active
                              ? 'bg-[#E11D48]/15 border-[#E11D48] text-[#F4F1EA]'
                              : 'bg-[#12151C] border-white/10 text-[#8E95A5] hover:border-white/25 hover:text-[#F4F1EA]'
                          )}
                        >
                          <VelCineLogoIcon preset={opt.id} size={34} />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F4F1EA] truncate">{opt.name}</p>
                            <p className="text-[10px] text-[#8E95A5] truncate">{opt.subtitle}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#F4F1EA]">Custom Logo / Animated GIF</span>
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, brandLogoPreset: 'custom' })}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[10px] font-mono cursor-pointer border',
                          settings.brandLogoPreset === 'custom'
                            ? 'bg-[#E11D48] text-white border-[#E11D48]'
                            : 'bg-white/5 text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
                        )}
                      >
                        {settings.brandLogoPreset === 'custom' ? 'Active: Custom Media' : 'Use Custom Media'}
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        data-testid="brand-custom-logo-url"
                        value={settings.brandCustomLogoUrl || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            brandCustomLogoUrl: e.target.value,
                            brandLogoPreset: e.target.value.trim() ? 'custom' : settings.brandLogoPreset,
                          })
                        }
                        placeholder="https://example.com/velcine-animated-logo.gif"
                        className="flex-1 px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] font-mono"
                      />
                      <label className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-[#F4F1EA] cursor-pointer text-center shrink-0">
                        Upload GIF / PNG
                        <input
                          type="file"
                          accept="image/gif,image/png,image/svg+xml,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 512 * 1024) {
                              setSettingsSavedMsg('Logo file must be under 512 KB.');
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setSettings((prev) => ({
                                  ...prev,
                                  brandLogoPreset: 'custom',
                                  brandCustomLogoUrl: reader.result as string,
                                }));
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="save-site-settings-btn"
                  onClick={handleSaveSettings}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Save Settings &amp; Broadcasts
                </button>
              </div>
            </div>
          )}

          {/* SECTION 3: Catalog & Hero CMS */}
          {section === 'catalog' && (
            <div data-testid="admin-cms-section" className="space-y-5">
              <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-editorial text-lg font-bold">Catalog Sync &amp; Hero CMS</h3>
                  <p className="text-xs text-[#8E95A5] font-mono">
                    Last Sync: {syncStatus?.lastSyncedAt ? new Date(syncStatus.lastSyncedAt).toLocaleString() : 'Active'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="force-sync-catalog-btn"
                  onClick={handleForceCatalogSync}
                  disabled={isForcingSync}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} className={isForcingSync ? 'animate-spin' : ''} />
                  <span>{isForcingSync ? 'Syncing Catalog...' : 'Force Sync Latest Catalog'}</span>
                </button>
              </div>

              {cmsActionMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 size={14} />
                  <span>{cmsActionMsg}</span>
                </div>
              )}

              {syncStatus?.counts && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Unique Titles', value: syncStatus.counts.total },
                    { label: 'Movies', value: syncStatus.counts.movies },
                    { label: 'TV Series', value: syncStatus.counts.tv },
                    { label: 'Anime / Donghua', value: `${syncStatus.counts.anime} / ${syncStatus.counts.donghua ?? 0}` },
                  ].map((stat) => (
                    <div key={stat.label} className="p-4 rounded-2xl bg-[#12151C] border border-white/10">
                      <span className="text-[11px] font-mono text-[#8E95A5] block">{stat.label}</span>
                      <span className="text-xl font-bold text-[#F4F1EA] mt-1 block">{stat.value}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Search & Pin/Hide Manager */}
              <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-[#F4F1EA]">Pin to Home Hero &amp; Hide Broken Titles</h4>
                    <p className="text-xs text-[#8E95A5]">
                      Pinned ({cmsData.pinnedHeroIds.length}) • Hidden ({cmsData.hiddenMediaIds.length})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-64">
                      <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
                      <input
                        type="text"
                        data-testid="cms-search-input"
                        value={cmsQuery}
                        onChange={(e) => setCmsQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void loadCmsData(cmsQuery);
                        }}
                        placeholder="Search catalog title or ID..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadCmsData(cmsQuery)}
                      className="min-h-[38px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                    >
                      Search
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {cmsData.candidates.map((item) => {
                    const isPinned = cmsData.pinnedHeroIds.includes(item.id);
                    const isHidden = cmsData.hiddenMediaIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-[#08090C] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#F4F1EA] truncate">{item.title}</span>
                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-[#F59E0B] uppercase">
                              {item.mediaSubtype || item.mediaType}
                            </span>
                            {isPinned && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[#F59E0B] text-[10px] font-mono">
                                HERO PINNED
                              </span>
                            )}
                            {isHidden && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-mono">
                                HIDDEN
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-[#8E95A5] truncate">
                            {item.id} • {item.releaseYear}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handlePinHero(item.id, !isPinned)}
                            className={cn(
                              'min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer border',
                              isPinned
                                ? 'bg-[#F59E0B] text-[#08090C] border-[#F59E0B]'
                                : 'bg-white/5 text-[#F4F1EA] border-white/10 hover:bg-white/15'
                            )}
                          >
                            <Pin size={12} />
                            <span>{isPinned ? 'Unpin Hero' : 'Pin Hero'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleHideMedia(item.id, !isHidden)}
                            className={cn(
                              'min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer border',
                              isHidden
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            )}
                          >
                            {isHidden ? <Eye size={12} /> : <EyeOff size={12} />}
                            <span>{isHidden ? 'Restore' : 'Hide'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: Ads & Monetization Manager */}
          {section === 'ads' && (
            <div data-testid="admin-ads-section" className="space-y-5">
              {settingsSavedMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 size={14} />
                  <span>{settingsSavedMsg}</span>
                </div>
              )}

              <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-editorial text-lg font-bold">Ads &amp; Monetization Controls</h3>
                    <p className="text-xs text-[#8E95A5]">
                      Manage direct sponsor slots, AdMob credentials, platform kill-switches, and live CTR.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Ads Config
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <PillToggle
                    checked={Boolean(settings.adsConfig?.webAdsEnabled)}
                    onChange={(next) =>
                      setSettings((s) => ({
                        ...s,
                        adsConfig: { ...s.adsConfig!, webAdsEnabled: next },
                      }))
                    }
                    label="Web Ads Master Switch"
                    testId="toggle-web-ads"
                  />
                  <PillToggle
                    checked={Boolean(settings.adsConfig?.androidAdsEnabled)}
                    onChange={(next) =>
                      setSettings((s) => ({
                        ...s,
                        adsConfig: { ...s.adsConfig!, androidAdsEnabled: next },
                      }))
                    }
                    label="Android Ads Master Switch"
                    testId="toggle-android-ads"
                  />
                  <PillToggle
                    checked={settings.adsConfig?.adFreeForAdminAndVip !== false}
                    onChange={(next) =>
                      setSettings((s) => ({
                        ...s,
                        adsConfig: { ...s.adsConfig!, adFreeForAdminAndVip: next },
                      }))
                    }
                    label="Admin / VIP Ad-Free"
                  />
                </div>

                {/* AdMob Native IDs */}
                <div className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-[#F59E0B]">
                    Android AdMob Placement IDs
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {[
                      { key: 'admobAppId', label: 'AdMob App ID', placeholder: 'ca-app-pub-xxxxxxxxxxxxxxxx~yyyyyyyyyy' },
                      { key: 'admobBannerId', label: 'Banner Unit ID', placeholder: 'ca-app-pub-xxxxxxxxxxxxxxxx/1111111111' },
                      { key: 'admobInterstitialId', label: 'Interstitial Unit ID', placeholder: 'ca-app-pub-xxxxxxxxxxxxxxxx/2222222222' },
                      { key: 'admobRewardedId', label: 'Rewarded Unit ID', placeholder: 'ca-app-pub-xxxxxxxxxxxxxxxx/3333333333' },
                    ].map((field) => (
                      <label key={field.key} className="space-y-1">
                        <span className="text-[#8E95A5]">{field.label}</span>
                        <input
                          type="text"
                          value={(settings.adsConfig as any)?.[field.key] || ''}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              adsConfig: { ...s.adsConfig!, [field.key]: e.target.value },
                            }))
                          }
                          placeholder={field.placeholder}
                          className="w-full px-3 py-2 rounded-lg bg-[#12151C] border border-white/10 font-mono text-xs text-[#F4F1EA]"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* 5 Direct Sponsor Placements + Real CTR */}
                <div className="space-y-3">
                  {AD_SLOT_META.map((slotMeta) => {
                    const slotCfg = settings.adsConfig?.slots?.[slotMeta.id] || {
                      enabled: false,
                      sponsorName: '',
                      headline: '',
                      imageUrl: '',
                      targetUrl: '',
                      ctaLabel: 'Learn More',
                    };
                    const stats = adMetrics[slotMeta.id] || { impressions: 0, clicks: 0, ctrPct: 0 };
                    const updateSlot = (patch: Partial<AdSlotConfigState>) => {
                      setSettings((s) => ({
                        ...s,
                        adsConfig: {
                          ...s.adsConfig!,
                          slots: {
                            ...(s.adsConfig?.slots || {}),
                            [slotMeta.id]: { ...slotCfg, ...patch },
                          },
                        },
                      }));
                    };

                    return (
                      <div key={slotMeta.id} className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#F4F1EA]">{slotMeta.label}</p>
                            <p className="text-[11px] text-[#8E95A5]">{slotMeta.hint}</p>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] font-mono">
                            <span className="px-2 py-0.5 rounded bg-white/5 text-[#8E95A5]">
                              Impr: <strong className="text-[#F4F1EA]">{stats.impressions}</strong>
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white/5 text-[#8E95A5]">
                              Clicks: <strong className="text-[#F59E0B]">{stats.clicks}</strong>
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                              CTR: {stats.ctrPct}%
                            </span>
                          </div>
                        </div>

                        <PillToggle
                          checked={slotCfg.enabled}
                          onChange={(next) => updateSlot({ enabled: next })}
                          label={`Enable ${slotMeta.id}`}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                          <input
                            type="text"
                            value={slotCfg.sponsorName}
                            onChange={(e) => updateSlot({ sponsorName: e.target.value })}
                            placeholder="Sponsor Name"
                            className="px-3 py-2 rounded-lg bg-[#12151C] border border-white/10 text-[#F4F1EA]"
                          />
                          <input
                            type="text"
                            value={slotCfg.headline}
                            onChange={(e) => updateSlot({ headline: e.target.value })}
                            placeholder="Sponsor Headline"
                            className="px-3 py-2 rounded-lg bg-[#12151C] border border-white/10 text-[#F4F1EA]"
                          />
                          <input
                            type="url"
                            value={slotCfg.targetUrl}
                            onChange={(e) => updateSlot({ targetUrl: e.target.value })}
                            placeholder="https://sponsor.example"
                            className="px-3 py-2 rounded-lg bg-[#12151C] border border-white/10 text-[#F4F1EA]"
                          />
                          <input
                            type="text"
                            value={slotCfg.ctaLabel}
                            onChange={(e) => updateSlot({ ctaLabel: e.target.value })}
                            placeholder="CTA (e.g. Watch Promo)"
                            className="px-3 py-2 rounded-lg bg-[#12151C] border border-white/10 text-[#F4F1EA]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: Providers & Engines (w/ Up/Down Reordering) */}
          {section === 'providers' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#12151C] border border-white/10 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newAddonName}
                  onChange={(e) => setNewAddonName(e.target.value)}
                  placeholder="Addon Name"
                  className="px-3 py-2 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] w-44"
                />
                <input
                  type="text"
                  value={newAddonManifest}
                  onChange={(e) => setNewAddonManifest(e.target.value)}
                  placeholder="https://addon.example/manifest.json"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                />
                <button
                  type="button"
                  onClick={handleAddAddon}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E11D48] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Stremio Addon</span>
                </button>
              </div>

              <div className="space-y-3">
                {providers.map((prov, idx) => {
                  const hr = healthRecords.find((h) => h.providerId === prov.id);
                  const isEditing = editingProvId === prov.id;
                  return (
                    <div key={prov.id} className="p-4 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{prov.name}</p>
                          <p className="text-[11px] font-mono text-[#8E95A5]">
                            Priority #{prov.priority} • {prov.playbackMethod.toUpperCase()} •{' '}
                            {hr ? `${hr.availabilityStatus} (${hr.avgLatencyMs}ms)` : prov.availabilityStatus}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMoveProvider(idx, -1)}
                            aria-label={`Move ${prov.name} up`}
                            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === providers.length - 1}
                            onClick={() => void handleMoveProvider(idx, 1)}
                            aria-label={`Move ${prov.name} down`}
                            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetDefaultProvider(prov.id)}
                            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-[#F59E0B] cursor-pointer"
                            title="Set Default"
                          >
                            <Star size={14} fill={prov.isDefault ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) setEditingProvId(null);
                              else {
                                setEditingProvId(prov.id);
                                setTemplateDraft({
                                  originUrl: prov.config.originUrl || '',
                                  movieTemplate: prov.config.movieTemplate || '',
                                  tvTemplate: prov.config.tvTemplate || '',
                                  animeTemplate: prov.config.animeTemplate || '',
                                  manifestUrl: prov.config.manifestUrl || '',
                                });
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                          >
                            {isEditing ? 'Cancel' : 'Edit Templates'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleProvider(prov)}
                            className={cn(
                              'px-3 py-1.5 rounded-lg font-mono cursor-pointer',
                              prov.enabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-[#8E95A5]'
                            )}
                          >
                            {prov.enabled ? 'ENABLED' : 'DISABLED'}
                          </button>
                        </div>
                      </div>
                      {isEditing && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                          <input
                            type="text"
                            value={templateDraft.originUrl}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, originUrl: e.target.value })}
                            placeholder="Origin URL"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10"
                          />
                          <input
                            type="text"
                            value={templateDraft.manifestUrl}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, manifestUrl: e.target.value })}
                            placeholder="Manifest URL"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10"
                          />
                          <input
                            type="text"
                            value={templateDraft.movieTemplate}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, movieTemplate: e.target.value })}
                            placeholder="Movie Template"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10"
                          />
                          <input
                            type="text"
                            value={templateDraft.tvTemplate}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, tvTemplate: e.target.value })}
                            placeholder="TV Template"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10"
                          />
                          <button
                            type="button"
                            onClick={handleSaveTemplate}
                            className="px-4 py-2 rounded-lg bg-[#E11D48] text-white font-semibold cursor-pointer"
                          >
                            Save Template Config
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 6: Live TV & Legal Metadata Sources */}
          {section === 'sources' && (
            <div className="space-y-6" data-testid="admin-sources-panel">
              {sourcesActionMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 size={14} />
                  <span>{sourcesActionMsg}</span>
                </div>
              )}

              <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-editorial text-lg font-bold">Live TV Channel Health &amp; IPTV Sync</h3>
                    <p className="text-xs text-[#8E95A5]">
                      Channels failing browser CORS checks remain accessible with &ldquo;Best on Android App&rdquo; badges.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="refresh-live-tv-btn"
                    onClick={() => void handleRefreshLiveTv()}
                    disabled={isRefreshingLive}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={isRefreshingLive ? 'animate-spin' : ''} />
                    <span>{isRefreshingLive ? 'Syncing IPTV...' : 'Sync IPTV Channels Now'}</span>
                  </button>
                </div>

                {sourcesStatus?.liveTv && (
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                    {[
                      { label: 'Active Channels', value: sourcesStatus.liveTv.totalChannels ?? 0 },
                      { label: 'India Channels', value: sourcesStatus.liveTv.indiaChannels ?? 0 },
                      { label: 'Categories', value: sourcesStatus.liveTv.categoriesCount ?? 0 },
                      { label: 'Browser Healthy', value: sourcesStatus.liveTv.healthyCount ?? 0 },
                      { label: 'Android Badged', value: sourcesStatus.liveTv.androidOnlyCount ?? 0 },
                      { label: 'Degraded / Dead', value: `${sourcesStatus.liveTv.degradedCount ?? 0} / ${sourcesStatus.liveTv.deadCount ?? 0}` },
                    ].map((stat) => (
                      <div key={stat.label} className="p-3.5 rounded-xl bg-[#08090C] border border-white/10">
                        <span className="text-[11px] font-mono text-[#8E95A5] block">{stat.label}</span>
                        <span className="text-lg font-bold text-[#F4F1EA] mt-1 block">{stat.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <label className="text-xs font-mono text-[#8E95A5] block">
                    Custom IPTV M3U Playlist URL (optional; augments iptv-org India + Global index)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="url"
                      data-testid="admin-iptv-m3u-input"
                      value={settings.iptvPlaylistUrl ?? ''}
                      onChange={(e) => setSettings((s) => ({ ...s, iptvPlaylistUrl: e.target.value }))}
                      placeholder="https://iptv-org.github.io/iptv/index.m3u"
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                    />
                    <button
                      type="button"
                      data-testid="save-iptv-m3u-btn"
                      onClick={async () => {
                        await handleSaveSettings();
                        await handleRefreshLiveTv();
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-xs font-semibold cursor-pointer"
                    >
                      Save M3U &amp; Sync
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <label className="text-xs font-mono text-[#8E95A5] block">
                    EPG XMLTV URL (leave empty to cleanly hide the Now/Next EPG strip on /live)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="url"
                      data-testid="admin-epg-url-input"
                      value={settings.epgXmltvUrl ?? sourcesStatus?.epgXmltvUrl ?? ''}
                      onChange={(e) => setSettings((s) => ({ ...s, epgXmltvUrl: e.target.value }))}
                      placeholder="https://example.org/guide.xml"
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                    />
                    <button
                      type="button"
                      data-testid="save-epg-url-btn"
                      onClick={() => void handleSaveSettings()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-xs font-semibold cursor-pointer"
                    >
                      Save EPG Config
                    </button>
                  </div>
                </div>
              </div>

              {/* Legal Metadata Sources */}
              <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                <h3 className="font-editorial text-lg font-bold">Legal Metadata Sources &amp; Rate Limits</h3>
                <div className="space-y-2.5">
                  {Array.isArray(sourcesStatus?.sources) && sourcesStatus.sources.length > 0 ? (
                    sourcesStatus.sources.map((src: any) => {
                      const isJikan = String(src.source || '').toLowerCase() === 'jikan';
                      const enabled = src.enabled !== false;
                      return (
                        <div
                          key={src.source}
                          className="p-3.5 rounded-xl bg-[#08090C] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#F4F1EA] capitalize">{src.source}</p>
                            <p className="text-[11px] font-mono text-[#8E95A5]">
                              Requests: {src.requestCount ?? 0} • Errors: {src.errorCount ?? 0} • Circuit:{' '}
                              {src.circuitOpen ? 'OPEN' : 'CLOSED'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded text-[11px] font-mono',
                                enabled && !src.circuitOpen
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              )}
                            >
                              {enabled ? 'Enabled' : 'Paused'}
                            </span>
                            {isJikan && (
                              <button
                                type="button"
                                data-testid="toggle-jikan-source"
                                onClick={() => void handleToggleSource('jikan', !enabled)}
                                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                              >
                                {enabled ? 'Pause Jikan' : 'Enable Jikan'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-3.5 rounded-xl bg-[#08090C] border border-white/10 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#F4F1EA]">Jikan (MyAnimeList) Adapter</p>
                        <p className="text-[11px] font-mono text-[#8E95A5]">Toggle availability at runtime</p>
                      </div>
                      <button
                        type="button"
                        data-testid="toggle-jikan-source"
                        onClick={() => void handleToggleSource('jikan', !(settings.jikanEnabled ?? true))}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                      >
                        {settings.jikanEnabled ?? true ? 'Pause Jikan' : 'Enable Jikan'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 7: Users & Roles */}
          {section === 'users' && (
            <div className="rounded-2xl bg-[#12151C] border border-white/10 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#8E95A5] font-mono">
                  <tr>
                    <th className="p-3.5">Email</th>
                    <th className="p-3.5">Name</th>
                    <th className="p-3.5">Role</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-b border-white/5">
                      <td className="p-3.5 font-mono">{u.email}</td>
                      <td className="p-3.5">{u.username}</td>
                      <td className="p-3.5">
                        <select
                          value={u.role}
                          onChange={(e) => void handleUpdateUserRole(u.id, e.target.value)}
                          className="px-2 py-1 rounded bg-[#08090C] border border-white/10 text-xs"
                        >
                          <option value="user">user</option>
                          <option value="moderator">moderator</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="p-3.5 font-mono">
                        {u.disabled ? (
                          <span className="text-rose-400">Disabled</span>
                        ) : (
                          <span className="text-emerald-400">Active</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        {u.id !== adminUser.id && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateUserRole(u.id, u.role, !u.disabled)}
                            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                          >
                            {u.disabled ? 'Enable' : 'Disable'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* SECTION 8: DMCA & Reports Inbox */}
          {section === 'reports' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'open', 'reviewed', 'resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setReportFilter(st)}
                    className={cn(
                      'min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-mono uppercase cursor-pointer border',
                      reportFilter === st
                        ? 'bg-[#E11D48] text-white border-[#E11D48]'
                        : 'bg-[#12151C] text-[#8E95A5] border-white/10'
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="space-y-3" data-testid="admin-reports-list">
                {visibleReports.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#12151C] border border-white/10 text-xs text-[#8E95A5]">
                    No matching DMCA or contact reports.
                  </div>
                ) : (
                  visibleReports.map((rep) => (
                    <div key={rep.id} className="p-4 rounded-2xl bg-[#12151C] border border-white/10 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#E11D48]/20 text-[#E11D48] text-[10px] font-mono uppercase">
                            {rep.reportType}
                          </span>
                          <span className="font-semibold text-sm">{rep.subject}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="font-mono text-[#8E95A5] uppercase">{rep.status}</span>
                          <button
                            type="button"
                            onClick={() => void handleUpdateReportStatus(rep.id, 'reviewed')}
                            className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                          >
                            Mark Reviewed
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateReportStatus(rep.id, 'resolved')}
                            className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 cursor-pointer"
                          >
                            Resolve
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-[#8E95A5]">{rep.details}</p>
                      <p className="text-[11px] font-mono text-[#8E95A5]">
                        From: {rep.email} • {new Date(rep.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SECTION 9: System Health Ping Monitor, API Keys, Watch Parties & Audit Logs */}
          {section === 'operations' && (
            <div className="space-y-6">
              {/* Live Service Ping Monitor */}
              <div data-testid="admin-system-ping" className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                      System Health &amp; Service Ping Monitor
                    </h3>
                    <p className="text-xs text-[#8E95A5]">
                      Live latency probe across Express Bridge, Rust Engine, Python ML API, TMDB, AniList, Bangumi, and IPTV.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="admin-ping-services-btn"
                    onClick={() => void handlePingAllServices()}
                    disabled={isPingingServices}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={isPingingServices ? 'animate-spin' : ''} />
                    <span>{isPingingServices ? 'Pinging...' : 'Ping All Services'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {systemPingServices.map((svc) => (
                    <div
                      key={svc.id}
                      className="p-3.5 rounded-xl bg-[#08090C] border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F4F1EA] truncate">{svc.name}</p>
                        <p className="text-[10px] font-mono text-[#8E95A5] truncate">
                          HTTP {svc.status || 'ERR'} • {svc.latencyMs}ms
                        </p>
                      </div>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase shrink-0',
                          svc.ok
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        )}
                      >
                        {svc.ok ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* API Keys Configuration Status */}
              <div data-testid="admin-api-keys-card" className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
                <h3 className="font-editorial text-sm font-bold text-[#F4F1EA] flex items-center gap-2">
                  <Key size={16} className="text-[#F59E0B]" />
                  <span>API Keys &amp; Connection Health (Zero Secrets Exposed)</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {apiKeysStatus.map((k) => (
                    <div key={k.name} className="p-3 rounded-xl bg-[#08090C] border border-white/5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#F4F1EA]">{k.name}</span>
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase',
                            k.configured
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : k.required
                                ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          )}
                        >
                          {k.configured ? 'Connected' : k.required ? 'Missing (Req)' : 'Optional'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8E95A5] leading-relaxed">{k.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold">Active Watch Parties</h3>
                  {parties.length === 0 ? (
                    <p className="text-xs text-[#8E95A5]">0 active Watch Party rooms.</p>
                  ) : (
                    parties.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs border-b border-white/5 pb-2">
                        <div>
                          <p className="font-semibold">{p.movieTitle}</p>
                          <p className="text-[11px] font-mono text-[#8E95A5]">
                            Code: {p.roomCode} • Host: {p.hostName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/parties/${encodeURIComponent(p.id)}`, {
                              method: 'DELETE',
                              headers: AuthClient.getAuthHeaders(),
                              credentials: 'include',
                            });
                            void loadAllAdminData();
                          }}
                          className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 cursor-pointer"
                        >
                          Terminate
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold">Admin Audit Log</h3>
                  <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                    {auditLogs.length === 0 ? (
                      <p className="text-[#8E95A5]">No audit events recorded yet.</p>
                    ) : (
                      auditLogs.map((log) => (
                        <div key={log.id} className="border-b border-white/5 pb-2">
                          <p className="font-mono text-[#F59E0B] text-[11px]">
                            {log.action} • {log.actorEmail}
                          </p>
                          <p className="text-[#F4F1EA]">{log.summary}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 10: Mobile App & OTA (Fixed Adoption Breakdown Rendering!) */}
          {section === 'ota' && (
            <div data-testid="admin-ota-section" className="space-y-6">
              <div className="p-5 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-editorial text-lg font-bold">Android OTA &amp; Release Channels</h3>
                    <p className="text-xs text-[#8E95A5]">
                      Self-hosted Capgo live OTA updater. Zero-downtime hot bundle updates &amp; APK distribution.
                    </p>
                  </div>
                  <a
                    href="/api/ota/apk/latest"
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5 cursor-pointer"
                  >
                    <DownloadCloud size={14} />
                    <span>Download Latest APK</span>
                  </a>
                </div>

                {otaActionMsg && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
                    {otaActionMsg}
                  </div>
                )}

                {/* Fleet Telemetry */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Wifi size={16} className="text-[#F59E0B]" />
                    <h4 className="text-sm font-semibold text-[#F4F1EA]">Live Mobile App Fleet Telemetry</h4>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#08090C] border border-white/10">
                      <span className="text-[11px] font-mono text-[#8E95A5] block">Active Android App (24h)</span>
                      <span className="text-xl font-bold text-[#E11D48] mt-1 block">
                        {mobileFleet?.activeAndroidDevices ?? 0}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#08090C] border border-white/10">
                      <span className="text-[11px] font-mono text-[#8E95A5] block">Active Web Clients (24h)</span>
                      <span className="text-xl font-bold text-[#F4F1EA] mt-1 block">
                        {mobileFleet?.platformSplit?.web ?? 0}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#08090C] border border-white/10">
                      <span className="text-[11px] font-mono text-[#8E95A5] block">Total Connected Devices</span>
                      <span className="text-xl font-bold text-[#F59E0B] mt-1 block">
                        {mobileFleet?.totalActiveDevices ?? 0}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#08090C] border border-white/10">
                      <span className="text-[11px] font-mono text-[#8E95A5] block">Android Fleet Share</span>
                      <span className="text-xl font-bold text-emerald-400 mt-1 block">
                        {mobileFleet?.totalActiveDevices
                          ? `${Math.round(((mobileFleet?.platformSplit?.android ?? 0) / mobileFleet.totalActiveDevices) * 100)}%`
                          : '0%'}
                      </span>
                    </div>
                  </div>

                  {/* Fixed OTA Adoption Badges (Renders Latest, Older & Version Breakdown cleanly, NEVER [object Object]) */}
                  {mobileFleet?.otaAdoption && (
                    <div
                      data-testid="ota-adoption-badges"
                      className="p-3.5 rounded-xl bg-[#08090C] border border-white/10 flex flex-wrap items-center gap-2.5 text-xs font-mono"
                    >
                      <span className="text-[#8E95A5]">OTA Adoption:</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                        Latest: {Number(mobileFleet.otaAdoption.latest ?? 0)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
                        Older: {Number(mobileFleet.otaAdoption.older ?? 0)}
                      </span>
                      {Object.entries(mobileFleet.otaAdoption.breakdown || {}).map(([ver, count]) => (
                        <span key={ver} className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#F4F1EA]">
                          v{ver}: <strong className="text-[#E11D48]">{Number(count) || 0}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Rollout Policy */}
                <div className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-4">
                  <div className="flex items-center gap-2">
                    <Sliders size={16} className="text-[#E11D48]" />
                    <h4 className="text-sm font-semibold text-[#F4F1EA]">Rollout Policy &amp; Minimum Native APK Guard</h4>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-[#8E95A5] block">Rollout Strategy Mode</label>
                      <select
                        value={rolloutMode}
                        onChange={(e) => setRolloutMode(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                      >
                        <option value="prompt">Prompt (Bottom Pill &ldquo;Update Ready&rdquo;)</option>
                        <option value="silent">Silent (Auto-staged for next cold boot)</option>
                        <option value="mandatory">Mandatory (Immediate reload on download)</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-[#8E95A5] block">Minimum Native APK Version</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={minNativeVersion}
                          onChange={(e) => setMinNativeVersion(e.target.value)}
                          placeholder="e.g. 0.1.0"
                          className="flex-1 px-3 py-2 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA] font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveOtaSettings()}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Save Policy
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile Feature Kill-Switches */}
                <div className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles size={16} className="text-[#F59E0B]" />
                      <h4 className="text-sm font-semibold text-[#F4F1EA]">Native Feature Kill-Switches</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSaveSettings()}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
                    >
                      Save Switches
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                    {[
                      { key: 'liveTv', label: 'Live TV Streaming' },
                      { key: 'watchParty', label: 'Watch Party Sync' },
                      { key: 'syncAi', label: 'Sync AI Concierge' },
                      { key: 'downloads', label: 'Offline Downloads' },
                      { key: 'haptics', label: 'Haptic Hardware Feedback' },
                      { key: 'ambientTrailers', label: 'Ambient YouTube Trailers' },
                      { key: 'nativeSwipeGestures', label: 'MX/VLC Swipe Gestures' },
                    ].map((item) => {
                      const isChecked = (settings.featureFlags as any)?.[item.key] !== false;
                      return (
                        <PillToggle
                          key={item.key}
                          checked={isChecked}
                          onChange={(next) =>
                            setSettings({
                              ...settings,
                              featureFlags: { ...settings.featureFlags, [item.key]: next },
                            })
                          }
                          label={item.label}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Channels & Bundles */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(['stable', 'beta'] as const).map((ch) => (
                    <div key={ch} className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-[#8E95A5] capitalize">{ch} Channel</span>
                        <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-500/15 text-emerald-300">
                          {ch === 'stable' ? 'Active' : 'Preview'}
                        </span>
                      </div>
                      <p className="text-xl font-bold text-[#F4F1EA]">
                        v{otaOverview?.channels?.[ch]?.version || '1.0.0'}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleRollbackOta(ch)}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F4F1EA] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw size={12} />
                        <span>Rollback {ch}</span>
                      </button>
                    </div>
                  ))}
                  <div className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-2">
                    <span className="text-xs font-mono text-[#8E95A5]">Release Registry</span>
                    <p className="text-xl font-bold text-[#F4F1EA]">{otaOverview?.totalReleases || 1} Bundles</p>
                    <p className="text-[11px] font-mono text-[#8E95A5]">
                      Publish: <code className="text-[#E11D48]">pnpm ota:publish</code>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Bottom Quick-Bar (< 1024px) */}
      <nav
        data-testid="admin-mobile-bottom-bar"
        className="lg:hidden fixed bottom-2 inset-x-3 z-40 rounded-2xl bg-[#0D0F14]/95 backdrop-blur-xl border border-white/15 px-1.5 py-1 flex items-center justify-around shadow-2xl pb-safe"
      >
        {(
          [
            { id: 'overview', label: 'Overview', icon: BarChart3 },
            { id: 'settings', label: 'Broadcast', icon: Megaphone },
            { id: 'catalog', label: 'CMS', icon: Database },
            { id: 'ads', label: 'Ads', icon: DollarSign },
            { id: 'ota', label: 'OTA', icon: Smartphone },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={`qb-${item.id}`}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={cn(
                'min-h-[44px] min-w-[54px] flex flex-col items-center justify-center px-2 py-1 rounded-xl text-[10px] font-semibold cursor-pointer transition-colors',
                active ? 'bg-[#E11D48]/20 text-[#E11D48]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              <Icon size={16} />
              <span className="mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
