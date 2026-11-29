import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { SyncVoiceOrb } from '../src/components/sync/SyncVoiceOrb';
import { SyncToolDryRunInspector } from '../src/components/sync/SyncToolDryRunInspector';
import { SyncChatDrawer } from '../src/components/sync/SyncChatDrawer';
import { SyncDryRunTrace } from '@velcine/db';

describe('Sync AI — Voice Orb Component (Suggestion 1)', () => {
  it('renders idle state with ambient amber glow and icon', () => {
    const html = renderToString(
      React.createElement(SyncVoiceOrb, {
        state: 'idle',
        size: 'md',
        showLabel: true,
      })
    );

    expect(html).toContain('Sync AI Voice Orb (idle)');
    expect(html).toContain('Sync Idle (Tap to Speak)');
  });

  it('renders listening state with pulsing waves and frequency wave elements', () => {
    const html = renderToString(
      React.createElement(SyncVoiceOrb, {
        state: 'listening',
        size: 'lg',
        showLabel: true,
      })
    );

    expect(html).toContain('Sync AI Voice Orb (listening)');
    expect(html).toContain('Listening...');
    expect(html).toContain('animate-ping');
  });

  it('renders thinking state with animated spinner', () => {
    const html = renderToString(
      React.createElement(SyncVoiceOrb, {
        state: 'thinking',
        size: 'md',
        showLabel: true,
      })
    );

    expect(html).toContain('Sync AI Voice Orb (thinking)');
    expect(html).toContain('Sync Thinking...');
    expect(html).toContain('animate-spin');
  });

  it('renders speaking state with amber highlight and speaking label', () => {
    const html = renderToString(
      React.createElement(SyncVoiceOrb, {
        state: 'speaking',
        size: 'sm',
        showLabel: true,
      })
    );

    expect(html).toContain('Sync AI Voice Orb (speaking)');
    expect(html).toContain('Speaking...');
  });
});

describe('Sync AI — Tool Dry-Run Inspector (Suggestion 2)', () => {
  const sampleTrace: SyncDryRunTrace = {
    id: 'trace_test_123',
    timestamp: 1700000000000,
    provider: 'groq',
    model: 'llama-3.3-70b-versatile',
    latencyMs: 42,
    inputPrompt: 'Recommend a rainy noir movie',
    toolName: 'recommend_by_mood',
    toolArguments: { mood_prompt: 'rainy noir' },
    toolResult: [{ title: 'Blade Runner', matchScore: 99 }],
    rawResponse: { id: 'chatcmpl_mock_123', model: 'llama-3.3-70b-versatile' },
  };

  it('returns null when isOpen is false', () => {
    const html = renderToString(
      React.createElement(SyncToolDryRunInspector, {
        isOpen: false,
        onClose: () => {},
        traces: [],
      })
    );
    expect(html).toBe('');
  });

  it('renders inspector drawer with developer badge and execution traces', () => {
    const html = renderToString(
      React.createElement(SyncToolDryRunInspector, {
        isOpen: true,
        onClose: () => {},
        traces: [sampleTrace],
        onSimulateTool: () => {},
      })
    );

    expect(html).toContain('Sync Tool Dry-Run Inspector');
    expect(html).toContain('DEVELOPER / POWER USER');
    expect(html).toContain('recommend_by_mood');
    expect(html).toContain('42');
    expect(html).toContain('ms');
    expect(html).toContain('rainy noir');
    expect(html).toContain('Blade Runner');
    expect(html).toContain('Re-Run Tool With Arguments');
  });
});

describe('Sync AI — Chat Drawer & Offline Local Intent Router (Suggestion 3)', () => {
  it('returns null when closed', () => {
    const html = renderToString(
      React.createElement(SyncChatDrawer, {
        isOpen: false,
        onClose: () => {},
      })
    );
    expect(html).toBe('');
  });

  it('renders flagship conversational UI with single-line header, suggestion cards, and sticky composer', () => {
    const html = renderToString(
      React.createElement(SyncChatDrawer, {
        isOpen: true,
        onClose: () => {},
      })
    );

    expect(html).toContain('Sync AI');
    expect(html).toContain('New Chat');
    expect(html).toContain('Key Needed');
    expect(html).toContain('Rainy Neo-Noir');
    expect(html).toContain('Mind-Bending Sci-Fi');
    expect(html).toContain('Voice input');
    expect(html).toContain('Send message');
  });
});
