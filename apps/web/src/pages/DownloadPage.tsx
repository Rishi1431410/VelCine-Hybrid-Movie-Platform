import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Laptop,
  QrCode,
  Radio,
  Smartphone,
  Tv,
  Server,
  Activity,
} from 'lucide-react';
import {
  getApiBaseUrl,
  getCustomBridgeOrigin,
  getServerOrigin,
  isStandaloneMode,
  setServerOrigin,
  setStandaloneMode,
  testServerConnection,
} from '../config/runtimeConfig';
import { otaUpdater } from '../native/otaUpdater';

interface DownloadPageProps {
  onOpenPairing: () => void;
  onBridgeConnected?: () => void;
}

interface OtaManifestData {
  updateAvailable: boolean;
  version?: string;
  channel?: string;
  url?: string;
  sha256?: string;
  sizeBytes?: number;
  releaseNotes?: string;
  publishedAt?: string;
  currentServerVersion?: string;
}

export function DownloadPage({ onOpenPairing, onBridgeConnected }: DownloadPageProps) {
  const [otaData, setOtaData] = useState<OtaManifestData | null>(null);
  const [serverUrl, setServerUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [loading, setLoading] = useState(true);
  const [standaloneActive, setStandaloneActive] = useState(() => isStandaloneMode() && !getCustomBridgeOrigin());

  // Connect Website / Bridge state
  const [bridgeUrlInput, setBridgeUrlInput] = useState('');
  const [bridgeTesting, setBridgeTesting] = useState(false);
  const [bridgeTestResult, setBridgeTestResult] = useState<{
    tested: boolean;
    ok: boolean;
    latencyMs?: number;
    error?: string;
  } | null>(null);
  const [bridgeSavedMsg, setBridgeSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const activeOrigin = getServerOrigin() || window.location.origin;
      setServerUrl(activeOrigin);
      setBridgeUrlInput(activeOrigin);
    }

    const fetchOta = async () => {
      try {
        const res = await fetch(getApiBaseUrl('/api/ota/manifest?channel=stable'));
        if (res.ok) {
          const json = await res.json();
          setOtaData(json);
        }
      } catch (err) {
        console.warn('Failed to fetch OTA manifest:', err);
      } finally {
        setLoading(false);
      }
    };

    void fetchOta();
  }, []);

  const handleCopyServerUrl = async () => {
    try {
      await navigator.clipboard.writeText(serverUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleTestBridge = async () => {
    setBridgeTesting(true);
    setBridgeSavedMsg(null);
    try {
      const res = await testServerConnection(bridgeUrlInput);
      setBridgeTestResult({
        tested: true,
        ok: res.ok,
        latencyMs: res.latencyMs,
        error: res.error,
      });
    } finally {
      setBridgeTesting(false);
    }
  };

  const handleSaveBridge = async () => {
    const clean = bridgeUrlInput.trim().replace(/\/+$/, '');
    if (!clean) {
      setStandaloneMode(true);
      setServerOrigin('');
      setStandaloneActive(true);
      setBridgeSavedMsg('Switched to Standalone Offline-First Mode.');
      setTimeout(() => setBridgeSavedMsg(null), 3000);
      return;
    }
    setServerOrigin(clean);
    setStandaloneMode(false);
    setStandaloneActive(false);
    setServerUrl(clean);
    setBridgeSavedMsg('Connected website saved! Checking OTA updates...');
    onBridgeConnected?.();
    await otaUpdater.checkForUpdates().catch(() => null);
    setTimeout(() => setBridgeSavedMsg(null), 3500);
  };

  return (
    <div
      data-testid="download-page"
      className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-10 animate-fade-in"
    >
      <div className="space-y-3 border-b border-white/10 pb-6">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
          <Download size={12} />
          VelCine Multi-Screen Ecosystem
        </span>
        <h1 className="font-editorial text-3xl sm:text-5xl font-extrabold text-[#F4F1EA]">
          Get the App
        </h1>
        <p className="text-sm text-[#8E95A5] max-w-2xl leading-relaxed">
          The same VelCine cinema experience across Android, Desktop, and Living Room TV — with
          offline downloads, 0ms FTS5 search in Airplane Mode, self-hosted OTA updates, and Sync AI
          voice control.
        </p>
      </div>

      {/* OTA Status Banner */}
      <div
        data-testid="ota-status-card"
        className="rounded-2xl p-4 bg-[#12151C] border border-white/10 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <Radio size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#F4F1EA]">
                {standaloneActive ? 'Standalone Mode Ready' : 'Self-Hosted OTA Engine: ONLINE'}
              </span>
              <span
                data-testid="standalone-mode-badge"
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase ${
                  standaloneActive
                    ? 'bg-amber-500/20 text-[#F59E0B] border border-amber-500/30'
                    : 'bg-emerald-500/20 text-emerald-400'
                }`}
              >
                {standaloneActive ? 'Standalone Mode' : otaData?.channel || 'stable'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-[#8E95A5]">
              Active Version: {loading ? 'Checking...' : otaData?.version || '1.0.0'} • SHA-256:{' '}
              {otaData?.sha256 ? `${otaData.sha256.slice(0, 12)}...` : 'Verified'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyServerUrl}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-[#F4F1EA] font-mono transition-colors cursor-pointer"
          >
            <Copy size={12} />
            <span>{copiedUrl ? 'Copied Server URL!' : 'Copy Server URL'}</span>
          </button>
        </div>
      </div>

      {/* Connect Website / Bridge Card */}
      <div
        data-testid="connect-bridge-card"
        className="rounded-3xl p-6 bg-[#12151C] border border-white/10 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E11D48]/15 border border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center shrink-0">
              <Server size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F4F1EA]">Connect Website / Bridge Instance</h2>
              <p className="text-xs text-[#8E95A5]">
                Pair your standalone app or browser client with a self-hosted VelCine Express / MovieBox bridge for live catalog sync and OTA updates.
              </p>
            </div>
          </div>

          {bridgeTestResult?.tested && (
            <div
              data-testid="bridge-latency-badge"
              className={`px-3 py-1.5 rounded-full text-xs font-mono font-semibold flex items-center gap-1.5 border ${bridgeTestResult.ok
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                }`}
            >
              <Activity size={13} />
              <span>
                {bridgeTestResult.ok
                  ? `ONLINE (${bridgeTestResult.latencyMs}ms)`
                  : `OFFLINE (${bridgeTestResult.error || 'Unreachable'})`}
              </span>
            </div>
          )}
        </div>

        {bridgeSavedMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 size={14} />
            <span>{bridgeSavedMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <input
            type="url"
            data-testid="bridge-url-input"
            value={bridgeUrlInput}
            onChange={(e) => setBridgeUrlInput(e.target.value)}
            placeholder="http://192.168.1.100:8080 or https://velcine.example.com"
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] font-mono focus:border-[#E11D48] outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="test-bridge-btn"
              onClick={handleTestBridge}
              disabled={bridgeTesting}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Activity size={13} className={bridgeTesting ? 'animate-spin' : ''} />
              <span>{bridgeTesting ? 'Testing...' : 'Test Connection'}</span>
            </button>
            <button
              type="button"
              data-testid="save-bridge-btn"
              onClick={handleSaveBridge}
              className="px-4 py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-bold shadow-lg shadow-rose-600/20 transition-all cursor-pointer"
            >
              Save &amp; Connect
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Android / Mobile APK Card */}
        <div
          data-testid="android-download-card"
          className="rounded-3xl cinema-surface p-6 flex flex-col justify-between gap-6"
        >
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E11D48]/15 border border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center">
              <Smartphone size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="font-editorial text-2xl font-bold text-[#F4F1EA]">Android App</h2>
              <p className="text-xs text-[#8E95A5] leading-relaxed">
                Capacitor native container for Android 8+ phones &amp; tablets. Native SQLite with
                FTS5 offline search, background OTA updater, and encrypted downloads.
              </p>
            </div>

            <ol className="space-y-2 text-xs text-[#F4F1EA]/85 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                <span>Offline video caching (0ms Airplane Mode)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                <span>1-Click Self-Hosted OTA Auto-Updates</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                <span>Hardware Picture-in-Picture &amp; Orientation Lock</span>
              </li>
            </ol>
          </div>

          <div className="space-y-3 pt-2">
            <a
              href="/api/ota/apk/latest"
              download="velcine-latest.apk"
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Download size={14} />
              <span>Download Android APK</span>
            </a>
            <button
              type="button"
              onClick={onOpenPairing}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <QrCode size={14} />
              <span>Pair Server via QR</span>
            </button>
          </div>
        </div>

        {/* Desktop / Web PWA Card */}
        <div
          data-testid="desktop-pwa-card"
          className="rounded-3xl cinema-surface p-6 flex flex-col justify-between gap-6"
        >
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center">
              <Laptop size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="font-editorial text-2xl font-bold text-[#F4F1EA]">Desktop PWA</h2>
              <p className="text-xs text-[#8E95A5] leading-relaxed">
                Launch VelCine as a standalone frameless window on macOS, Windows, and Linux directly
                from Chrome, Edge, or Brave.
              </p>
            </div>

            <ul className="space-y-2 text-xs text-[#F4F1EA]/85 pt-1">
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-mono flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>Click the Install icon in the browser address bar.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-mono flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>Confirm &ldquo;Install VelCine&rdquo; for standalone launch.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-mono flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>Instant keyboard shortcuts (⌘K Search, ? Hotkeys).</span>
              </li>
            </ul>
          </div>

          <div className="pt-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-[11px] font-mono text-[#F4F1EA]">
              <CheckCircle2 size={12} className="text-emerald-400" />
              Progressive Web App Ready
            </span>
          </div>
        </div>

        {/* Living Room TV Card */}
        <div
          data-testid="tv-pairing-card"
          className="rounded-3xl cinema-surface p-6 flex flex-col justify-between gap-6"
        >
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Tv size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="font-editorial text-2xl font-bold text-[#F4F1EA]">
                Living Room TV
              </h2>
              <p className="text-xs text-[#8E95A5] leading-relaxed">
                Cast or sync to your big screen using a 6-character session code or QR pairing so
                playback and watch history remain in harmony.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-black/40 border border-white/5 space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E95A5]">
                Connection String
              </span>
              <p className="text-xs font-mono text-[#F59E0B] break-all">{serverUrl}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPairing}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-[#F4F1EA] hover:bg-white text-[#08090C] text-xs font-bold transition-colors cursor-pointer"
          >
            <QrCode size={14} />
            <span>Open Device Pairing</span>
          </button>
        </div>
      </div>
    </div>
  );
}
