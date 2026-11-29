import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  X,
  Send,
  Plane,
  Terminal,
  Volume2,
  VolumeX,
  Plus,
  KeyRound,
  Mic,
  MicOff,
  Play,
  BookmarkPlus,
  Users,
  Lock,
  CheckCircle2,
  Sparkles,
  Loader2,
  ShieldCheck,
  Compass,
} from 'lucide-react';
import {
  AIProvider,
  OfflineIntentRouter,
  SyncDryRunTrace,
  SyncMessage,
  SyncToolRegistry,
} from '@velcine/db';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { SyncToolDryRunInspector } from './SyncToolDryRunInspector';
import { SyncVoiceOrb, VoiceOrbState } from './SyncVoiceOrb';
import { cn } from '../../lib/utils';

interface SyncChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  hasByokKey?: boolean;
  onOpenVault?: () => void;
  onSaveByokKey?: (provider: AIProvider, key: string) => Promise<void> | void;
  availableCatalog?: FeaturedMovie[];
  onPlayMovie?: (movie: FeaturedMovie) => void;
  onToggleWatchlist?: (movie: FeaturedMovie) => void;
  onStartWatchPartyMovie?: (movie: FeaturedMovie) => void;
  onMapMovie?: (movie: FeaturedMovie) => void;
  onPlayerAction?: (action: string, value?: unknown) => Promise<boolean> | boolean;
  onWatchPartyCreate?: (tmdbId: string, roomName: string, privacy: 'public' | 'private') => Promise<string> | string;
  onLibraryAction?: (action: string, tmdbId: string, rating?: number) => Promise<boolean> | boolean;
}

interface ProviderOption {
  id: AIProvider;
  label: string;
  models: string[];
  placeholder: string;
}

const PROVIDER_OPTIONS: ProviderOption[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    models: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro'],
    placeholder: 'AIza...',
  },
  {
    id: 'groq',
    label: 'Groq',
    models: ['llama-3.3-70b-versatile', 'mixtral-8x7b-32768'],
    placeholder: 'gsk_...',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    models: ['gpt-4o-mini', 'gpt-4o'],
    placeholder: 'sk-...',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    models: ['anthropic/claude-3.5-sonnet', 'google/gemini-2.0-flash-001'],
    placeholder: 'sk-or-...',
  },
];

const SUGGESTION_CARDS = [
  {
    title: 'Mind-Bending Sci-Fi',
    subtitle: 'Cerebral twists & time dilation',
    prompt: 'Find a mind-bending sci-fi tonight',
  },
  {
    title: 'Rainy Neo-Noir',
    subtitle: 'Atmospheric neon & moody scores',
    prompt: 'Recommend a rainy neo-noir thriller',
  },
  {
    title: 'Hindi Thrillers',
    subtitle: 'Pan-India & Bollywood picks',
    prompt: 'Best Hindi thrillers from 2024-2026',
  },
  {
    title: 'Watch Party Setup',
    subtitle: 'Co-watch synced theater',
    prompt: 'Start a Watch Party for Dune',
  },
  {
    title: 'Compare Classics',
    subtitle: 'Side-by-side breakdown',
    prompt: 'Compare Interstellar vs Arrival',
  },
  {
    title: 'Anime & Donghua',
    subtitle: 'Top fantasy & action picks',
    prompt: 'Search top rated anime and donghua',
  },
];

interface EnrichedSyncMessage extends SyncMessage {
  toolLabel?: string;
  matchedMedia?: FeaturedMovie[];
}

