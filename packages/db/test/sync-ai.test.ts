// VelCine "Sync" BYOK AI Concierge & Offline Intent Router Tests

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  OfflineIntentRouter,
  SyncToolRegistry,
  SyncBYOKClient,
  SecureKeyVault,
  InMemoryVaultDriver,
  SyncMessage,
} from '../src';

describe('Sync AI — Offline Intent Router (Suggestion 3)', () => {
  const router = new OfflineIntentRouter();

  it('parses play and resume commands locally', () => {
    const res1 = router.parse('play movie');
    expect(res1.isLocalIntent).toBe(true);
    expect(res1.tool).toBe('control_player');
    expect(res1.args.action).toBe('play');

    const res2 = router.parse('resume playback');
    expect(res2.isLocalIntent).toBe(true);
    expect(res2.tool).toBe('control_player');
    expect(res2.args.action).toBe('play');
  });

  it('parses pause commands locally', () => {
    const res = router.parse('pause');
    expect(res.isLocalIntent).toBe(true);
    expect(res.tool).toBe('control_player');
    expect(res.args.action).toBe('pause');
  });

  it('parses seek forward and rewind commands with seconds and minutes', () => {
    const fwdSec = router.parse('skip ahead 30 seconds');
    expect(fwdSec.isLocalIntent).toBe(true);
    expect(fwdSec.tool).toBe('control_player');
    expect(fwdSec.args.action).toBe('seek');
    expect(fwdSec.args.value).toBe(30);

    const fwdMin = router.parse('forward 2 minutes');
    expect(fwdMin.isLocalIntent).toBe(true);
    expect(fwdMin.args.value).toBe(120);

    const rewSec = router.parse('rewind 15 seconds');
    expect(rewSec.isLocalIntent).toBe(true);
    expect(rewSec.args.value).toBe(-15);
  });

  it('parses audio mute and unmute commands', () => {
    const mute = router.parse('mute audio');
    expect(mute.isLocalIntent).toBe(true);
    expect(mute.tool).toBe('control_player');
    expect(mute.args.value).toBe(true);

    const unmute = router.parse('unmute sound');
    expect(unmute.isLocalIntent).toBe(true);
    expect(unmute.args.value).toBe(false);
  });

  it('parses volume changes (percentage and relative)', () => {
    const volPercent = router.parse('volume at 75%');
    expect(volPercent.isLocalIntent).toBe(true);
    expect(volPercent.args.value).toBe(0.75);

    const volUp = router.parse('turn up volume');
    expect(volUp.isLocalIntent).toBe(true);
    expect(volUp.args.delta).toBe(0.1);
  });

  it('parses playback speed settings', () => {
    const speed = router.parse('speed 1.5x');
    expect(speed.isLocalIntent).toBe(true);
    expect(speed.tool).toBe('control_player');
    expect(speed.args.value).toBe(1.5);
  });

  it('parses subtitle language activation and disablement', () => {
    const subEn = router.parse('turn on english subtitles');
    expect(subEn.isLocalIntent).toBe(true);
    expect(subEn.args.value).toBe('english');

    const subOff = router.parse('turn off subtitles');
    expect(subOff.isLocalIntent).toBe(true);
    expect(subOff.args.value).toBe('off');
  });

  it('parses search catalog queries locally', () => {
    const search = router.parse('search for Inception');
    expect(search.isLocalIntent).toBe(true);
    expect(search.tool).toBe('search_catalog');
    expect(search.args.query).toBe('Inception');
  });

  it('parses watchlist operations', () => {
    const add = router.parse('add to my watchlist', { currentCatalogItemId: 'movie_42' });
    expect(add.isLocalIntent).toBe(true);
    expect(add.tool).toBe('manage_library');
    expect(add.args.action).toBe('add_watchlist');
    expect(add.args.tmdb_id).toBe('movie_42');
  });

  it('parses quick mood recommendation inquiries', () => {
    const mood = router.parse('give me a cyberpunk movie');
    expect(mood.isLocalIntent).toBe(true);
    expect(mood.tool).toBe('recommend_by_mood');
    expect(mood.args.mood_prompt).toBe('cyberpunk');
  });

  it('delegates complex inquiries to LLM concierge (non-local)', () => {
    const complex = router.parse('why did the spinning top keep spinning at the end of the movie?');
    expect(complex.isLocalIntent).toBe(false);
    expect(complex.tool).toBe('unknown');
  });
});

