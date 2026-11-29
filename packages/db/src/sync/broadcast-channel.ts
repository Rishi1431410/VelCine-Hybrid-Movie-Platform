/**
 * VelCine Cross-Tab Synchronization Bus
 * Uses the Web BroadcastChannel API to synchronize playback state,
 * watchlist mutations, and authentication sessions across multiple browser tabs
 * with zero polling and sub-5ms local IPC latency.
 */

export type BroadcastSyncEventType =
  | 'AUTH_STATE_CHANGED'
  | 'PLAYBACK_SEEK'
  | 'WATCHLIST_UPDATED'
  | 'OUTBOX_MUTATION';

export interface BroadcastSyncEvent<T = unknown> {
  type: BroadcastSyncEventType;
  payload: T;
  sourceTabId: string;
  timestamp: number;
}

export interface ITabBroadcastChannel {
  postMessage(message: unknown): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addEventListener(type: 'message', listener: (event: any) => void): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  removeEventListener(type: 'message', listener: (event: any) => void): void;
  close(): void;
}

export class InMemoryBroadcastChannel implements ITabBroadcastChannel {
  private static hubs = new Map<string, Set<InMemoryBroadcastChannel>>();
  private listeners = new Set<(event: { data: unknown }) => void>();

  constructor(private name: string) {
    if (!InMemoryBroadcastChannel.hubs.has(name)) {
      InMemoryBroadcastChannel.hubs.set(name, new Set());
    }
    InMemoryBroadcastChannel.hubs.get(name)!.add(this);
  }

  postMessage(message: unknown): void {
    const peers = InMemoryBroadcastChannel.hubs.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      if (peer !== this) {
        for (const listener of peer.listeners) {
          listener({ data: message });
        }
      }
    }
  }

  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void {
    if (type === 'message') {
      this.listeners.add(listener);
    }
  }

  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void {
    if (type === 'message') {
      this.listeners.delete(listener);
    }
  }

  close(): void {
    this.listeners.clear();
    const peers = InMemoryBroadcastChannel.hubs.get(this.name);
    if (peers) {
      peers.delete(this);
    }
  }

  static resetAll(): void {
    this.hubs.clear();
  }
}

export class VelCineBroadcastSync {
  private channel: ITabBroadcastChannel;
  private tabId: string;
  private listeners = new Map<BroadcastSyncEventType, Set<(payload: unknown) => void>>();

  constructor(channelName = 'velcine_multitab_sync', customChannel?: ITabBroadcastChannel) {
    this.tabId = `tab_${Math.random().toString(36).substring(2, 9)}`;

    if (customChannel) {
      this.channel = customChannel;
    } else if (typeof window !== 'undefined' && typeof (window as unknown as { BroadcastChannel?: unknown }).BroadcastChannel !== 'undefined') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.channel = new (window as any).BroadcastChannel(channelName);
    } else {
      this.channel = new InMemoryBroadcastChannel(channelName);
    }

    this.channel.addEventListener('message', (event: { data: BroadcastSyncEvent }) => {
      this.handleIncomingMessage(event.data);
    });
  }

  getTabId(): string {
    return this.tabId;
  }

  broadcast<T>(type: BroadcastSyncEventType, payload: T): void {
    const event: BroadcastSyncEvent<T> = {
      type,
      payload,
      sourceTabId: this.tabId,
      timestamp: Date.now()
    };
    this.channel.postMessage(event);
  }

  subscribe<T>(type: BroadcastSyncEventType, callback: (payload: T) => void): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    const set = this.listeners.get(type)!;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    set.add(callback as any);

    return () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      set.delete(callback as any);
    };
  }

  private handleIncomingMessage(event: BroadcastSyncEvent): void {
    if (!event || event.sourceTabId === this.tabId) return;

    const set = this.listeners.get(event.type);
    if (set) {
      for (const listener of set) {
        try {
          listener(event.payload);
        } catch {
          // Prevent listener error from breaking IPC loop
        }
      }
    }
  }

  close(): void {
    this.listeners.clear();
    this.channel.close();
  }
}
