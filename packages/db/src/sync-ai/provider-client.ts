// VelCine "Sync" BYOK AI Provider Client
// Unified client-side adapter for Gemini, OpenAI, Groq, and OpenRouter.
// Enforces client-vault key injection without sending API credentials to server.

import { AIProvider } from '../types';
import { ISecureKeyVault } from '../vault/secure-vault';
import { SyncChatResponse, SyncDryRunTrace, SyncMessage, SyncProviderOptions, SyncToolCall } from './types';
import { SyncToolRegistry } from './tool-registry';

export interface ISyncProviderClient {
  chat(messages: SyncMessage[], options: SyncProviderOptions): Promise<SyncChatResponse>;
  createDryRunTrace(prompt: string, toolName: string, toolArgs: Record<string, unknown>, toolResult: unknown, response: SyncChatResponse): SyncDryRunTrace;
}

export class SyncBYOKClient implements ISyncProviderClient {
  private vault?: ISecureKeyVault;
  private toolRegistry: SyncToolRegistry;

  constructor(vault?: ISecureKeyVault, toolRegistry?: SyncToolRegistry) {
    this.vault = vault;
    this.toolRegistry = toolRegistry || new SyncToolRegistry();
  }

  /**
   * Resolve API Key from explicit options or client SecureKeyVault
   */
  public async resolveApiKey(provider: AIProvider, explicitKey?: string): Promise<string> {
    if (explicitKey && explicitKey.trim() !== '') {
      return explicitKey.trim();
    }
    if (this.vault) {
      const stored = await this.vault.getKey(provider);
      if (stored && stored.trim() !== '') {
        return stored.trim();
      }
    }
    throw new Error(`Missing API Key for provider "${provider}". Please configure your BYOK key in the Key Vault.`);
  }

  /**
   * Dispatch chat completion request to the chosen provider
   */
  public async chat(messages: SyncMessage[], options: SyncProviderOptions): Promise<SyncChatResponse> {
    const apiKey = await this.resolveApiKey(options.provider, options.apiKey);
    const start = performance.now();

    switch (options.provider) {
      case 'gemini':
        return this.chatGemini(messages, apiKey, options, start);
      case 'openai':
      case 'groq':
      case 'openrouter':
        return this.chatOpenAICompatible(messages, apiKey, options, start);
      default:
        throw new Error(`Unsupported AI provider: ${String(options.provider)}`);
    }
  }

  /**
   * Gemini v1beta REST integration
   */
  private async chatGemini(
    messages: SyncMessage[],
    apiKey: string,
    options: SyncProviderOptions,
    start: number
  ): Promise<SyncChatResponse> {
    const model = options.model || 'gemini-1.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    // Transform chat messages to Gemini contents format
    const contents = messages
      .filter(m => m.role !== 'system')
      .map(m => {
        const parts: Record<string, unknown>[] = [{ text: m.content || '' }];
        if (m.toolCalls && m.toolCalls.length > 0) {
          for (const tc of m.toolCalls) {
            parts.push({
              functionCall: {
                name: tc.name,
                args: tc.arguments,
              },
            });
          }
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts,
        };
      });

    const systemMessage = messages.find(m => m.role === 'system');

    const body: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: options.temperature ?? 0.7,
        maxOutputTokens: options.maxTokens ?? 1024,
      },
      tools: [
        {
          functionDeclarations: this.toolRegistry.getGeminiFunctionDeclarations(),
        },
      ],
    };

    if (systemMessage) {
      body.systemInstruction = {
        parts: [{ text: systemMessage.content }],
      };
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const latencyMs = Math.round(performance.now() - start);

    const candidate = data.candidates?.[0];
    const candidateParts = candidate?.content?.parts || [];

    let textContent = '';
    const toolCalls: SyncToolCall[] = [];

    for (const part of candidateParts) {
      if (part.text) {
        textContent += part.text;
      }
      if (part.functionCall) {
        toolCalls.push({
          id: `gemini_call_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          name: part.functionCall.name,
          arguments: part.functionCall.args || {},
        });
      }
    }

    return {
      content: textContent,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      rawResponse: data,
      model,
      provider: 'gemini',
      latencyMs,
      usage: data.usageMetadata
        ? {
            promptTokens: data.usageMetadata.promptTokenCount || 0,
            completionTokens: data.usageMetadata.candidatesTokenCount || 0,
            totalTokens: data.usageMetadata.totalTokenCount || 0,
          }
        : undefined,
    };
  }

  /**
   * OpenAI / Groq / OpenRouter OpenAI-compatible completions
   */
  private async chatOpenAICompatible(
    messages: SyncMessage[],
    apiKey: string,
    options: SyncProviderOptions,
    start: number
  ): Promise<SyncChatResponse> {
    let endpoint = 'https://api.openai.com/v1/chat/completions';
    let defaultModel = 'gpt-4o-mini';

    if (options.provider === 'groq') {
      endpoint = 'https://api.groq.com/openai/v1/chat/completions';
      defaultModel = 'llama-3.3-70b-versatile';
    } else if (options.provider === 'openrouter') {
      endpoint = 'https://openrouter.ai/api/v1/chat/completions';
      defaultModel = 'meta-llama/llama-3.3-70b-instruct';
    }

    const model = options.model || defaultModel;

    const formattedMessages = messages.map(m => {
      if (m.toolCalls && m.toolCalls.length > 0) {
        return {
          role: m.role,
          content: m.content || null,
          tool_calls: m.toolCalls.map(tc => ({
            id: tc.id,
            type: 'function',
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.arguments),
            },
          })),
        };
      }
      if (m.role === 'tool') {
        return {
          role: 'tool',
          tool_call_id: m.toolCallId || 'mock_tool_id',
          content: m.content,
        };
      }
      return {
        role: m.role,
        content: m.content,
      };
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };

    if (options.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://velcine.app';
      headers['X-Title'] = 'VelCine Cinema Platform';
    }

    const body = {
      model,
      messages: formattedMessages,
      tools: this.toolRegistry.getOpenAITools(),
      tool_choice: 'auto',
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 1024,
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`${options.provider.toUpperCase()} API error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const latencyMs = Math.round(performance.now() - start);

    const choice = data.choices?.[0];
    const message = choice?.message;
    const textContent = message?.content || '';

    const toolCalls: SyncToolCall[] = [];
    if (message?.tool_calls && Array.isArray(message.tool_calls)) {
      for (const rawTc of message.tool_calls) {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(rawTc.function?.arguments || '{}');
        } catch {
          parsedArgs = { raw: rawTc.function?.arguments };
        }
        toolCalls.push({
          id: rawTc.id,
          name: rawTc.function?.name || 'unknown',
          arguments: parsedArgs,
        });
      }
    }

    return {
      content: textContent,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      rawResponse: data,
      model,
      provider: options.provider,
      latencyMs,
      usage: data.usage
        ? {
            promptTokens: data.usage.prompt_tokens || 0,
            completionTokens: data.usage.completion_tokens || 0,
            totalTokens: data.usage.total_tokens || 0,
          }
        : undefined,
    };
  }

  /**
   * Build structured Dry-Run inspector trace (Suggestion 2)
   */
  public createDryRunTrace(
    prompt: string,
    toolName: string,
    toolArgs: Record<string, unknown>,
    toolResult: unknown,
    response: SyncChatResponse
  ): SyncDryRunTrace {
    return {
      id: `trace_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      provider: response.provider,
      model: response.model,
      latencyMs: response.latencyMs,
      inputPrompt: prompt,
      toolName,
      toolArguments: toolArgs,
      toolResult,
      rawResponse: response.rawResponse,
    };
  }
}
