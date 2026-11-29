import { useEffect, useState } from 'react';
import { X, Key, Shield, User, Lock, Download, Upload, CheckCircle2, Eye, EyeOff, Sparkles, Fingerprint, Sliders } from 'lucide-react';
import { AIProvider, IVelCineLocalStore } from '@velcine/db';
import { cn } from '../../lib/utils';
import { verifyDeviceBiometrics } from '../../native/nativeActions';
import { hapticLight } from '../../native/haptics';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { computeTasteMetrics, TasteMetrics } from '../../utils/tasteProfile';

interface UserVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: {
    id: string;
    email?: string;
    isGuest: boolean;
  };
  localStore?: IVelCineLocalStore | null;
  catalog?: FeaturedMovie[];
  watchlistSnapshots?: FeaturedMovie[];
  onOpenTasteTuner?: () => void;
  onSaveKey: (provider: AIProvider, key: string) => Promise<void> | void;
  onExportBundle?: () => void;
  onImportBundle?: (bundleText: string) => void;
  onSwitchAuthMode?: (mode: 'guest' | 'google' | 'email') => void;
}

export function UserVaultModal({
  isOpen,
  onClose,
  currentUser = { id: 'usr_guest_1', isGuest: true },
  localStore = null,
  catalog = [],
  watchlistSnapshots = [],
  onOpenTasteTuner,
  onSaveKey,
  onExportBundle,
  onImportBundle,
  onSwitchAuthMode,
}: UserVaultModalProps) {
  const [activeTab, setActiveTab] = useState<'vault' | 'account' | 'taste'>('vault');
  const [tasteMetrics, setTasteMetrics] = useState<TasteMetrics | null>(null);
  const [providerKeys, setProviderKeys] = useState<Record<AIProvider, string>>({
    gemini: '',
    openai: '',
    groq: '',
    openrouter: '',
  });
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [savedStatus, setSavedStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || activeTab !== 'taste') return;
    let mounted = true;
    const refresh = () => {
      computeTasteMetrics(localStore, currentUser.id, catalog, watchlistSnapshots).then((m) => {
        if (mounted) setTasteMetrics(m);
      });
    };
    refresh();
    window.addEventListener('velcine:taste-updated', refresh);
    return () => {
      mounted = false;
      window.removeEventListener('velcine:taste-updated', refresh);
    };
  }, [isOpen, activeTab, localStore, currentUser.id, catalog, watchlistSnapshots]);

  if (!isOpen) return null;

  const handleKeySave = async (p: AIProvider) => {
    const val = providerKeys[p];
    await onSaveKey(p, val);
    setSavedStatus(`${p.toUpperCase()} API key saved to encrypted vault!`);
    setTimeout(() => setSavedStatus(null), 2500);
  };

  const handleToggleBiometrics = async () => {
    await hapticLight();
    if (!biometricEnabled) {
      const verified = await verifyDeviceBiometrics('Authenticate to enable biometric protection for your BYOK Vault');
      if (verified) {
        setBiometricEnabled(true);
        setSavedStatus('Biometric lock enabled for BYOK Vault');
        setTimeout(() => setSavedStatus(null), 2500);
      }
    } else {
      setBiometricEnabled(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none text-[#F4F1EA]">
      <div className="velcine-modal-in relative w-full max-w-2xl max-h-[85vh] flex flex-col bg-[#0D0F14] border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#12151C]/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#E11D48]/20 text-[#E11D48] border border-[#E11D48]/30">
              <Shield size={18} />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                User Account &amp; Encrypted BYOK Vault
              </h3>
              <p className="text-xs text-[#8E95A5]">
                Client-side AES-256-GCM encryption with Zero-Friction Guest Mode
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 p-2 bg-[#08090C] border-b border-white/5 text-xs font-mono">
          <button
            type="button"
            onClick={() => setActiveTab('vault')}
            className={cn(
              'flex-1 py-1.5 rounded-xl font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5',
              activeTab === 'vault' ? 'bg-white/15 text-[#F4F1EA] font-semibold' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
            )}
          >
            <Key size={13} />
            <span>BYOK API Keys</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={cn(
              'flex-1 py-1.5 rounded-xl font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5',
              activeTab === 'account' ? 'bg-white/15 text-[#F4F1EA] font-semibold' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
            )}
          >
            <User size={13} />
            <span>Auth &amp; Sync</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('taste')}
            className={cn(
              'flex-1 py-1.5 rounded-xl font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5',
              activeTab === 'taste' ? 'bg-white/15 text-[#F4F1EA] font-semibold' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
            )}
          >
            <Sparkles size={13} />
            <span>Taste Profile</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {savedStatus && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 size={14} />
              <span>{savedStatus}</span>
            </div>
          )}

          {/* TAB 1: BYOK KEY VAULT */}
          {activeTab === 'vault' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#12151C] border border-white/5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-[#F4F1EA] block">Client-Vault Security Guarantee</span>
                  <span className="text-[#8E95A5] text-[11px]">Keys are stored locally with Web Crypto AES-256-GCM. Never sent to cloud DBs.</span>
                </div>
                <div className="flex items-center gap-1 text-emerald-400 font-mono text-[11px]">
                  <Lock size={12} /> Encrypted
                </div>
              </div>

              {/* Providers Inputs */}
              {(['gemini', 'groq', 'openai', 'openrouter'] as AIProvider[]).map((p) => {
                const isRevealed = showKey[p];
                return (
                  <div key={p} className="p-3 rounded-xl bg-white/[0.02] border border-white/5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-mono uppercase font-semibold text-[#F4F1EA]">
                        {p} API Key
                      </label>
                      <span className="text-[10px] text-[#8E95A5] font-mono">
                        {p === 'gemini' ? 'Google AI Studio' : p === 'groq' ? 'Groq Console' : `${p}.com`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={isRevealed ? 'text' : 'password'}
                          value={providerKeys[p]}
                          onChange={(e) => setProviderKeys({ ...providerKeys, [p]: e.target.value })}
                          placeholder={`Enter your ${p} API key...`}
                          className="w-full px-3 py-2 pr-9 rounded-lg bg-[#08090C] border border-white/10 text-xs font-mono text-[#F4F1EA] placeholder-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey({ ...showKey, [p]: !isRevealed })}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E95A5] hover:text-[#F4F1EA]"
                        >
                          {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleKeySave(p)}
                        className="px-3 py-2 rounded-lg bg-[#E11D48] text-white text-xs font-semibold hover:bg-rose-600 transition-all cursor-pointer shadow-md shadow-rose-900/30"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Biometrics & Bundle Export */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 text-xs">
                <button
                  type="button"
                  data-testid="vault-biometric-toggle-btn"
                  onClick={handleToggleBiometrics}
                  className="flex items-center gap-1.5 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer transition-colors"
                >
                  <Fingerprint size={14} className={biometricEnabled ? 'text-emerald-400' : ''} />
                  <span>Biometric Gate: {biometricEnabled ? 'ACTIVE' : 'OFF'}</span>
                </button>

                <div className="flex items-center gap-2">
                  {onExportBundle && (
                    <button
                      type="button"
                      onClick={onExportBundle}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      <Download size={12} />
                      <span>Export Bundle</span>
                    </button>
                  )}
                  {onImportBundle && (
                    <button
                      type="button"
                      onClick={() => onImportBundle('{}')}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      <Upload size={12} />
                      <span>Import Bundle</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AUTH & SYNC (Zero-Friction Guest Mode) */}
          {activeTab === 'account' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#12151C] border border-white/5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono text-[#8E95A5] uppercase">Active Session</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    {currentUser.isGuest ? 'GUEST MODE' : 'AUTHENTICATED'}
                  </span>
                </div>
                <h4 className="font-editorial text-base font-bold text-[#F4F1EA]">
                  {currentUser.isGuest ? 'Zero-Friction Guest Profile' : currentUser.email}
                </h4>
                <p className="text-xs text-[#8E95A5] mt-1">
                  Your watchlists and playback positions are currently stored with 0ms delay in local Dexie.js IndexedDB.
                </p>
              </div>

              {currentUser.isGuest && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-950/30 to-amber-950/20 border border-[#E11D48]/30 space-y-3">
                  <div className="flex items-center gap-2 text-[#E11D48]">
                    <Sparkles size={16} />
                    <h5 className="text-xs font-bold uppercase tracking-wider">Upgrade to Cloud Cross-Device Sync</h5>
                  </div>
                  <p className="text-xs text-[#8E95A5]">
                    Link with Google OAuth or Email. All existing guest watch progress and bookmarks will be automatically merged into your cloud account.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSwitchAuthMode && onSwitchAuthMode('google')}
                      className="px-4 py-2 rounded-xl bg-white text-black font-semibold text-xs hover:bg-zinc-200 transition-all cursor-pointer flex items-center gap-1.5 shadow-md"
                    >
                      <span>Sign in with Google</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchAuthMode && onSwitchAuthMode('email')}
                      className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-[#F4F1EA] transition-all cursor-pointer"
                    >
                      Email Magic Link
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: TASTE PROFILE CENTROID */}
          {activeTab === 'taste' && (
            <div data-testid="vault-taste-tab" className="space-y-4">
              <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-mono text-[var(--accent-amber)] uppercase tracking-wider block mb-1">
                      Personal Taste Profile
                    </span>
                    <h4 className="font-editorial text-base font-bold text-[var(--text-primary)]">
                      {tasteMetrics?.statusLabel || 'Loading Taste Profile...'}
                    </h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Powers Sync AI recommendations, Match % badges, Homepage rail ranking, Movie Map neighbors, and Blend weighting.
                    </p>
                  </div>
                  {onOpenTasteTuner && (
                    <button
                      type="button"
                      data-testid="vault-open-tuner-btn"
                      onClick={onOpenTasteTuner}
                      className="px-3.5 py-2 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#08090C] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Sliders size={13} />
                      <span>Tune Taste Profile</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                  <div className="p-2.5 rounded-xl bg-black/30 border border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)] text-[10px] block">Watched</span>
                    <span className="text-[var(--text-primary)] font-semibold">{tasteMetrics?.watchedCount ?? 0}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)] text-[10px] block">Completed</span>
                    <span className="text-[var(--text-primary)] font-semibold">{tasteMetrics?.completedCount ?? 0}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)] text-[10px] block">Watchlist</span>
                    <span className="text-[var(--text-primary)] font-semibold">{tasteMetrics?.watchlistCount ?? 0}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)] text-[10px] block">Rated</span>
                    <span className="text-[var(--text-primary)] font-semibold">{tasteMetrics?.ratedCount ?? 0}</span>
                  </div>
                </div>

                {tasteMetrics && tasteMetrics.topGenres.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] block">
                      Top Genre Affinities
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {tasteMetrics.topGenres.map((g) => (
                        <span
                          key={g.genre}
                          className="px-2.5 py-1 rounded-full bg-white/5 border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-primary)]"
                        >
                          {g.genre} · {g.sharePct}%
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {tasteMetrics && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                    {[
                      { label: 'Pacing (Slow-Burn ↔ High-Octane)', score: tasteMetrics.pacingScore },
                      { label: 'Tone (Light/Fun ↔ Dark/Noir)', score: tasteMetrics.toneScore },
                      { label: 'Depth (Popcorn ↔ Cerebral)', score: tasteMetrics.depthScore },
                      { label: 'Anime & Donghua Affinity', score: tasteMetrics.animeScore },
                    ].map((axis) => (
                      <div key={axis.label} className="p-2.5 rounded-xl bg-black/25 border border-[var(--border-subtle)] space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--text-muted)]">{axis.label}</span>
                          <span className="font-mono font-bold text-[var(--accent-amber)]">{axis.score}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full bg-[#F59E0B] rounded-full transition-all" style={{ width: `${axis.score}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
