// VelCine "Sync" BYOK AI Concierge & Hands-Free Voice Types

import { AIProvider } from '../types';

export interface SyncMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  toolCalls?: SyncToolCall[];
  toolCallId?: string;
  timestamp: number;
}

export interface SyncToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface SyncToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, {
      type: string;
      description: string;
      enum?: string[];
      items?: { type: string };
    }>;
    required: string[];
  };
}

export interface SyncToolExecutionResult {
  toolCallId: string;
  toolName: string;
  success: boolean;
  result: unknown;
  error?: string;
  executionMs: number;
}

export interface SyncDryRunTrace {
  id: string;
  timestamp: number;
  provider: AIProvider;
  model: string;
  latencyMs: number;
  inputPrompt: string;
  toolName: string;
  toolArguments: Record<string, unknown>;
  toolResult: unknown;
  rawResponse: Record<string, unknown>;
}

export interface SyncProviderOptions {
  provider: AIProvider;
  apiKey: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface SyncChatResponse {
  content: string;
  toolCalls?: SyncToolCall[];
  rawResponse: Record<string, unknown>;
  model: string;
  provider: AIProvider;
  latencyMs: number;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface SyncOfflineIntentResult {
  isLocalIntent: boolean;
  tool: 'control_player' | 'search_catalog' | 'manage_library' | 'recommend_by_mood' | 'unknown';
  action?: string;
  args: Record<string, unknown>;
  confidence: number;
  spokenFeedback: string;
  matchedPattern?: string;
}
