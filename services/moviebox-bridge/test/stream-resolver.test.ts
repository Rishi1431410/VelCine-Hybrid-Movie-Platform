import { describe, it, expect } from 'vitest';
import { evaluateCandidateMatch } from '../src/catalog/stream-resolver';

describe('StreamResolver Strict Matching & Parity', () => {
  it('rejects a TV series candidate when searching for a movie of the same title', () => {
    const tvCand = {
      id: '999',
      provider: 'moviebox',
      title: 'Fargo',
      year: 2014,
      media_type: 'tv',
    };
    const res = evaluateCandidateMatch(tvCand, 'Fargo', 2014, 'movie');
    expect(res.accepted).toBe(false);
    expect(res.score).toBe(0);
  });

  it('rejects a movie candidate when searching for a TV series of the same title', () => {
    const movieCand = {
      id: '888',
      provider: 'moviebox',
      title: 'Westworld',
      year: 2016,
      media_type: 'movie',
    };
    const res = evaluateCandidateMatch(movieCand, 'Westworld', 2016, 'tv');
    expect(res.accepted).toBe(false);
    expect(res.score).toBe(0);
  });

  it('accepts matching year and mediaType cleanly', () => {
    const valid = {
      id: '777',
      provider: 'moviebox',
      title: 'Our Fault',
      year: 2025,
      media_type: 'movie',
    };
    const res = evaluateCandidateMatch(valid, 'Our Fault', 2025, 'movie');
    expect(res.accepted).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(0.95);
  });
});