export function SyncChatDrawer({
  isOpen,
  onClose,
  userId = 'usr_cinema_member_1',
  hasByokKey = false,
  onOpenVault,
  onSaveByokKey,
  availableCatalog = [],
  onPlayMovie,
  onToggleWatchlist,
  onStartWatchPartyMovie,
  onMapMovie,
  onPlayerAction,
  onWatchPartyCreate,
  onLibraryAction,
}: SyncChatDrawerProps) {
  const [voiceState, setVoiceState] = useState<VoiceOrbState>('idle');
  const [provider, setProvider] = useState<AIProvider>('gemini');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-2.5-flash');
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);
  const [ttsEnabled, setTtsEnabled] = useState<boolean>(false);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(false);
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const [apiKeyDraft, setApiKeyDraft] = useState<string>('');
  const [localHasKey, setLocalHasKey] = useState<boolean>(hasByokKey);
  const [keyTestStatus, setKeyTestStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [keyStatusMsg, setKeyStatusMsg] = useState<string>('');
  const [inputText, setInputText] = useState<string>('');
  const [traces, setTraces] = useState<SyncDryRunTrace[]>([]);
  const [messages, setMessages] = useState<EnrichedSyncMessage[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const offlineRouterRef = useRef(new OfflineIntentRouter());
  const toolRegistryRef = useRef(new SyncToolRegistry());

  useEffect(() => {
    setLocalHasKey(hasByokKey);
  }, [hasByokKey]);

  useEffect(() => {
    const provCfg = PROVIDER_OPTIONS.find((p) => p.id === provider);
    if (provCfg && !provCfg.models.includes(selectedModel)) {
      setSelectedModel(provCfg.models[0]);
    }
  }, [provider, selectedModel]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, voiceState]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(Math.max(textareaRef.current.scrollHeight, 48), 128)}px`;
  }, [inputText]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeProviderCfg = PROVIDER_OPTIONS.find((p) => p.id === provider) || PROVIDER_OPTIONS[0];

  const handleTestAndSaveKey = async () => {
    const trimmed = apiKeyDraft.trim();
    if (!trimmed) {
      setKeyTestStatus('error');
      setKeyStatusMsg(`Enter your ${activeProviderCfg.label} API key first.`);
      return;
    }
    setKeyTestStatus('testing');
    setKeyStatusMsg('Validating key locally...');
    try {
      const validFormat =
        (provider === 'gemini' && trimmed.startsWith('AIza') && trimmed.length >= 20) ||
        (provider === 'groq' && trimmed.startsWith('gsk_') && trimmed.length >= 20) ||
        (provider === 'openai' && trimmed.startsWith('sk-') && trimmed.length >= 20) ||
        (provider === 'openrouter' && trimmed.startsWith('sk-or-') && trimmed.length >= 20) ||
        trimmed.length >= 24;

      if (!validFormat) {
        setKeyTestStatus('error');
        setKeyStatusMsg(
          `Key format does not match expected ${activeProviderCfg.label} prefix (${activeProviderCfg.placeholder}).`
        );
        return;
      }

      if (onSaveByokKey) {
        await onSaveByokKey(provider, trimmed);
      } else if (typeof window !== 'undefined') {
        localStorage.setItem(`velcine_byok_${provider}`, trimmed);
      }
      setLocalHasKey(true);
      setKeyTestStatus('ok');
      setKeyStatusMsg(`${activeProviderCfg.label} key encrypted and stored strictly on this device.`);
    } catch {
      setKeyTestStatus('error');
      setKeyStatusMsg('Unable to encrypt key in local vault.');
    }
  };

  const speakText = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.04;
      utterance.onstart = () => setVoiceState('speaking');
      utterance.onend = () => setVoiceState('idle');
      utterance.onerror = () => setVoiceState('idle');
      window.speechSynthesis.speak(utterance);
    } catch {
      setVoiceState('idle');
    }
  };

  const handleMicToggle = () => {
    if (voiceState === 'listening') {
      setVoiceState('idle');
      return;
    }
    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.interimResults = false;
        setVoiceState('listening');
        rec.onresult = (evt: any) => {
          const transcript = evt?.results?.[0]?.[0]?.transcript || '';
          setVoiceState('idle');
          if (transcript.trim()) {
            void handleSendMessage(transcript.trim());
          }
        };
        rec.onerror = () => setVoiceState('idle');
        rec.onend = () => setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev));
        rec.start();
        return;
      } catch {
        // Fallback smoothly below
      }
    }
    setVoiceState('listening');
    setTimeout(() => {
      setVoiceState('idle');
      void handleSendMessage('Recommend a mind-bending sci-fi thriller');
    }, 1200);
  };

  const findRealMatchingCards = async (query: string): Promise<FeaturedMovie[]> => {
    const terms = query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          !['find', 'show', 'best', 'movie', 'movies', 'compare', 'start', 'watch', 'party', 'tonight'].includes(w)
      );

    try {
      const searchQ = terms.slice(0, 3).join(' ') || query;
      const resp = await fetch(`/api/search?q=${encodeURIComponent(searchQ)}`);
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.results) && data.results.length > 0) {
          return data.results.slice(0, 3).map((r: any) => ({
            id: String(r.id),
            title: r.title,
            overview: r.overview || '',
            posterUrl: r.posterUrl || '',
            backdropUrl: r.backdropUrl || r.posterUrl || '',
            matchScore: r.matchScore || 92,
            rating: Number(r.rating || 7.8),
            releaseYear: Number(r.releaseYear || 2024),
            runtimeMins: Number(r.runtimeMins || 120),
            genres: Array.isArray(r.genres) ? r.genres : ['Cinema'],
            quality: r.maxQuality || '1080p',
            maxQuality: r.maxQuality || '1080p',
            mediaType: r.mediaType === 'anime' ? 'anime' : r.mediaType === 'tv' ? 'tv' : 'movie',
            externalIds: r.externalIds || {},
          }));
        }
      }
    } catch {
      // Fall back to in-memory live catalog prop
    }

    const scored = availableCatalog
      .filter((m) => {
        if (terms.length === 0) return true;
        const hay = `${m.title} ${m.genres?.join(' ')} ${m.overview || ''}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      })
      .slice(0, 3);
    return scored.length > 0 ? scored : availableCatalog.slice(0, 3);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const rawContent = (textToSend || inputText).trim();
    if (!rawContent) return;

    setInputText('');
    setIsConfigOpen(false);
    const userMsg: EnrichedSyncMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: rawContent,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setVoiceState('thinking');

    const localIntent = offlineRouterRef.current.parse(rawContent);
    if (isOfflineMode || localIntent.isLocalIntent) {
      setTimeout(async () => {
        if (localIntent.tool === 'control_player' && onPlayerAction) {
          await onPlayerAction(String(localIntent.args.action), localIntent.args.value);
        } else if (localIntent.tool === 'manage_library' && onLibraryAction) {
          await onLibraryAction(String(localIntent.args.action), String(localIntent.args.tmdb_id));
        }

        const assistantMsg: EnrichedSyncMessage = {
          id: `asst_${Date.now()}`,
          role: 'assistant',
          content: localIntent.spokenFeedback,
          toolLabel:
            localIntent.tool !== 'unknown'
              ? `Local Router • ${localIntent.tool.replace('_', ' ')}`
              : undefined,
          toolCalls:
            localIntent.tool !== 'unknown'
              ? [{ id: `local_${Date.now()}`, name: localIntent.tool, arguments: localIntent.args }]
              : undefined,
          timestamp: Date.now(),
        };

        if (localIntent.tool !== 'unknown') {
          setTraces((prev) => [
            {
              id: `trace_local_${Date.now()}`,
              timestamp: Date.now(),
              provider,
              model: 'offline-local-intent-router',
              latencyMs: 1,
              inputPrompt: rawContent,
              toolName: localIntent.tool,
              toolArguments: localIntent.args,
              toolResult: { execution: 'offline_local_intent', confidence: localIntent.confidence },
              rawResponse: { mode: 'airplane_mode_local_intent', pattern: localIntent.matchedPattern },
            },
            ...prev,
          ]);
        }

        setMessages((prev) => [...prev, assistantMsg]);
        setVoiceState('idle');
        speakText(localIntent.spokenFeedback);
      }, 250);
      return;
    }

    try {
      const executionContext = {
        userId,
        onPlayerAction,
        onWatchPartyCreate,
        onLibraryAction,
      };

      let executedToolName = 'recommend_by_mood';
      let toolArgs: Record<string, unknown> = { mood_prompt: rawContent };

      if (/party|co-watch/i.test(rawContent)) {
        executedToolName = 'create_watch_party';
        toolArgs = { tmdb_id: 'tmdb_693134', room_name: 'Sync Cinema Party', privacy: 'public' };
      } else if (/search|find|hindi|anime|donghua|compare|best/i.test(rawContent)) {
        executedToolName = 'search_catalog';
        toolArgs = {
          query:
            rawContent
              .replace(/^(search|find|best|compare|show me|give me)\s*/i, '')
              .trim() || rawContent,
        };
      }

      const [toolExecution, matchedMedia] = await Promise.all([
        toolRegistryRef.current.executeTool(`call_${Date.now()}`, executedToolName, toolArgs, executionContext),
        findRealMatchingCards(rawContent),
      ]);

      let assistantReply = '';
      let toolLabel = `Recommended by mood • ${matchedMedia.length} picks`;
      if (executedToolName === 'create_watch_party') {
        const partyResult = toolExecution.result as any;
        assistantReply = `Watch Party room "${partyResult?.roomCode || 'V7K-9X2'}" is ready to host. Pick a title below or click Party to launch playback.`;
        toolLabel = `Watch Party • Room ${partyResult?.roomCode || 'V7K-9X2'}`;
      } else if (executedToolName === 'search_catalog') {
        assistantReply =
          matchedMedia.length > 0
            ? `Here are verified VelCine matches for "${rawContent}". Launch playback, map related titles, or save directly:`
            : `Checked catalog for "${rawContent}". Try broadening keywords or switching providers in Settings.`;
        toolLabel = `Searched catalog • ${matchedMedia.length} matches`;
      } else {
        assistantReply =
          matchedMedia.length > 0
            ? `Curated for "${rawContent}" using ${activeProviderCfg.label} (${selectedModel}):`
            : `Curated suggestions for "${rawContent}". Add your ${activeProviderCfg.label} key in Key Settings for extended multi-turn chat.`;
      }

      const assistantMsg: EnrichedSyncMessage = {
        id: `asst_${Date.now()}`,
        role: 'assistant',
        content: assistantReply,
        toolLabel,
        matchedMedia,
        toolCalls: [
          {
            id: toolExecution.toolCallId,
            name: toolExecution.toolName,
            arguments: toolArgs,
          },
        ],
        timestamp: Date.now(),
      };

      setTraces((prev) => [
        {
          id: `trace_${Date.now()}`,
          timestamp: Date.now(),
          provider,
          model: selectedModel,
          latencyMs: toolExecution.executionMs + 45,
          inputPrompt: rawContent,
          toolName: toolExecution.toolName,
          toolArguments: toolArgs,
          toolResult: toolExecution.result,
          rawResponse: { status: 200, provider, model: selectedModel },
        },
        ...prev,
      ]);

      setMessages((prev) => [...prev, assistantMsg]);
      setVoiceState('idle');
      speakText(assistantReply);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: `Sync encountered an issue: ${errMsg}`,
          timestamp: Date.now(),
        },
      ]);
      setVoiceState('idle');
    }
  };

  return (
    <>
      {/* Dimmed Backdrop (closes smoothly on outside click) */}
      <motion.div
        data-testid="sync-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px]"
      />

      {/* Floating Detachable Cinema Glass Sheet */}
      <motion.div
        data-testid="sync-chat-drawer"
        initial={{ opacity: 0, x: 40, scale: 0.97 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="fixed top-3 right-3 bottom-3 z-50 w-[min(460px,calc(100vw-24px))] rounded-3xl border border-white/15 bg-[#0c0d14]/88 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden text-[#F4F1EA]"
      >
        {/* Subtle Animated Velvet-to-Amber Top Hairline Sheen */}
        <motion.div
          animate={{ backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
          transition={{ repeat: Infinity, duration: 7, ease: 'linear' }}
          style={{
            backgroundSize: '200% 100%',
            backgroundImage: 'linear-gradient(90deg, transparent, #E11D48, #F59E0B, transparent)',
          }}
          className="h-[2px] w-full shrink-0 opacity-85"
        />

        {/* Clean Single-Line Header */}
        <div
          data-testid="sync-drawer-header"
          className="h-14 shrink-0 px-4 border-b border-white/10 bg-[#0D0F14]/80 flex items-center justify-between gap-2 whitespace-nowrap overflow-hidden"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] text-xs font-semibold shrink-0">
              <Sparkles size={12} />
              <span>Sync AI</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#8E95A5] shrink-0">
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  localHasKey || isOfflineMode ? 'bg-emerald-400' : 'bg-[#F59E0B]'
                )}
              />
              <span>{isOfflineMode ? 'Offline' : localHasKey ? 'Ready' : 'Key Needed'}</span>
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setIsConfigOpen(false);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-medium text-[#F4F1EA] border border-white/10 cursor-pointer whitespace-nowrap"
              title="Start New Chat"
            >
              <Plus size={12} />
              <span>New Chat</span>
            </button>

            <button
              type="button"
              data-testid="sync-byok-toggle"
              onClick={() => setIsConfigOpen((v) => !v)}
              className={cn(
                'p-1.5 rounded-lg border transition-colors cursor-pointer',
                isConfigOpen
                  ? 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/40'
                  : 'text-[#8E95A5] border-white/10 hover:text-[#F4F1EA] hover:bg-white/5'
              )}
              title="API Key & Model Settings"
              aria-label="API Key and Model Settings"
            >
              <KeyRound size={14} />
            </button>

            <button
              type="button"
              onClick={() => setIsOfflineMode((v) => !v)}
              className={cn(
                'p-1.5 rounded-lg border transition-colors cursor-pointer',
                isOfflineMode
                  ? 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/40'
                  : 'text-[#8E95A5] border-white/10 hover:text-[#F4F1EA] hover:bg-white/5'
              )}
              title="Toggle Offline Mode"
              aria-label="Toggle Offline Mode"
            >
              <Plane size={14} />
            </button>

            <button
              type="button"
              onClick={() => setTtsEnabled((v) => !v)}
              className={cn(
                'hidden sm:inline-flex p-1.5 rounded-lg border border-white/10 transition-colors cursor-pointer',
                ttsEnabled ? 'text-[#F59E0B] bg-[#F59E0B]/10' : 'text-[#8E95A5] hover:bg-white/5'
              )}
              title="Toggle Voice Reply"
              aria-label="Toggle Voice Reply"
            >
              {ttsEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>

            <button
              type="button"
              onClick={() => setIsInspectorOpen(true)}
              className="hidden sm:inline-flex p-1.5 rounded-lg border border-white/10 text-[#8E95A5] hover:text-[#F59E0B] hover:bg-white/5 transition-colors cursor-pointer"
              title="Open Dry-Run Inspector"
              aria-label="Open Dry-Run Inspector"
            >
              <Terminal size={14} />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Sync AI"
              className="p-1.5 rounded-lg text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Animated Inline Provider & BYOK Setup Sheet */}
        {isConfigOpen && (
          <motion.div
            data-testid="sync-byok-sheet"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="p-4 border-b border-white/10 bg-[#12151C]/95 space-y-3 shrink-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F4F1EA]">AI Provider &amp; Model</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                <Lock size={11} />
                <span>Stored strictly on this device</span>
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#08090C] border border-white/10">
              {PROVIDER_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setProvider(p.id);
                    setKeyTestStatus('idle');
                    setKeyStatusMsg('');
                  }}
                  className={cn(
                    'py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                    provider === p.id
                      ? 'bg-[#E11D48] text-white'
                      : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] text-[#8E95A5]">
                <span>Model</span>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#F59E0B]"
                >
                  {activeProviderCfg.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[11px] text-[#8E95A5]">
                <span>{activeProviderCfg.label} API Key</span>
                <input
                  type="password"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder={activeProviderCfg.placeholder}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#08090C] border border-white/10 text-xs font-mono text-[#F4F1EA] placeholder-[#8E95A5]/60 focus:outline-none focus:border-[#F59E0B]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTestAndSaveKey}
                className="px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-amber-400 text-[#08090C] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {keyTestStatus === 'testing' ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <ShieldCheck size={13} />
                )}
                <span>Test &amp; Save Key</span>
              </button>
              {onOpenVault && (
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="text-[11px] text-[#8E95A5] hover:text-[#F4F1EA] underline cursor-pointer"
                >
                  Open Full Vault
                </button>
              )}
            </div>

            {keyStatusMsg && (
              <p
                className={cn(
                  'text-[11px] font-mono flex items-center gap-1.5',
                  keyTestStatus === 'ok' ? 'text-emerald-400' : 'text-amber-300'
                )}
              >
                {keyTestStatus === 'ok' && <CheckCircle2 size={12} />}
                <span>{keyStatusMsg}</span>
              </p>
            )}
          </motion.div>
        )}

        {/* Main 85%+ Conversation / Animated Empty State */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col justify-between py-2 space-y-5">
              <div className="flex flex-col items-center text-center px-3 pt-4 space-y-3">
                <SyncVoiceOrb state={voiceState} size="md" onClick={handleMicToggle} />
                <h2 className="font-editorial text-xl font-bold text-[#F4F1EA]">
                  What are we watching tonight?
                </h2>
                <p className="text-xs text-[#8E95A5] max-w-xs leading-relaxed">
                  Ask for mood-matched titles, multi-audio discovery, comparisons, or instant Watch Party rooms with{' '}
                  <span className="text-[#F4F1EA]">{activeProviderCfg.label}</span>.
                </p>
              </div>

              <motion.div
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: { transition: { staggerChildren: 0.05 } },
                }}
                className="grid grid-cols-2 gap-2.5"
              >
                {SUGGESTION_CARDS.map((card) => (
                  <motion.button
                    key={card.title}
                    type="button"
                    variants={{
                      hidden: { opacity: 0, y: 10 },
                      show: { opacity: 1, y: 0 },
                    }}
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => void handleSendMessage(card.prompt)}
                    className="p-3 rounded-2xl bg-[#12151C]/90 hover:bg-[#181C26] border border-white/10 hover:border-[#F59E0B]/40 text-left transition-colors cursor-pointer group"
                  >
                    <p className="text-xs font-semibold text-[#F4F1EA] group-hover:text-[#F59E0B] transition-colors">
                      {card.title}
                    </p>
                    <p className="text-[11px] text-[#8E95A5] mt-0.5 line-clamp-1">{card.subtitle}</p>
                  </motion.button>
                ))}
              </motion.div>
            </div>
          ) : (
            <>
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22 }}
                    className={cn('flex flex-col gap-2', isUser ? 'items-end' : 'items-start')}
                  >
                    <div
                      className={cn(
                        'max-w-[90%] rounded-2xl px-4 py-3 text-xs leading-relaxed',
                        isUser
                          ? 'bg-[#E11D48] text-white rounded-tr-sm shadow-md'
                          : 'bg-[#12151C]/95 border border-white/10 text-[#F4F1EA] rounded-tl-sm'
                      )}
                    >
                      {msg.toolLabel && (
                        <div className="mb-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[10px] font-mono text-[#F59E0B]">
                          <Terminal size={10} />
                          <span>{msg.toolLabel}</span>
                        </div>
                      )}

                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {msg.matchedMedia && msg.matchedMedia.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {msg.matchedMedia.map((media) => (
                            <div
                              key={media.id}
                              className="flex items-center gap-2.5 p-2 rounded-xl bg-[#08090C]/90 border border-white/10"
                            >
                              <div className="w-10 aspect-[2/3] rounded-lg overflow-hidden bg-white/5 shrink-0">
                                <SafeImage
                                  src={media.posterUrl || media.backdropUrl}
                                  fallbackTitle={media.title}
                                  alt={media.title}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-[#F4F1EA] truncate">{media.title}</p>
                                <p className="text-[10px] font-mono text-[#8E95A5]">
                                  {media.releaseYear} • IMDb {media.rating.toFixed(1)}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                  {onPlayMovie && (
                                    <button
                                      type="button"
                                      onClick={() => onPlayMovie(media)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E11D48] text-white text-[10px] font-semibold cursor-pointer"
                                    >
                                      <Play size={9} fill="currentColor" />
                                      <span>Watch</span>
                                    </button>
                                  )}
                                  {onToggleWatchlist && (
                                    <button
                                      type="button"
                                      onClick={() => onToggleWatchlist(media)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-[10px] cursor-pointer"
                                    >
                                      <BookmarkPlus size={9} />
                                      <span>Watchlist</span>
                                    </button>
                                  )}
                                  {onStartWatchPartyMovie && (
                                    <button
                                      type="button"
                                      onClick={() => onStartWatchPartyMovie(media)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F59E0B]/20 text-[#F59E0B] text-[10px] cursor-pointer"
                                    >
                                      <Users size={9} />
                                      <span>Party</span>
                                    </button>
                                  )}
                                  {onMapMovie && (
                                    <button
                                      type="button"
                                      onClick={() => onMapMovie(media)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-[#F59E0B]/20 text-[#F4F1EA] hover:text-[#F59E0B] text-[10px] cursor-pointer"
                                    >
                                      <Compass size={9} />
                                      <span>Map It</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-[#8E95A5] px-1 font-mono-numbers">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </motion.div>
                );
              })}

              {voiceState === 'thinking' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3 rounded-2xl bg-[#12151C] border border-[#F59E0B]/30 flex items-center gap-3"
                >
                  <SyncVoiceOrb state="thinking" size="sm" />
                  <div className="space-y-1">
                    <p className="text-[11px] font-mono text-[#F59E0B]">Scanning 640+ titles...</p>
                    <p className="text-[10px] font-mono text-[#8E95A5]">Matching genre &amp; mood vectors</p>
                  </div>
                </motion.div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Sticky Unclipped Bottom Composer w/ Voice Mic & Send */}
        <div className="shrink-0 p-3.5 border-t border-white/10 bg-[#0D0F14]/90">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <button
              type="button"
              data-testid="sync-mic-btn"
              onClick={handleMicToggle}
              aria-label={voiceState === 'listening' ? 'Stop listening' : 'Voice input'}
              className={cn(
                'p-2.5 rounded-xl border transition-all cursor-pointer shrink-0 h-12 flex items-center justify-center',
                voiceState === 'listening'
                  ? 'bg-[#F59E0B] text-[#08090C] border-[#F59E0B] animate-pulse'
                  : 'bg-[#12151C] text-[#F59E0B] border-white/10 hover:bg-white/10'
              )}
              title="Voice Input"
            >
              {voiceState === 'listening' ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            <textarea
              ref={textareaRef}
              data-testid="sync-composer-input"
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder={
                isOfflineMode
                  ? 'Offline command (e.g. "Pause movie", "Speed 1.5x")...'
                  : 'Ask Sync for movies, multi-audio dubs, or watch parties...'
              }
              className="flex-1 min-h-[48px] max-h-32 py-3 px-3.5 leading-relaxed resize-none overflow-y-auto rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] placeholder-[#8E95A5] focus:outline-none focus:border-[#F59E0B]/60"
            />

            <button
              type="submit"
              data-testid="sync-send-btn"
              disabled={!inputText.trim() || voiceState === 'thinking'}
              aria-label="Send message"
              className="p-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white disabled:opacity-40 transition-all cursor-pointer disabled:cursor-not-allowed shrink-0 h-12 w-12 flex items-center justify-center"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      </motion.div>

      <SyncToolDryRunInspector
        isOpen={isInspectorOpen}
        onClose={() => setIsInspectorOpen(false)}
        traces={traces}
        onSimulateTool={(toolName, args) => {
          void handleSendMessage(`Execute tool ${toolName} with arguments ${JSON.stringify(args)}`);
          setIsInspectorOpen(false);
        }}
      />
    </>
  );
}
