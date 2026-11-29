import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryBroadcastChannel, VelCineBroadcastSync } from '../src/sync/broadcast-channel';

describe('VelCineBroadcastSync (Suggestion 1 - Multi-Tab Sync)', () => {
  beforeEach(() => {
    InMemoryBroadcastChannel.resetAll();
  });

  it('generates distinct tab ids for different instances', () => {
    const tab1 = new VelCineBroadcastSync('test_bus');
    const tab2 = new VelCineBroadcastSync('test_bus');

    expect(tab1.getTabId()).not.toBe(tab2.getTabId());
    expect(tab1.getTabId()).toMatch(/^tab_/);

    tab1.close();
    tab2.close();
  });

  it('broadcasts AUTH_STATE_CHANGED event from tab A to tab B without echoing to tab A', () => {
    const tabA = new VelCineBroadcastSync('auth_bus');
    const tabB = new VelCineBroadcastSync('auth_bus');

    const receivedA: unknown[] = [];
    const receivedB: unknown[] = [];

    tabA.subscribe('AUTH_STATE_CHANGED', payload => receivedA.push(payload));
    tabB.subscribe('AUTH_STATE_CHANGED', payload => receivedB.push(payload));

    const sampleAuthPayload = {
      action: 'LOGIN',
      userId: 'user_456',
      role: 'admin'
    };

    tabA.broadcast('AUTH_STATE_CHANGED', sampleAuthPayload);

    expect(receivedA.length).toBe(0); // Self-echo suppressed
    expect(receivedB.length).toBe(1);
    expect(receivedB[0]).toEqual(sampleAuthPayload);

    tabA.close();
    tabB.close();
  });

  it('broadcasts PLAYBACK_SEEK and WATCHLIST_UPDATED across multiple tabs', () => {
    const tabA = new VelCineBroadcastSync('player_bus');
    const tabB = new VelCineBroadcastSync('player_bus');
    const tabC = new VelCineBroadcastSync('player_bus');

    const seeksB: unknown[] = [];
    const seeksC: unknown[] = [];
    const watchlistC: unknown[] = [];

    tabB.subscribe('PLAYBACK_SEEK', p => seeksB.push(p));
    tabC.subscribe('PLAYBACK_SEEK', p => seeksC.push(p));
    tabC.subscribe('WATCHLIST_UPDATED', p => watchlistC.push(p));

    tabA.broadcast('PLAYBACK_SEEK', { itemId: 'item_1', position_seconds: 420.5 });
    tabB.broadcast('WATCHLIST_UPDATED', { itemId: 'item_2', added: true });

    expect(seeksB.length).toBe(1);
    expect(seeksB[0]).toEqual({ itemId: 'item_1', position_seconds: 420.5 });
    expect(seeksC.length).toBe(1);
    expect(seeksC[0]).toEqual({ itemId: 'item_1', position_seconds: 420.5 });

    expect(watchlistC.length).toBe(1);
    expect(watchlistC[0]).toEqual({ itemId: 'item_2', added: true });

    tabA.close();
    tabB.close();
    tabC.close();
  });

  it('unsubscribes cleanly when teardown function is called', () => {
    const tabA = new VelCineBroadcastSync('sub_bus');
    const tabB = new VelCineBroadcastSync('sub_bus');

    let count = 0;
    const unsubscribe = tabB.subscribe('OUTBOX_MUTATION', () => {
      count++;
    });

    tabA.broadcast('OUTBOX_MUTATION', { mutationId: 'mut_1' });
    expect(count).toBe(1);

    unsubscribe();
    tabA.broadcast('OUTBOX_MUTATION', { mutationId: 'mut_2' });
    expect(count).toBe(1); // No further increments

    tabA.close();
    tabB.close();
  });
});
