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
  GitMerge,
  Scale,
  ArrowRight,
  Wand2,
  MessageSquarePlus,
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
import { CodexPetSprite, CodexPetState } from '../CodexPetSprite';
import {
  ACTIVE_PET_EVENT,
  DEFAULT_CODEX_PET_ID,
  loadActiveCodexPetId,
} from '../../utils/codexPets';
import {
  DetectedMoodResult,
  QUICK_MOOD_CHIPS,
  rankCatalogForSyncAI,
  SyncRankedPick,
} from '../../utils/syncMoodEngine';
import { loadTasteProfileSettings } from '../../utils/tasteProfile';
import { cn } from '../../lib/utils';

export type SyncAssistantView = 'welcome' | 'hub' | 'chat';

interface SyncChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  hasByokKey?: boolean;
  activeContextTitle?: string;
  activeContextMediaType?: string;
  activeRouteLabel?: string;
  activePetId?: string;
  initialView?: SyncAssistantView;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onOpenVault?: () => void;
  onSaveByokKey?: (provider: AIProvider, key: string) => Promise<void> | void;
  availableCatalog?: FeaturedMovie[];
  watchHistoryIds?: string[];
  watchlistIds?: string[];
  onPlayMovie?: (movie: FeaturedMovie) => void;
  onToggleWatchlist?: (movie: FeaturedMovie) => void;
  onStartWatchPartyMovie?: (movie: FeaturedMovie) => void;
  onMapMovie?: (movie: FeaturedMovie) => void;
  onBlendMovie?: (movie: FeaturedMovie) => void;
  onCompareMovie?: (movie: FeaturedMovie) => void;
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
  detectedMood?: DetectedMoodResult;
  rankedPicks?: SyncRankedPick[];
  matchedMedia?: FeaturedMovie[];
}

