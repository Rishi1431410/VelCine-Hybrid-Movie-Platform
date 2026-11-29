// Offline Local Intent Router (Suggestion 3)
// 0ms client-side regex & keyword intent parser for hands-free voice commands
// Operates fully offline without network or LLM API calls in Airplane Mode.

import { SyncOfflineIntentResult } from './types';

export class OfflineIntentRouter {
  /**
   * Parse a natural language command into a structured local tool intent
   */
  public parse(transcript: string, context?: { currentCatalogItemId?: string }): SyncOfflineIntentResult {
    const raw = transcript.trim();
    const text = raw.toLowerCase();

    // 1. Play / Resume
    if (/\b(play|resume|unpause|start movie|start video|continue watching)\b/.test(text)) {
      return {
        isLocalIntent: true,
        tool: 'control_player',
        action: 'play',
        args: { action: 'play' },
        confidence: 0.98,
        spokenFeedback: 'Resuming playback.',
        matchedPattern: 'play/resume',
      };
    }

    // 2. Pause / Stop
    if (/\b(pause|freeze|stop playback|hold on|halt)\b/.test(text)) {
      return {
        isLocalIntent: true,
        tool: 'control_player',
        action: 'pause',
        args: { action: 'pause' },
        confidence: 0.98,
        spokenFeedback: 'Playback paused.',
        matchedPattern: 'pause',
      };
    }

    // 3. Seek Forward / Skip
    const forwardMatch = text.match(/(?:skip|seek|forward|jump)\s*(?:ahead|forward)?\s*(\d+)\s*(seconds?|secs?|minutes?|mins?)/i) ||
      text.match(/forward\s*(\d+)\s*(?:s|m)?/i);
    if (forwardMatch) {
      const num = parseInt(forwardMatch[1], 10);
      const isMinute = forwardMatch[2] ? /min/i.test(forwardMatch[2]) : false;
      const seconds = isMinute ? num * 60 : num;
      return {
        isLocalIntent: true,
        tool: 'control_player',
        action: 'seek',
        args: { action: 'seek', value: seconds, relative: true },
        confidence: 0.95,
        spokenFeedback: `Skipping forward ${seconds} seconds.`,
        matchedPattern: 'seek_forward',
      };
    }

    // 4. Seek Backward / Rewind
    const backwardMatch = text.match(/(?:rewind|go back|skip back|seek back)\s*(\d+)\s*(seconds?|secs?|minutes?|mins?)/i) ||
      text.match(/back\s*(\d+)\s*(?:s|m)?/i);
    if (backwardMatch) {
      const num = parseInt(backwardMatch[1], 10);
      const isMinute = backwardMatch[2] ? /min/i.test(backwardMatch[2]) : false;
      const seconds = -(isMinute ? num * 60 : num);
      return {
        isLocalIntent: true,
        tool: 'control_player',
        action: 'seek',
        args: { action: 'seek', value: seconds, relative: true },
        confidence: 0.95,
        spokenFeedback: `Rewinding ${Math.abs(seconds)} seconds.`,
        matchedPattern: 'seek_backward',
      };
    }

    // 5. Mute / Unmute
    if (/\b(mute|silence|quiet|unmute|sound off|sound on)\b/.test(text)) {
      const isUnmute = /\b(unmute|sound on)\b/.test(text);
      return {
        isLocalIntent: true,
        tool: 'control_player',
        action: 'toggle_mute',
        args: { action: 'toggle_mute', value: !isUnmute },
        confidence: 0.96,
        spokenFeedback: isUnmute ? 'Audio unmuted.' : 'Audio muted.',
        matchedPattern: 'mute/unmute',
      };
    }

    // 6. Volume Control
    const volumeMatch = text.match(/volume\s*(?:to|at)?\s*(\d+)(?:\s*%)?/i) ||
      text.match(/(?:turn up|raise|increase)\s*volume/i) ||
      text.match(/(?:turn down|lower|decrease)\s*volume/i);
    if (volumeMatch) {
      if (typeof volumeMatch[1] !== 'undefined') {
        const val = Math.max(0, Math.min(100, parseInt(volumeMatch[1], 10)));
        return {
          isLocalIntent: true,
          tool: 'control_player',
          action: 'set_volume',
          args: { action: 'set_volume', value: val / 100 },
          confidence: 0.95,
          spokenFeedback: `Volume set to ${val} percent.`,
          matchedPattern: 'set_volume',
        };
      }
      const isUp = /up|raise|increase/i.test(text);
      return {
        isLocalIntent: true,
        tool: 'control_player',
        action: 'set_volume',
        args: { action: 'set_volume', delta: isUp ? 0.1 : -0.1 },
        confidence: 0.92,
        spokenFeedback: isUp ? 'Increasing volume.' : 'Decreasing volume.',
        matchedPattern: 'volume_relative',
      };
    }

    // 7. Playback Speed
    const speedMatch = text.match(/(?:playback\s*)?speed\s*(?:to\s*)?(\d+(?:\.\d+)?)\s*x?/i) ||
      text.match(/(\d+(?:\.\d+)?)\s*x\s*speed/i) ||
      (/\b(normal speed|reset speed)\b/.test(text) ? ['1.0', '1.0'] : null);
    if (speedMatch) {
      const speed = parseFloat(speedMatch[1]);
      if (speed >= 0.25 && speed <= 3.0) {
        return {
          isLocalIntent: true,
          tool: 'control_player',
          action: 'set_speed',
          args: { action: 'set_speed', value: speed },
          confidence: 0.94,
          spokenFeedback: `Speed set to ${speed}x.`,
          matchedPattern: 'set_speed',
        };
      }
    }

    // 8. Subtitles / Captions
    if (/\b(subtitles?|captions?)\b/.test(text)) {
      if (/\b(turn off|disable|hide|no subtitles?)\b/.test(text)) {
        return {
          isLocalIntent: true,
          tool: 'control_player',
          action: 'select_subtitles',
          args: { action: 'select_subtitles', value: 'off' },
          confidence: 0.95,
          spokenFeedback: 'Subtitles turned off.',
          matchedPattern: 'subtitles_off',
        };
      }
      const langMatch = text.match(/(?:turn on|enable|show|set)?\s*(english|spanish|french|german|japanese|hindi|korean)\s*(?:subtitles?|captions?)/i);
      const lang = langMatch ? langMatch[1].toLowerCase() : 'english';
      return {
        isLocalIntent: true,
        tool: 'control_player',
        action: 'select_subtitles',
        args: { action: 'select_subtitles', value: lang },
        confidence: 0.93,
        spokenFeedback: `Switched subtitles to ${lang}.`,
        matchedPattern: 'subtitles_on',
      };
    }

    // 9. Search Catalog (preserve original casing from raw)
    const searchMatch = raw.match(/^(?:search(?:\s*for)?|find|look(?:\s*up|\s*for)?|show me)\s+(?:movies?\s+(?:like|about)?\s*|shows?\s+(?:like|about)?\s*)?["']?(.+?)["']?$/i);
    if (searchMatch && searchMatch[1].length > 1) {
      const query = searchMatch[1].replace(/[?.!]+$/, '').trim();
      return {
        isLocalIntent: true,
        tool: 'search_catalog',
        action: 'search',
        args: { query },
        confidence: 0.90,
        spokenFeedback: `Searching catalog for "${query}".`,
        matchedPattern: 'search_catalog',
      };
    }

    // 10. Watchlist & Library
    if (/\b(watchlist|library)\b/.test(text) || /\b(like|favorite|rate)\b/.test(text)) {
      if (/\b(add|save|put)\b/.test(text)) {
        return {
          isLocalIntent: true,
          tool: 'manage_library',
          action: 'add_watchlist',
          args: { action: 'add_watchlist', tmdb_id: context?.currentCatalogItemId || 'current' },
          confidence: 0.91,
          spokenFeedback: 'Added to your watchlist.',
          matchedPattern: 'add_watchlist',
        };
      }
      if (/\b(remove|delete)\b/.test(text)) {
        return {
          isLocalIntent: true,
          tool: 'manage_library',
          action: 'remove_watchlist',
          args: { action: 'remove_watchlist', tmdb_id: context?.currentCatalogItemId || 'current' },
          confidence: 0.91,
          spokenFeedback: 'Removed from your watchlist.',
          matchedPattern: 'remove_watchlist',
        };
      }
    }

    // 11. Mood Quick Router
    const moodKeywords = /\b(cyberpunk|scifi|sci-fi|romantic|cozy|thrilling|dark|action|nostalgic|spooky|funny|mind-bending|dystopian|horror|comedy|anime|noir)\b/i;
    const moodMatch = text.match(moodKeywords);
    if (moodMatch && /\b(recommend|vibe|mood|movie|movies|film|show|feeling|give me|want|suggest)\b/i.test(text)) {
      const mood = moodMatch[1].toLowerCase();
      return {
        isLocalIntent: true,
        tool: 'recommend_by_mood',
        action: 'mood',
        args: { mood_prompt: mood },
        confidence: 0.88,
        spokenFeedback: `Curating ${mood} recommendations for you.`,
        matchedPattern: 'mood_recommendation',
      };
    }

    // Fallthrough: requires LLM reasoning
    return {
      isLocalIntent: false,
      tool: 'unknown',
      args: { rawText: raw },
      confidence: 0.2,
      spokenFeedback: 'Asking Sync AI concierge...',
    };
  }
}
