import { useEffect, useState } from 'react';
import {
  X,
  Shield,
  Server,
  Activity,
  Plus,
  ArrowUp,
  ArrowDown,
  Star,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { ProviderFailureLog, ProviderHealthRecord, ProviderMetadata } from '@velcine/providers';
import { AuthClient } from '../../services/authClient';
import { cn } from '../../lib/utils';

export interface LiveWatchParty {
  id: string;
  roomCode: string;
  hostName: string;
  movieTitle: string;
  viewers: number;
  createdAt: string;
}

interface AdminControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: 'admin' | 'member';
  onCatalogSynced?: () => void;
}

interface CatalogSyncStatusData {
  running: boolean;
  lastSyncedAt: string | null;
  nextScheduledAt: string | null;
  counts: {
    total: number;
    movies: number;
    tv: number;
    anime: number;
    donghua?: number;
    classics: number;
    upcoming: number;
    movieboxVerified: number;
    newlyAdded: number;
  };
  logs: string[];
  lastError: string | null;
}

export function AdminControlModal({
  isOpen,
  onClose,
  userRole = 'admin',
  onCatalogSynced,
}: AdminControlModalProps) {
  const [activeSection, setActiveSection] = useState<'providers' | 'catalog' | 'operations'>('providers');
  const [syncStatus, setSyncStatus] = useState<CatalogSyncStatusData | null>(null);
  const [isForcingSync, setIsForcingSync] = useState(false);
  const [flags, setFlags] = useState([
    { key: 'allow_4k_streams', label: 'Allow 4K UHD Streams', enabled: true, tier: 'free + premium' },
    { key: 'max_room_size', label: 'Watch Party 20-Person Limit', enabled: true, tier: 'room cap' },
    { key: 'offline_slots', label: 'Offline Download 10-Slot Limit', enabled: false, tier: 'premium only' },
  ]);

  // Real live watch parties (no hardcoded dummy rooms)
  const [activeParties, setActiveParties] = useState<LiveWatchParty[]>([]);
  const [loadingParties, setLoadingParties] = useState(false);

  // Multi-Engine Provider Manager state
  const [providers, setProviders] = useState<ProviderMetadata[]>([]);
  const [healthRecords, setHealthRecords] = useState<ProviderHealthRecord[]>([]);
  const [failureLogs, setFailureLogs] = useState<ProviderFailureLog[]>([]);
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [templateDraft, setTemplateDraft] = useState({
    originUrl: '',
    movieTemplate: '',
    tvTemplate: '',
    animeTemplate: '',
    manifestUrl: '',
  });
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonManifest, setNewAddonManifest] = useState('');

  const fetchAdminState = async () => {
    setLoadingParties(true);
    try {
      const headers = AuthClient.getAuthHeaders();
      const [provResp, partyResp, syncResp] = await Promise.all([
        fetch('/api/providers', { headers, credentials: 'include' }).catch(() => null),
        fetch('/api/parties').catch(() => null),
        fetch('/api/admin/catalog/sync/status', { headers, credentials: 'include' }).catch(() => null),
      ]);

      if (provResp && provResp.ok) {
        const provData = await provResp.json();
        setProviders(provData.providers || []);
        setHealthRecords(provData.health || []);
        setFailureLogs(provData.failureLogs || []);
      }

      if (partyResp && partyResp.ok) {
        const partyData = await partyResp.json();
        setActiveParties(partyData.parties || []);
      } else {
        setActiveParties([]);
      }

      if (syncResp && syncResp.ok) {
        setSyncStatus(await syncResp.json());
      }
    } finally {
      setLoadingParties(false);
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
        const nextStatus = await resp.json();
        setSyncStatus(nextStatus);
        onCatalogSynced?.();
      }
    } finally {
      setIsForcingSync(false);
    }
  };

  useEffect(() => {
    if (isOpen && userRole === 'admin') {
      fetchAdminState();
    }
  }, [isOpen, userRole]);

  if (!isOpen) return null;

  if (userRole !== 'admin') {
    return (
      <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-md">
        <div className="w-full max-w-md glass-panel rounded-2xl p-6 text-center space-y-4">
          <Shield size={32} className="mx-auto text-[#E11D48]" />
          <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">Admin Access Required</h3>
          <p className="text-xs text-[#8E95A5]">Only authenticated administrator accounts may modify provider routing.</p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/10 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const toggleFlag = (key: string) => {
    setFlags((prev) => prev.map((f) => (f.key === key ? { ...f, enabled: !f.enabled } : f)));
  };

  const terminateParty = async (partyId: string) => {
    await fetch(`/api/parties/${encodeURIComponent(partyId)}`, { method: 'DELETE' }).catch(() => null);
    setActiveParties((prev) => prev.filter((p) => p.id !== partyId));
  };

  const toggleProviderEnabled = async (provider: ProviderMetadata) => {
    const resp = await fetch(`/api/providers/${encodeURIComponent(provider.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !provider.enabled }),
    });
    if (resp.ok) {
      fetchAdminState();
    }
  };

  const setDefaultProvider = async (providerId: string) => {
    const resp = await fetch(`/api/providers/${encodeURIComponent(providerId)}/default`, {
      method: 'POST',
    });
    if (resp.ok) {
      fetchAdminState();
    }
  };

  const movePriority = async (provider: ProviderMetadata, delta: number) => {
    const nextPriority = Math.max(1, provider.priority + delta);
    await fetch(`/api/providers/${encodeURIComponent(provider.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority: nextPriority }),
    });
    fetchAdminState();
  };

  const runHealthTest = async (providerId: string) => {
    await fetch(`/api/providers/${encodeURIComponent(providerId)}/health`, { method: 'POST' });
    fetchAdminState();
  };

  const startEditingTemplates = (provider: ProviderMetadata) => {
    setEditingProviderId(provider.id);
    setTemplateDraft({
      originUrl: provider.config.originUrl || '',
      movieTemplate: provider.config.movieTemplate || '',
      tvTemplate: provider.config.tvTemplate || '',
      animeTemplate: provider.config.animeTemplate || '',
      manifestUrl: provider.config.manifestUrl || '',
    });
  };

  const saveTemplateEdits = async () => {
    if (!editingProviderId) return;
    await fetch(`/api/providers/${encodeURIComponent(editingProviderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: templateDraft }),
    });
    setEditingProviderId(null);
    fetchAdminState();
  };

  const addStremioAddon = async () => {
    if (!newAddonName.trim() || !newAddonManifest.trim()) return;
    const id = `stremio_${Date.now()}`;
    await fetch('/api/providers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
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
    fetchAdminState();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] glass-panel rounded-2xl p-6 flex flex-col gap-5 border border-white/10 shadow-2xl select-none overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#E11D48]/20 text-[#E11D48]">
              <Shield size={20} />
            </div>
            <div>
              <h3 className="font-editorial text-xl font-bold text-[#F4F1EA]">
                Admin Operations & Provider Registry
              </h3>
              <p className="text-xs text-[#8E95A5]">
                Configure playback engines, embed URL templates, Stremio addons & live watch parties
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSection('providers')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors',
                activeSection === 'providers' ? 'bg-[#E11D48] text-white' : 'bg-white/5 text-[#8E95A5]'
              )}
            >
              Providers & Templates
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('catalog')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors',
                activeSection === 'catalog' ? 'bg-[#E11D48] text-white' : 'bg-white/5 text-[#8E95A5]'
              )}
            >
              Catalog Management
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('operations')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors',
                activeSection === 'operations' ? 'bg-[#E11D48] text-white' : 'bg-white/5 text-[#8E95A5]'
              )}
            >
              Live Rooms & Flags
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-white/10 text-[#8E95A5] hover:text-white transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto space-y-5 pr-1">
          {activeSection === 'providers' ? (
            <>
              {/* Add Stremio / Custom Addon Bar */}
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row gap-2 items-center">
                <input
                  type="text"
                  value={newAddonName}
                  onChange={(e) => setNewAddonName(e.target.value)}
                  placeholder="Addon Name (e.g. Torrentio HTTP)"
                  className="w-full sm:w-48 px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] placeholder-[#8E95A5]"
                />
                <input
                  type="text"
                  value={newAddonManifest}
                  onChange={(e) => setNewAddonManifest(e.target.value)}
                  placeholder="https://addon-host/manifest.json"
                  className="w-full flex-1 px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] placeholder-[#8E95A5]"
                />
                <button
                  type="button"
                  onClick={addStremioAddon}
                  className="px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus size={14} />
                  <span>Add Stremio Addon</span>
                </button>
              </div>

              {/* Providers List */}
              <div className="space-y-2.5">
                {providers.map((provider) => {
                  const health = healthRecords.find((h) => h.providerId === provider.id);
                  const isEditing = editingProviderId === provider.id;
                  return (
                    <div
                      key={provider.id}
                      className="p-4 rounded-xl bg-[#12151C] border border-white/10 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-white/5 text-[#F59E0B]">
                            <Server size={16} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-[#F4F1EA]">{provider.name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-[#F4F1EA]">
                                {provider.playbackMethod.toUpperCase()}
                              </span>
                              {provider.isDefault && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F59E0B]/20 text-[#F59E0B]">
                                  DEFAULT
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-[#8E95A5] mt-0.5">
                              Priority #{provider.priority} • Types: {provider.supportedMediaTypes.join(', ')} •{' '}
                              {health ? `${health.availabilityStatus} (${health.avgLatencyMs}ms)` : provider.availabilityStatus}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => movePriority(provider, -1)}
                            title="Increase Priority"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-[#F4F1EA] cursor-pointer"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePriority(provider, 1)}
                            title="Decrease Priority"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-[#F4F1EA] cursor-pointer"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDefaultProvider(provider.id)}
                            title="Set Default Engine"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-[#F59E0B] cursor-pointer"
                          >
                            <Star size={13} fill={provider.isDefault ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => runHealthTest(provider.id)}
                            title="Run Live Health Probe"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-emerald-400 cursor-pointer"
                          >
                            <RefreshCw size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isEditing ? setEditingProviderId(null) : startEditingTemplates(provider)
                            }
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#F4F1EA] cursor-pointer"
                          >
                            {isEditing ? 'Cancel' : 'Edit Templates'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleProviderEnabled(provider)}
                            className={cn(
                              'px-2.5 py-1 rounded-lg font-mono font-semibold cursor-pointer',
                              provider.enabled
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-white/10 text-[#8E95A5]'
                            )}
                          >
                            {provider.enabled ? 'ENABLED' : 'DISABLED'}
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <input
                            type="text"
                            value={templateDraft.originUrl}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, originUrl: e.target.value })}
                            placeholder="Origin URL (e.g. https://embed.cinelite.xyz)"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-[#F4F1EA]"
                          />
                          <input
                            type="text"
                            value={templateDraft.manifestUrl}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, manifestUrl: e.target.value })}
                            placeholder="Stremio Manifest URL (optional)"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-[#F4F1EA]"
                          />
                          <input
                            type="text"
                            value={templateDraft.movieTemplate}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, movieTemplate: e.target.value })}
                            placeholder="Movie Template (/movie/{tmdbId})"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-[#F4F1EA]"
                          />
                          <input
                            type="text"
                            value={templateDraft.tvTemplate}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, tvTemplate: e.target.value })}
                            placeholder="TV Template (/tv/{tmdbId}/{season}/{episode})"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-[#F4F1EA]"
                          />
                          <input
                            type="text"
                            value={templateDraft.animeTemplate}
                            onChange={(e) => setTemplateDraft({ ...templateDraft, animeTemplate: e.target.value })}
                            placeholder="Anime Template (/anime/{anilistId}/{episode})"
                            className="px-3 py-2 rounded-lg bg-[#08090C] border border-white/10 text-[#F4F1EA]"
                          />
                          <button
                            type="button"
                            onClick={saveTemplateEdits}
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

              {/* Failure Logs */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#8E95A5]">
                  <AlertTriangle size={14} className="text-[#F59E0B]" />
                  <span>Recent Provider Failure Logs</span>
                </div>
                {failureLogs.length === 0 ? (
                  <p className="text-xs text-[#8E95A5]">0 provider failures recorded.</p>
                ) : (
                  <div className="space-y-1 max-h-28 overflow-y-auto font-mono text-[11px]">
                    {failureLogs.map((log, i) => (
                      <div key={i} className="text-rose-300">
                        [{log.providerId}] {log.mediaTitle}: {log.error}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : activeSection === 'catalog' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#12151C] border border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h4 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                    Catalog Sync Status & Freshness Pipeline
                  </h4>
                  <p className="text-xs text-[#8E95A5] mt-0.5 font-mono">
                    Last Sync: {syncStatus?.lastSyncedAt ? new Date(syncStatus.lastSyncedAt).toLocaleString() : 'Initializing...'} • Auto-Refresh: Every 6h
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="force-sync-catalog-btn"
                  disabled={isForcingSync || Boolean(syncStatus?.running)}
                  onClick={handleForceCatalogSync}
                  className="px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-[#be123c] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-lg shadow-rose-900/30"
                >
                  <RefreshCw size={14} className={isForcingSync || syncStatus?.running ? 'animate-spin' : ''} />
                  <span>{isForcingSync || syncStatus?.running ? 'Syncing Catalog...' : 'Force Sync Latest Catalog'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-numbers text-xs">
                <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                  <span className="text-[10px] text-[#8E95A5] uppercase block">Total Indexed Titles</span>
                  <span className="text-xl font-bold text-[#F4F1EA]">{syncStatus?.counts.total ?? 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                  <span className="text-[10px] text-[#8E95A5] uppercase block">Movies / Classics</span>
                  <span className="text-xl font-bold text-[#F59E0B]">
                    {syncStatus?.counts.movies ?? 0} / {syncStatus?.counts.classics ?? 0}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                  <span className="text-[10px] text-[#8E95A5] uppercase block">TV / Anime / Donghua</span>
                  <span className="text-xl font-bold text-emerald-400">
                    {syncStatus?.counts.tv ?? 0} / {syncStatus?.counts.anime ?? 0} / {syncStatus?.counts.donghua ?? 0}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                  <span className="text-[10px] text-[#8E95A5] uppercase block">MovieBox Verified</span>
                  <span className="text-xl font-bold text-[#E11D48]">
                    {syncStatus?.counts.movieboxVerified ?? 0} ({syncStatus?.counts.newlyAdded ?? 0} new)
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-2">
                <span className="text-xs font-semibold text-[#8E95A5] uppercase tracking-wider">
                  Live Catalog Sync Logs
                </span>
                <div className="max-h-48 overflow-y-auto font-mono text-[11px] text-[#8E95A5] space-y-1">
                  {syncStatus?.logs && syncStatus.logs.length > 0 ? (
                    syncStatus.logs.map((line, i) => (
                      <div key={i} className="text-[#F4F1EA]/90">
                        {line}
                      </div>
                    ))
                  ) : (
                    <div>No sync logs recorded yet.</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Telemetry Grid */}
              <div className="grid grid-cols-3 gap-3 font-mono-numbers text-xs">
                <div className="p-3 rounded-xl bg-white/5 border border-white/5 flex flex-col gap-1">
                  <span className="text-[10px] text-[#8E95A5] uppercase">Live Watch Parties</span>
                  <span className="text-xl font-bold text-[#F59E0B]">{activeParties.length} active</span>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/5 flex flex-col gap-1">
                  <span className="text-[10px] text-[#8E95A5] uppercase">Registered Engines</span>
                  <span className="text-xl font-bold text-[#10B981]">{providers.length} active</span>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/5 flex flex-col gap-1">
                  <span className="text-[10px] text-[#8E95A5] uppercase">Sync Outbox</span>
                  <span className="text-xl font-bold text-[#10B981]">0 pending</span>
                </div>
              </div>

              {/* Feature Flags */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#8E95A5] uppercase tracking-wider">
                  System Feature Flags
                </span>
                <div className="flex flex-col gap-2">
                  {flags.map((flag) => (
                    <div
                      key={flag.key}
                      className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5"
                    >
                      <div>
                        <div className="text-xs font-semibold text-[#F4F1EA]">{flag.label}</div>
                        <div className="text-[10px] text-[#8E95A5] font-mono-numbers">
                          {flag.key} • {flag.tier}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFlag(flag.key)}
                        className={cn(
                          'flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono-numbers font-semibold cursor-pointer transition-colors',
                          flag.enabled
                            ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30'
                            : 'bg-white/10 text-[#8E95A5]'
                        )}
                      >
                        {flag.enabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Real Live Watch Party Moderation (Zero Dummy Rooms) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#8E95A5] uppercase tracking-wider">
                    Live Watch Parties
                  </span>
                  <button
                    type="button"
                    onClick={fetchAdminState}
                    className="text-[11px] font-mono text-[#F59E0B] flex items-center gap-1 cursor-pointer"
                  >
                    <Activity size={12} />
                    <span>Refresh</span>
                  </button>
                </div>
                <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
                  {loadingParties ? (
                    <div className="text-xs text-[#8E95A5] text-center py-4">Querying live party state...</div>
                  ) : activeParties.length === 0 ? (
                    <div className="text-xs text-[#8E95A5] text-center py-5 rounded-xl bg-white/[0.02] border border-white/5">
                      No active watch parties currently running.
                    </div>
                  ) : (
                    activeParties.map((party) => (
                      <div
                        key={party.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#F4F1EA]">
                            Room <span className="font-mono-numbers text-[#F59E0B]">{party.roomCode}</span> •{' '}
                            {party.movieTitle}
                          </div>
                          <div className="text-[10px] text-[#8E95A5]">
                            Host: {party.hostName} • {party.viewers} participants
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => terminateParty(party.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#E11D48]/20 hover:bg-[#E11D48] text-[#E11D48] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Terminate
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F4F1EA] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