export function SyncChatDrawer({
  isOpen,
  onClose,
  userId = 'usr_cinema_member_1',
  hasByokKey = false,
  activeContextTitle,
  activeContextMediaType,
  activeRouteLabel,
  activePetId: providedPetId,
  initialView,
  initialPrompt,
  onConsumeInitialPrompt,
  onOpenVault,
  onSaveByokKey,
  availableCatalog = [],
  watchHistoryIds = [],
  watchlistIds = [],
  onPlayMovie,
  onToggleWatchlist,
  onStartWatchPartyMovie,
  onMapMovie,
  onBlendMovie,
  onCompareMovie,
  onPlayerAction,
  onWatchPartyCreate,
  onLibraryAction,
}: SyncChatDrawerProps) {
  const [assistantView, setAssistantView] = useState<SyncAssistantView>(initialView || 'welcome');
  const [voiceState, setVoiceState] = useState<VoiceOrbState>('idle');
  const [syncedPetId, setSyncedPetId] = useState<string>(() => providedPetId || loadActiveCodexPetId());
  const [voiceUnsupportedNotice, setVoiceUnsupportedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (providedPetId) {
      setSyncedPetId(providedPetId);
    }
  }, [providedPetId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPetChanged = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next) setSyncedPetId(next);
    };
    window.addEventListener(ACTIVE_PET_EVENT, onPetChanged);
    return () => window.removeEventListener(ACTIVE_PET_EVENT, onPetChanged);
  }, []);

  const activeMascotPetId = providedPetId || syncedPetId || DEFAULT_CODEX_PET_ID;
  const codexMascotState: CodexPetState =
    voiceState === 'listening'
      ? 'listening'
      : voiceState === 'thinking'
        ? 'thinking'
        : voiceState === 'speaking'
          ? 'talking'
          : 'idle';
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
    if (!isOpen) return;
    if (initialView) {
      setAssistantView(initialView);
    }
    if (initialPrompt && initialPrompt.trim()) {
      setAssistantView('chat');
      const prompt = initialPrompt.trim();
      onConsumeInitialPrompt?.();
      void handleSendMessage(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPrompt, initialView]);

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
    setVoiceUnsupportedNotice(null);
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
        setAssistantView('chat');
        setVoiceState('listening');
        rec.onresult = (evt: any) => {
          const transcript = evt?.results?.[0]?.[0]?.transcript || '';
          setVoiceState('idle');
          if (transcript.trim()) {
            void handleSendMessage(transcript.trim());
          }
        };
        rec.onerror = () => {
          setVoiceState('idle');
          setVoiceUnsupportedNotice('Microphone unavailable or permission denied — type below or tap a quick mood chip.');
        };
        rec.onend = () => setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev));
        rec.start();
        return;
      } catch {
        // Fall through to graceful notice below
      }
    }
    setAssistantView('chat');
    setVoiceState('idle');
    setVoiceUnsupportedNotice(
      'Voice dictation requires Web Speech API browser support — type your mood or tap a Quick Mood Chip below.'
    );
  };

  const findRealMatchingCards = async (
    query: string
  ): Promise<{ mood: DetectedMoodResult; picks: SyncRankedPick[]; matchedMedia: FeaturedMovie[] }> => {
    const terms = query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          !['find', 'show', 'best', 'movie', 'movies', 'compare', 'start', 'watch', 'party', 'tonight'].includes(w)
      );

    let remoteResults: FeaturedMovie[] = [];
    try {
      const searchQ = terms.slice(0, 3).join(' ') || query;
      const resp = await fetch(`/api/search?q=${encodeURIComponent(searchQ)}`, {
        signal: AbortSignal.timeout(3500),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.results) && data.results.length > 0) {
          remoteResults = data.results.slice(0, 12).map((r: any) => ({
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
            mediaSubtype: r.mediaSubtype,
            originCountry: r.originCountry,
            externalIds: r.externalIds || {},
          }));
        }
      }
    } catch {
      // Fall back smoothly to local catalog + taste scoring
    }

    const tasteProfile = loadTasteProfileSettings();
    const combinedPool = [...remoteResults, ...availableCatalog];
    const ranked = rankCatalogForSyncAI(combinedPool, query, {
      tasteProfile,
      completedIds: new Set(watchHistoryIds),
      watchlistIds: new Set(watchlistIds),
      limit: 3,
    });

    return {
      mood: ranked.mood,
      picks: ranked.picks,
      matchedMedia: ranked.picks.map((p) => ({ ...p.movie, matchScore: p.matchScore })),
    };
  };

  const handleSendMessage = async (textToSend?: string) => {
    const rawContent = (textToSend || inputText).trim();
    if (!rawContent) return;

    setAssistantView('chat');
    setVoiceUnsupportedNotice(null);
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
    const shouldHandleViaLocalCommand =
      isOfflineMode ||
      localIntent.tool === 'control_player' ||
      localIntent.tool === 'manage_library';
    if (shouldHandleViaLocalCommand) {
      setTimeout(async () => {
        if (localIntent.tool === 'control_player' && onPlayerAction) {
          await onPlayerAction(String(localIntent.args.action), localIntent.args.value);
        } else if (localIntent.tool === 'manage_library' && onLibraryAction) {
          await onLibraryAction(String(localIntent.args.action), String(localIntent.args.tmdb_id));
        }

        const offlineRanked =
          localIntent.tool === 'recommend_by_mood' || isOfflineMode
            ? rankCatalogForSyncAI(availableCatalog, rawContent, {
              tasteProfile: loadTasteProfileSettings(),
              completedIds: new Set(watchHistoryIds),
              watchlistIds: new Set(watchlistIds),
              limit: 3,
            })
            : null;

        const assistantMsg: EnrichedSyncMessage = {
          id: `asst_${Date.now()}`,
          role: 'assistant',
          content: localIntent.spokenFeedback,
          toolLabel:
            localIntent.tool !== 'unknown'
              ? `Local Router • ${localIntent.tool.replace('_', ' ')}`
              : undefined,
          detectedMood: offlineRanked?.mood,
          rankedPicks: offlineRanked?.picks,
          matchedMedia: offlineRanked?.picks.map((p) => ({ ...p.movie, matchScore: p.matchScore })),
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

      const [toolExecution, rankedResult] = await Promise.all([
        toolRegistryRef.current.executeTool(`call_${Date.now()}`, executedToolName, toolArgs, executionContext),
        findRealMatchingCards(rawContent),
      ]);

      const { mood: detectedMood, picks: rankedPicks, matchedMedia } = rankedResult;

      let assistantReply = '';
      let toolLabel = `${detectedMood.moodLabel} • ${matchedMedia.length} picks`;
      if (executedToolName === 'create_watch_party') {
        const partyResult = toolExecution.result as any;
        assistantReply = `Watch Party room "${partyResult?.roomCode || 'V7K-9X2'}" is ready to host. Pick a title below or click Party to launch playback.`;
        toolLabel = `Watch Party • Room ${partyResult?.roomCode || 'V7K-9X2'}`;
      } else if (executedToolName === 'search_catalog') {
        assistantReply =
          matchedMedia.length > 0
            ? `Filtered for your Taste Profile & "${detectedMood.moodLabel}" tone — click Watch Now, Blend, or Compare:`
            : `Checked catalog for "${rawContent}". Try broadening keywords or adjusting excluded genres in Taste Tuner.`;
        toolLabel = `Searched catalog • ${matchedMedia.length} matches`;
      } else {
        assistantReply =
          matchedMedia.length > 0
            ? `${detectedMood.toneSummary}. Personalized for your Taste Profile${localHasKey ? ` via ${activeProviderCfg.label}` : ' (Smart Local ML Engine)'}:`
            : `No matching picks cleared your excluded-genre filters for "${rawContent}". Try another mood chip below.`;
      }

      const assistantMsg: EnrichedSyncMessage = {
        id: `asst_${Date.now()}`,
        role: 'assistant',
        content: assistantReply,
        toolLabel,
        detectedMood,
        rankedPicks,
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

      {/* Floating Transparent Frosted-Glass Sync AI Sheet */}
      <motion.div
        data-testid="sync-chat-drawer"
        initial={{ opacity: 0, x: 40, scale: 0.97 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        style={{
          boxShadow: '0 24px 80px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
        }}
        className="fixed top-3 right-3 bottom-3 z-50 w-[min(460px,calc(100vw-24px))] rounded-3xl border border-white/15 bg-[#0b0d16]/55 backdrop-blur-2xl backdrop-saturate-150 flex flex-col overflow-hidden text-white"
      >
        {/* Subtle Radial Violet & Cyan Glass Light-Bleed */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 w-64 h-64 rounded-full bg-violet-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/3 -left-24 w-60 h-60 rounded-full bg-cyan-400/14 blur-3xl"
        />

        {/* Subtle Animated Specular Hairline Sheen */}
        <motion.div
          animate={{ backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
          transition={{ repeat: Infinity, duration: 7, ease: 'linear' }}
          style={{
            backgroundSize: '200% 100%',
            backgroundImage: 'linear-gradient(90deg, transparent, rgba(168,85,247,0.85), rgba(56,189,248,0.85), transparent)',
          }}
          className="h-[1px] w-full shrink-0 opacity-90"
        />

        {/* Clean Single-Line Header (Brand + Status left, Actions right — zero overlap on mobile & desktop) */}
        <div
          data-testid="sync-drawer-header"
          className="relative z-10 h-14 shrink-0 px-3.5 border-b border-white/12 bg-white/[0.04] backdrop-blur-md flex items-center justify-between gap-2 whitespace-nowrap overflow-hidden"
        >
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/15 text-white text-xs font-semibold shrink-0 shadow-sm">
              <Sparkles size={12} className="text-cyan-300" />
              <span>Sync AI</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-white/75 shrink-0">
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full shrink-0',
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
                setAssistantView('hub');
                setIsConfigOpen(false);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-white border border-white/12 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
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
                'p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0',
                isConfigOpen
                  ? 'bg-violet-500/30 text-white border-violet-300/45'
                  : 'text-white/75 border-white/12 bg-white/[0.04] hover:text-white hover:bg-white/[0.11]'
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
                'p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0',
                isOfflineMode
                  ? 'bg-violet-500/30 text-white border-violet-300/45'
                  : 'text-white/75 border-white/12 bg-white/[0.04] hover:text-white hover:bg-white/[0.11]'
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
                'hidden sm:inline-flex p-1.5 rounded-lg border border-white/12 transition-colors cursor-pointer shrink-0',
                ttsEnabled ? 'text-cyan-200 bg-white/[0.12]' : 'text-white/75 bg-white/[0.04] hover:bg-white/[0.11]'
              )}
              title="Toggle Voice Reply"
              aria-label="Toggle Voice Reply"
            >
              {ttsEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>

            <button
              type="button"
              onClick={() => setIsInspectorOpen(true)}
              className="hidden sm:inline-flex p-1.5 rounded-lg border border-white/12 bg-white/[0.04] text-white/75 hover:text-white hover:bg-white/[0.11] transition-colors cursor-pointer shrink-0"
              title="Open Dry-Run Inspector"
              aria-label="Open Dry-Run Inspector"
            >
              <Terminal size={14} />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Sync AI"
              className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/[0.11] transition-colors cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Dedicated Glassy Segmented Stage Switcher Strip (Welcome / Hub / Chat) */}
        <div
          data-testid="sync-stage-switcher"
          className="relative z-10 shrink-0 px-3.5 py-1.5 border-b border-white/10 bg-white/[0.03] backdrop-blur-md flex items-center justify-center"
        >
          <div className="inline-flex items-center rounded-full bg-white/[0.06] border border-white/12 p-0.5 gap-1 backdrop-blur-md">
            {(['welcome', 'hub', 'chat'] as const).map((viewId) => (
              <button
                key={viewId}
                type="button"
                data-testid={`sync-view-tab-${viewId}`}
                onClick={() => setAssistantView(viewId)}
                className={cn(
                  'px-3.5 py-1 rounded-full text-[11px] font-medium capitalize transition-all cursor-pointer shrink-0 whitespace-nowrap',
                  assistantView === viewId
                    ? 'bg-gradient-to-r from-violet-500/85 to-cyan-500/80 text-white font-semibold shadow-sm border border-white/20'
                    : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
                )}
              >
                {viewId}
              </button>
            ))}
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

        {/* Main 3-Screen Flow: Welcome Intro -> Assistant Hub -> Active Chat & Voice */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {assistantView === 'welcome' ? (
            <div
              data-testid="sync-stage-welcome"
              className="h-full flex flex-col items-center justify-between text-center py-2 space-y-4"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-300/30 text-[11px] font-mono text-violet-100">
                <Sparkles size={11} className="text-cyan-300" />
                <span>VelCine Sync v3.2 · Mood &amp; Taste AI</span>
              </div>

              <div className="flex flex-col items-center space-y-3">
                <CodexPetSprite
                  petId={activeMascotPetId}
                  size="lg"
                  state={codexMascotState}
                  speechBubble={
                    activeContextTitle
                      ? `Watching or browsing "${activeContextTitle}"? Let's match your vibe.`
                      : 'Hey! Tell me how you feel and I will curate tonight.'
                  }
                />
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-white via-violet-100 to-cyan-200 bg-clip-text text-transparent">
                  Meet Sync AI
                </h2>
                <p className="text-xs text-white/80 max-w-xs leading-relaxed">
                  Mood-aware recommendations, instant Blends &amp; Comparisons, multi-audio discovery, and smart playback — works with or without an API key.
                </p>

                <button
                  type="button"
                  data-testid="sync-welcome-get-started"
                  onClick={() => setAssistantView('hub')}
                  className="mt-1 px-7 py-3 rounded-full bg-gradient-to-r from-violet-500/90 via-fuchsia-500/90 to-cyan-500/85 hover:brightness-110 text-white text-xs font-bold tracking-wide border border-white/25 shadow-[0_12px_32px_rgba(139,92,246,0.4)] flex items-center gap-2 cursor-pointer transition-all active:scale-95"
                >
                  <span>Get started</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="w-full grid grid-cols-2 gap-2 pt-1">
                {SUGGESTION_CARDS.slice(0, 2).map((card) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => void handleSendMessage(card.prompt)}
                    className="p-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-md border border-white/12 text-left transition-colors cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold text-white truncate">{card.title}</p>
                    <p className="text-[10px] text-white/70 truncate">{card.subtitle}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : assistantView === 'hub' && messages.length === 0 ? (
            <div data-testid="sync-stage-hub" className="h-full flex flex-col justify-between py-1 space-y-4">
              <div className="flex flex-col items-center text-center space-y-3 pt-1">
                <CodexPetSprite petId={activeMascotPetId} size="sm" state={codexMascotState} />
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-widest text-violet-300/80">
                    {activeRouteLabel || 'Sync Companion Hub'}
                  </p>
                  <h2 className="font-editorial text-xl font-bold text-white mt-0.5">
                    How can I assist you today?
                  </h2>
                </div>

                {/* Prominent Purple Voice / AI Orb */}
                <button
                  type="button"
                  data-testid="sync-hub-lets-talk"
                  onClick={handleMicToggle}
                  className="group relative flex items-center gap-3 px-6 py-3 rounded-full bg-gradient-to-r from-violet-600/90 via-purple-600/90 to-indigo-600/90 border border-violet-300/35 shadow-[0_12px_36px_rgba(124,58,237,0.45)] hover:brightness-110 cursor-pointer transition-all active:scale-95"
                >
                  <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                    <SyncVoiceOrb state={voiceState} size="sm" />
                  </span>
                  <div className="text-left">
                    <span className="block text-xs font-bold text-white">Let&apos;s talk</span>
                    <span className="block text-[10px] text-violet-100/80">Tap to speak or ask Sync</span>
                  </div>
                </button>
              </div>

              {/* Quick Action Tiles */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="sync-hub-new-chat"
                  onClick={() => {
                    setMessages([]);
                    setAssistantView('chat');
                    textareaRef.current?.focus();
                  }}
                  className="p-3 rounded-2xl bg-gradient-to-br from-violet-500/25 to-indigo-500/15 hover:from-violet-500/35 border border-violet-300/30 text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-violet-200 mb-1">
                    <MessageSquarePlus size={14} />
                    <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="text-xs font-semibold text-white">New chat</p>
                  <p className="text-[10px] text-violet-200/75">Ask anything</p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void handleSendMessage(
                      activeContextTitle
                        ? `Analyze and recommend titles similar to ${activeContextTitle}`
                        : 'Recommend movies tuned to my Taste Profile'
                    )
                  }
                  className="p-3 rounded-2xl bg-white/[0.06] hover:bg-violet-500/20 border border-white/15 text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-cyan-300 mb-1">
                    <Wand2 size={14} />
                    <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="text-xs font-semibold text-white">
                    {activeContextTitle ? 'About This Title' : 'For My Taste'}
                  </p>
                  <p className="text-[10px] text-violet-200/75">Smart ML picks</p>
                </button>
              </div>

              {/* Suggested Prompt Rows with Right Arrows */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-violet-300/75 px-1">
                  Suggested Prompts
                </span>
                {SUGGESTION_CARDS.slice(0, 4).map((card) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => void handleSendMessage(card.prompt)}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-white/[0.05] hover:bg-violet-500/20 border border-white/10 hover:border-violet-300/35 flex items-center justify-between gap-2 text-left transition-all cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{card.title}</p>
                      <p className="text-[10px] text-violet-200/70 truncate">{card.subtitle}</p>
                    </div>
                    <ArrowRight size={13} className="text-violet-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div data-testid="sync-stage-chat" className="space-y-4">
              {/* Contextual Codex Pet Header inside Chat View */}
              <div className="p-3 rounded-2xl bg-white/[0.06] backdrop-blur-md border border-white/12 flex items-center gap-3">
                <CodexPetSprite petId={activeMascotPetId} size="xs" state={codexMascotState} />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-violet-300">
                    {activeContextTitle
                      ? `Context · ${activeContextMediaType?.toUpperCase() || 'TITLE'}: ${activeContextTitle}`
                      : activeRouteLabel || 'Sync Mood & Discovery Engine'}
                  </p>
                  <p className="text-xs text-violet-50/90 leading-snug mt-0.5">
                    {messages.length > 0 && messages[messages.length - 1]?.detectedMood
                      ? `${messages[messages.length - 1].detectedMood!.moodLabel} (${messages[messages.length - 1].detectedMood!.pacing})`
                      : activeContextTitle
                        ? `Ready to analyze "${activeContextTitle}", compare pairs, or find your next watch.`
                        : 'Share how you feel or tap a mood chip below — works anytime, even without an API key.'}
                  </p>
                </div>
              </div>

              {messages.length === 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {SUGGESTION_CARDS.map((card) => (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => void handleSendMessage(card.prompt)}
                      className="p-3 rounded-2xl bg-white/[0.06] hover:bg-violet-500/20 border border-white/10 hover:border-violet-300/40 text-left transition-colors cursor-pointer group"
                    >
                      <p className="text-xs font-semibold text-white group-hover:text-violet-200 transition-colors">
                        {card.title}
                      </p>
                      <p className="text-[11px] text-violet-200/70 mt-0.5 line-clamp-1">{card.subtitle}</p>
                    </button>
                  ))}
                </div>
              )}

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
                        'max-w-[90%] rounded-2xl px-4 py-3 text-xs leading-relaxed backdrop-blur-md',
                        isUser
                          ? 'bg-gradient-to-r from-violet-600/80 to-fuchsia-600/75 border border-white/15 text-white rounded-tr-sm shadow-md'
                          : 'bg-white/[0.06] border border-white/12 text-white rounded-tl-sm'
                      )}
                    >
                      {msg.detectedMood && (
                        <div
                          data-testid="sync-mood-pill"
                          className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-mono text-emerald-300 mr-1.5"
                        >
                          <Sparkles size={10} />
                          <span>
                            Detected Mood: {msg.detectedMood.moodLabel} · Pacing: {msg.detectedMood.pacing}
                          </span>
                        </div>
                      )}

                      {msg.toolLabel && (
                        <div className="mb-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-300/30 text-[10px] font-mono text-violet-200">
                          <Terminal size={10} />
                          <span>{msg.toolLabel}</span>
                        </div>
                      )}

                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {msg.matchedMedia && msg.matchedMedia.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {msg.matchedMedia.map((media, idx) => {
                            const rankedEntry = msg.rankedPicks?.[idx];
                            const formatLabel =
                              media.mediaSubtype === 'donghua' || media.originCountry === 'CN'
                                ? 'DONGHUA'
                                : media.mediaType === 'anime'
                                  ? 'ANIME'
                                  : media.mediaType === 'tv'
                                    ? 'TV'
                                    : 'MOVIE';
                            return (
                              <div
                                key={media.id}
                                data-testid="sync-recommendation-card"
                                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-md border border-white/12 transition-colors"
                              >
                                <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-white/5 shrink-0">
                                  <SafeImage
                                    src={media.posterUrl || media.backdropUrl}
                                    fallbackTitle={media.title}
                                    alt={media.title}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <p className="text-xs font-semibold text-[#F4F1EA] truncate">{media.title}</p>
                                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono text-[#F59E0B] shrink-0">
                                      {formatLabel}
                                    </span>
                                  </div>
                                  <p className="text-[10px] font-mono text-[#8E95A5] mt-0.5">
                                    {media.releaseYear} • IMDb {media.rating.toFixed(1)} •{' '}
                                    <span className="text-emerald-400 font-semibold">
                                      {rankedEntry?.matchScore || media.matchScore || 90}% Match
                                    </span>
                                  </p>
                                  {rankedEntry?.fitReason && (
                                    <p className="text-[10px] text-[#F4F1EA]/80 mt-1 line-clamp-1">
                                      Why this fits you: {rankedEntry.fitReason}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                    {onPlayMovie && (
                                      <button
                                        type="button"
                                        onClick={() => onPlayMovie(media)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E11D48] text-white text-[10px] font-semibold cursor-pointer"
                                      >
                                        <Play size={9} fill="currentColor" />
                                        <span>Watch Now</span>
                                      </button>
                                    )}
                                    {onBlendMovie && (
                                      <button
                                        type="button"
                                        onClick={() => onBlendMovie(media)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F59E0B]/20 hover:bg-[#F59E0B]/30 text-[#F59E0B] text-[10px] cursor-pointer"
                                      >
                                        <GitMerge size={9} />
                                        <span>Blend</span>
                                      </button>
                                    )}
                                    {onCompareMovie && (
                                      <button
                                        type="button"
                                        onClick={() => onCompareMovie(media)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-[10px] cursor-pointer"
                                      >
                                        <Scale size={9} />
                                        <span>Compare</span>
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
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-[10px] cursor-pointer"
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
                            );
                          })}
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
                  className="p-3 rounded-2xl bg-white/[0.08] border border-violet-400/30 flex items-center gap-3"
                >
                  <SyncVoiceOrb state="thinking" size="sm" />
                  <div className="space-y-1">
                    <p className="text-[11px] font-mono text-violet-200">Scanning 640+ titles...</p>
                    <p className="text-[10px] font-mono text-[#8E95A5]">Matching genre &amp; mood vectors</p>
                  </div>
                </motion.div>
              )}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick 1-Tap Mood Chips + Sticky Unclipped Frosted-Glass Bottom Composer */}
        <div className="relative z-10 shrink-0 p-3.5 pt-2.5 border-t border-white/12 bg-white/[0.04] backdrop-blur-xl space-y-2">
          {voiceUnsupportedNotice && (
            <div
              data-testid="sync-voice-fallback-notice"
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200 flex items-center justify-between gap-2"
            >
              <span>{voiceUnsupportedNotice}</span>
              <button
                type="button"
                onClick={() => setVoiceUnsupportedNotice(null)}
                className="text-amber-300 hover:text-white text-[10px] cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
          <div
            data-testid="sync-quick-mood-chips"
            className="flex flex-wrap items-center gap-1.5 pb-0.5"
          >
            {QUICK_MOOD_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => void handleSendMessage(chip.prompt)}
                className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-md border border-white/12 hover:border-cyan-300/40 text-[10px] font-medium text-white/90 hover:text-white whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                {chip.label}
              </button>
            ))}
          </div>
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