describe('Sync AI — Tool Registry & Scoping Security', () => {
  const registry = new SyncToolRegistry();

  it('returns valid OpenAI and Gemini tool schemas', () => {
    const openAiTools = registry.getOpenAITools();
    expect(openAiTools.length).toBe(6);
    expect(openAiTools[0].type).toBe('function');
    expect(openAiTools.map(t => t.function.name)).toContain('search_catalog');
    expect(openAiTools.map(t => t.function.name)).toContain('recommend_by_mood');
    expect(openAiTools.map(t => t.function.name)).toContain('control_player');

    const geminiTools = registry.getGeminiFunctionDeclarations();
    expect(geminiTools.length).toBe(6);
    expect(geminiTools.map(t => t.name)).toContain('create_watch_party');
  });

  it('blocks tool execution without authenticated userId', async () => {
    const res = await registry.executeTool(
      'call_1',
      'control_player',
      { action: 'pause' },
      { userId: '' } // Missing user ID
    );
    expect(res.success).toBe(false);
    expect(res.error).toContain('Unauthorized');
  });

  it('executes search_catalog with authenticated user context', async () => {
    const res = await registry.executeTool(
      'call_2',
      'search_catalog',
      { query: 'Interstellar' },
      { userId: 'usr_authenticated_1' }
    );
    expect(res.success).toBe(true);
    expect(Array.isArray(res.result)).toBe(true);
    expect(res.executionMs).toBeGreaterThanOrEqual(0);
  });

  it('executes recommend_by_mood with custom provider injection', async () => {
    const mockProvider = vi.fn().mockResolvedValue([
      { title: 'Blade Runner 2049', matchScore: 99 },
    ]);
    const res = await registry.executeTool(
      'call_3',
      'recommend_by_mood',
      { mood_prompt: 'neon rainy noir' },
      { userId: 'usr_authenticated_1', moodRecommendationProvider: mockProvider }
    );
    expect(res.success).toBe(true);
    expect(mockProvider).toHaveBeenCalledWith('neon rainy noir', false, undefined);
    expect((res.result as any[])[0].title).toBe('Blade Runner 2049');
  });

  it('executes create_watch_party and generates roomCode', async () => {
    const res = await registry.executeTool(
      'call_4',
      'create_watch_party',
      { tmdb_id: 'tmdb_789', room_name: 'Dune Night', privacy: 'private' },
      { userId: 'usr_authenticated_1' }
    );
    expect(res.success).toBe(true);
    expect((res.result as any).roomName).toBe('Dune Night');
    expect((res.result as any).roomCode).toBeDefined();
  });

  it('executes control_player via onPlayerAction callback', async () => {
    const playerCb = vi.fn().mockResolvedValue(true);
    const res = await registry.executeTool(
      'call_5',
      'control_player',
      { action: 'set_speed', value: '1.25' },
      { userId: 'usr_authenticated_1', onPlayerAction: playerCb }
    );
    expect(res.success).toBe(true);
    expect(playerCb).toHaveBeenCalledWith('set_speed', '1.25');
  });

  it('executes manage_library ensuring user isolation', async () => {
    const libCb = vi.fn().mockResolvedValue(true);
    const res = await registry.executeTool(
      'call_6',
      'manage_library',
      { action: 'rate', tmdb_id: 'tmdb_550', rating: 5 },
      { userId: 'usr_alice_123', onLibraryAction: libCb }
    );
    expect(res.success).toBe(true);
    expect(libCb).toHaveBeenCalledWith('rate', 'tmdb_550', 5);
    expect((res.result as any).userId).toBe('usr_alice_123');
  });
});

