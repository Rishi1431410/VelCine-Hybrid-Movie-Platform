import { NormalizedAudioTrack, NormalizedSubtitleTrack } from '@velcine/providers';

export const PLAYBACK_PREF_AUDIO_KEY = 'velcine_pref_audio';
export const PLAYBACK_PREF_QUALITY_KEY = 'velcine_pref_quality';

const LANGUAGE_ALIASES: Record<string, { code: string; label: string; aliases: string[] }> = {
  original: { code: 'original', label: 'Original Audio', aliases: ['original', 'default', 'und'] },
  en: { code: 'en', label: 'English', aliases: ['en', 'eng', 'english'] },
  hi: { code: 'hi', label: 'Hindi', aliases: ['hi', 'hin', 'hindi'] },
  es: { code: 'es', label: 'Spanish', aliases: ['es', 'spa', 'spanish', 'espanol', 'español'] },
  ja: { code: 'ja', label: 'Japanese', aliases: ['ja', 'jp', 'jpn', 'japanese'] },
  ko: { code: 'ko', label: 'Korean', aliases: ['ko', 'kor', 'korean'] },
  zh: { code: 'zh', label: 'Mandarin', aliases: ['zh', 'chi', 'zho', 'chinese', 'mandarin'] },
  fr: { code: 'fr', label: 'French', aliases: ['fr', 'fra', 'fre', 'french'] },
  de: { code: 'de', label: 'German', aliases: ['de', 'deu', 'ger', 'german'] },
  ta: { code: 'ta', label: 'Tamil', aliases: ['ta', 'tam', 'tamil'] },
  te: { code: 'te', label: 'Telugu', aliases: ['te', 'tel', 'telugu'] },
};

export function normalizeLanguageCode(raw?: string | null): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return 'original';
  for (const entry of Object.values(LANGUAGE_ALIASES)) {
    if (entry.aliases.some((alias) => clean === alias || clean.includes(alias))) {
      return entry.code;
    }
  }
  return clean;
}

export function formatAudioLangLabel(raw?: string | null): string {
  const code = normalizeLanguageCode(raw);
  const found = LANGUAGE_ALIASES[code];
  if (found) return found.label;
  const trimmed = String(raw || '').trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : 'Original Audio';
}

export function normalizeQualityLabel(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return 'Auto';
  const lower = clean.toLowerCase();
  if (lower === 'auto') return 'Auto';
  if (lower === '4k' || lower === '4k uhd' || lower === '2160p') return '4K UHD';
  const matchP = lower.match(/^(\d{3,4})p$/);
  if (matchP) return `${matchP[1]}p`;
  return clean;
}

export function deduplicateSubtitles(tracks: NormalizedSubtitleTrack[]): NormalizedSubtitleTrack[] {
  const seenKeys = new Set<string>();
  const seenUrls = new Set<string>();
  const deduped: NormalizedSubtitleTrack[] = [];
  for (const sub of tracks || []) {
    if (!sub?.url) continue;
    const normLang = normalizeLanguageCode(sub.language || sub.label);
    const normLabel = String(sub.label || sub.language || 'English')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    const key = `${normLang}::${normLabel}`;
    if (seenKeys.has(key) || seenUrls.has(sub.url)) continue;
    seenKeys.add(key);
    seenUrls.add(sub.url);
    deduped.push({
      ...sub,
      label: String(sub.label || formatAudioLangLabel(sub.language)).trim(),
    });
  }
  return deduped;
}

export function deduplicateQualities<T extends { quality?: string; resolution?: string }>(
  qualities: T[]
): T[] {
  const seen = new Map<string, T>();
  for (const q of qualities || []) {
    const label = normalizeQualityLabel(q.quality || q.resolution);
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, {
        ...q,
        quality: label,
        resolution: q.resolution || label,
      });
    }
  }
  return Array.from(seen.values());
}

