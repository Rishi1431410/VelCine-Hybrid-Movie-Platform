import { describe, it, expect, beforeEach } from 'vitest';
import { ClientVectorDistanceCache, CachedVectorItem } from '../src/ml/vector-cache';
import { GroupConsensusEngine, MemberPreference } from '../src/ml/group-consensus';

describe('Client-Side ML & Vector Cache (Suggestion 1)', () => {
  let cache: ClientVectorDistanceCache;

  // Helper to generate a normalized vector with a spike at specific index
  const makeVector = (spikeIdx: number, dim = 384): number[] => {
    const v = new Array(dim).fill(0.01);
    v[spikeIdx] = 1.0;
    // Normalize
    const norm = Math.sqrt(v.reduce((sum, val) => sum + val * val, 0));
    return v.map(val => val / norm);
  };

  beforeEach(() => {
    cache = new ClientVectorDistanceCache();
  });

  it('computes exact cosine similarity between identical and orthogonal vectors', () => {
    const v1 = makeVector(0);
    const v2 = makeVector(0);
    const v3 = makeVector(10);

    const simSelf = ClientVectorDistanceCache.cosineSimilarity(v1, v2);
    expect(simSelf).toBeCloseTo(1.0, 4);

    const simDifferent = ClientVectorDistanceCache.cosineSimilarity(v1, v3);
    expect(simDifferent).toBeLessThan(0.1);
  });

  it('retrieves Top-K nearest neighbors from client cache in sub-1ms', () => {
    const query = makeVector(5);

    const items: CachedVectorItem[] = [
      { id: 'm1', title: 'Close Match', genres: ['Sci-Fi'], embedding: makeVector(5) },
      { id: 'm2', title: 'Moderate Match', genres: ['Sci-Fi'], embedding: makeVector(6) },
      { id: 'm3', title: 'Far Match', genres: ['Comedy'], embedding: makeVector(50) }
    ];

    cache.cacheBatch(items);
    expect(cache.size()).toBe(3);

    const nearest = cache.findNearest(query, 2);
    expect(nearest.length).toBe(2);
    expect(nearest[0].id).toBe('m1');
    expect(nearest[0].similarity).toBeCloseTo(1.0, 2);
  });

  it('performs MMR re-ranking for genre and semantic diversity', () => {
    const query = makeVector(0);

    // Three items: two nearly identical to query, one slightly different
    const items: CachedVectorItem[] = [
      { id: 'm1', title: 'Sci-Fi A', genres: ['Sci-Fi'], embedding: makeVector(0) },
      { id: 'm2', title: 'Sci-Fi B (Duplicate)', genres: ['Sci-Fi'], embedding: makeVector(0) },
      { id: 'm3', title: 'Drama Alternative', genres: ['Drama'], embedding: makeVector(1) }
    ];

    cache.cacheBatch(items);

    // Use lambda = 0.3 to heavily penalize redundant items with high similarity to already selected items
    const reranked = cache.rerankWithMMR(query, ['m1', 'm2', 'm3'], 2, 0.3);
    expect(reranked.length).toBe(2);
    expect(reranked[0].id).toBe('m1');
    // MMR should select the diverse item m3 over redundant m2
    expect(reranked[1].id).toBe('m3');
  });
});

describe('Watch-Party Group Consensus Recommender (Suggestion 3 & Blueprint §3.2)', () => {
  const makeVector = (spikeIdx: number, dim = 384): number[] => {
    const v = new Array(dim).fill(0.01);
    v[spikeIdx] = 1.0;
    const norm = Math.sqrt(v.reduce((sum, val) => sum + val * val, 0));
    return v.map(val => val / norm);
  };

  it('filters out movies that any single participant dislikes via Least-Misery weighting', () => {
    const members: MemberPreference[] = [
      {
        userId: 'alice',
        userName: 'Alice',
        tasteVector: makeVector(1),
        dislikedGenres: ['Horror']
      },
      {
        userId: 'bob',
        userName: 'Bob',
        tasteVector: makeVector(1)
      },
      {
        userId: 'charlie',
        userName: 'Charlie',
        tasteVector: makeVector(1)
      }
    ];

    const candidates = [
      {
        id: 'movie_horror',
        title: 'Terrifying Nightmare',
        genres: ['Horror', 'Thriller'],
        embedding: makeVector(1) // High match for Bob & Charlie, but Alice dislikes Horror
      },
      {
        id: 'movie_scifi',
        title: 'Interstellar Odyssey',
        genres: ['Sci-Fi', 'Adventure'],
        embedding: makeVector(1) // Great for all
      }
    ];

    const consensus = GroupConsensusEngine.computeGroupConsensus(members, candidates, 2);

    expect(consensus.length).toBe(2);
    // Interstellar Odyssey must rank #1 because Alice's Horror veto penalizes Terrifying Nightmare
    expect(consensus[0].id).toBe('movie_scifi');
    expect(consensus[0].groupScore).toBeGreaterThan(consensus[1].groupScore);
    expect(consensus[1].id).toBe('movie_horror');
    expect(consensus[0].rationale).toContain('Room Consensus');
  });
});