describe('Sync AI — Unified BYOK Client & Dry-Run Inspector', () => {
  let vault: SecureKeyVault;
  let client: SyncBYOKClient;

  beforeEach(() => {
    vault = new SecureKeyVault(new InMemoryVaultDriver());
    client = new SyncBYOKClient(vault);
    vi.restoreAllMocks();
  });

  it('throws error when requested provider key is not in vault', async () => {
    const messages: SyncMessage[] = [
      { id: '1', role: 'user', content: 'Recommend a sci-fi movie', timestamp: Date.now() },
    ];
    await expect(
      client.chat(messages, { provider: 'groq', apiKey: '' })
    ).rejects.toThrow('Missing API Key for provider "groq"');
  });

  it('executes Gemini API call with tool declarations and formats response', async () => {
    await vault.setKey('gemini', 'gemini_test_api_key_123');

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { text: 'I found these great movies for you!' },
                {
                  functionCall: {
                    name: 'search_catalog',
                    args: { query: 'Cyberpunk' },
                  },
                },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 120,
          candidatesTokenCount: 45,
          totalTokenCount: 165,
        },
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const messages: SyncMessage[] = [
      { id: '1', role: 'user', content: 'Find cyberpunk movies', timestamp: Date.now() },
    ];

    const response = await client.chat(messages, { provider: 'gemini', apiKey: '' });

    expect(response.provider).toBe('gemini');
    expect(response.content).toContain('I found these great movies');
    expect(response.toolCalls).toHaveLength(1);
    expect(response.toolCalls![0].name).toBe('search_catalog');
    expect(response.toolCalls![0].arguments).toEqual({ query: 'Cyberpunk' });
    expect(response.usage?.totalTokens).toBe(165);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('generativelanguage.googleapis.com'),
      expect.anything()
    );
  });

  it('executes OpenAI-compatible call (Groq/OpenAI/OpenRouter) with tools', async () => {
    await vault.setKey('groq', 'gsk_test_mock_groq_key_abc');

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'Curating movies right now...',
              tool_calls: [
                {
                  id: 'call_groq_999',
                  type: 'function',
                  function: {
                    name: 'recommend_by_mood',
                    arguments: JSON.stringify({ mood_prompt: 'dystopian neon' }),
                  },
                },
              ],
            },
          },
        ],
        usage: { prompt_tokens: 50, completion_tokens: 25, total_tokens: 75 },
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const messages: SyncMessage[] = [
      { id: '1', role: 'user', content: 'Give me dystopian neon', timestamp: Date.now() },
    ];

    const response = await client.chat(messages, { provider: 'groq', apiKey: '' });

    expect(response.provider).toBe('groq');
    expect(response.toolCalls).toBeDefined();
    expect(response.toolCalls![0].name).toBe('recommend_by_mood');
    expect(response.toolCalls![0].arguments).toEqual({ mood_prompt: 'dystopian neon' });
    expect(response.usage?.totalTokens).toBe(75);
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.groq.com/openai/v1/chat/completions',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer gsk_test_mock_groq_key_abc',
        }),
      })
    );
  });

  it('generates structured Dry-Run inspector trace (Suggestion 2)', () => {
    const trace = client.createDryRunTrace(
      'Find Dune',
      'search_catalog',
      { query: 'Dune' },
      [{ id: 'item_1', title: 'Dune' }],
      {
        content: 'Searching...',
        model: 'gemini-1.5-flash',
        provider: 'gemini',
        latencyMs: 124,
        rawResponse: { ok: true },
      }
    );

    expect(trace.id).toBeDefined();
    expect(trace.provider).toBe('gemini');
    expect(trace.toolName).toBe('search_catalog');
    expect(trace.toolArguments).toEqual({ query: 'Dune' });
    expect(trace.latencyMs).toBe(124);
    expect(trace.rawResponse).toEqual({ ok: true });
  });
});