export function deduplicateQualityLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of labels) {
    const clean = normalizeQualityLabel(raw);
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function deduplicateAudioTracks(tracks: NormalizedAudioTrack[]): NormalizedAudioTrack[] {
  const seen = new Set<string>();
  const out: NormalizedAudioTrack[] = [];
  for (const tr of tracks || []) {
    const code = normalizeLanguageCode(tr.language || tr.label);
    const labelKey = String(tr.label || code).trim().toLowerCase();
    const key = `${code}::${labelKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tr);
  }
  return out;
}

export function resolveAudioTrackAvailability(
  tracks: NormalizedAudioTrack[],
  requestedAudio?: string | null
): {
  requestedCode: string;
  requestedLabel: string;
  matchedTrack: NormalizedAudioTrack | null;
  activeTrack: NormalizedAudioTrack | null;
  missingRequestedDub: boolean;
} {
  const cleanTracks = deduplicateAudioTracks(tracks);
  const requestedCode = normalizeLanguageCode(requestedAudio);
  const requestedLabel = formatAudioLangLabel(requestedAudio);

  if (!requestedAudio || requestedCode === 'original' || requestedCode === 'embed-menu') {
    return {
      requestedCode,
      requestedLabel,
      matchedTrack: cleanTracks[0] || null,
      activeTrack: cleanTracks[0] || null,
      missingRequestedDub: false,
    };
  }

  const matched =
    cleanTracks.find((tr) => {
      const trCode = normalizeLanguageCode(tr.language);
      const trLabelCode = normalizeLanguageCode(tr.label);
      return trCode === requestedCode || trLabelCode === requestedCode;
    }) || null;

  const fallbackTrack =
    cleanTracks.find((tr) => {
      const code = normalizeLanguageCode(tr.language);
      return code === 'en' || code === 'original';
    }) ||
    cleanTracks[0] ||
    null;

  // Treat a generic "Original Audio" single-track source as NOT natively offering a dubbed non-English track
  const onlyOriginalOrEnglish =
    !matched &&
    cleanTracks.length > 0 &&
    cleanTracks.every((tr) => {
      const c = normalizeLanguageCode(tr.language || tr.label);
      return c === 'original' || c === 'en' || c === 'embed-menu';
    });

  return {
    requestedCode,
    requestedLabel,
    matchedTrack: matched,
    activeTrack: matched || fallbackTrack,
    missingRequestedDub: Boolean(!matched && requestedCode !== 'en' && (onlyOriginalOrEnglish || cleanTracks.length > 0)),
  };
}

export function loadSavedPlaybackPrefs(): { audio: string; quality: string } {
  if (typeof window === 'undefined') return { audio: 'en', quality: 'Auto' };
  let audio = '';
  let quality = '';
  try {
    audio = localStorage.getItem(PLAYBACK_PREF_AUDIO_KEY) || '';
    quality = localStorage.getItem(PLAYBACK_PREF_QUALITY_KEY) || '';
    if (!audio || !quality) {
      const raw = localStorage.getItem('velcine_user_preferences');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!audio && typeof parsed?.preferredAudioLanguage === 'string') {
          audio = parsed.preferredAudioLanguage;
        }
        if (!quality && typeof parsed?.preferredQuality === 'string') {
          quality = parsed.preferredQuality;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    audio: audio || 'en',
    quality: normalizeQualityLabel(quality || 'Auto'),
  };
}

export function savePlaybackPrefs(prefs: { audio?: string; quality?: string }): void {
  if (typeof window === 'undefined') return;
  try {
    const prevPrefs = JSON.parse(localStorage.getItem('velcine_user_preferences') || '{}');
    const nextAudio = prefs.audio ?? prevPrefs.preferredAudioLanguage ?? localStorage.getItem(PLAYBACK_PREF_AUDIO_KEY) ?? 'en';
    const nextQuality = normalizeQualityLabel(
      prefs.quality ?? prevPrefs.preferredQuality ?? localStorage.getItem(PLAYBACK_PREF_QUALITY_KEY) ?? 'Auto'
    );
    localStorage.setItem(PLAYBACK_PREF_AUDIO_KEY, nextAudio);
    localStorage.setItem(PLAYBACK_PREF_QUALITY_KEY, nextQuality);
    localStorage.setItem(
      'velcine_user_preferences',
      JSON.stringify({
        ...prevPrefs,
        preferredAudioLanguage: nextAudio,
        preferredQuality: nextQuality,
      })
    );
  } catch {
    // Non-fatal
  }
}
