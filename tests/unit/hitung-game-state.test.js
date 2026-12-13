import { describe, it, expect } from 'vitest';
import {
  buildPool, effectiveCountUpTo, effectiveCelebrateEvery,
  createHitungState, nextRound, beginRound, roundObject, countItem, endCelebration,
  NUMBER_WORDS, COUNT_NOTE_FREQS,
} from '@/hitung-game/game-state.js';

// Deterministic rng: 0.01, 0.02, 0.03, ... (same style as balon-game-state.test.js)
const seqRng = (() => { let n = 0; return () => { n += 0.01; return n % 1; }; })();

// A rng that always answers high, so "pick a random count" lands on the top value.
const highRng = () => 0.9;

const objects = [
  { id: 'a', name: 'Papa', active: true, imageUrl: 'assets/starter/papa.webp?v=11' },
  { id: 'b', name: 'Mama', active: true, imageBlob: new Blob(['x'], { type: 'image/jpeg' }) },
  { id: 'c', name: 'Kucing', active: false, imageUrl: 'assets/starter/kucing.webp?v=11' },
  { id: 'd', name: 'Mobil', active: true },
  null,
];

const pool = ['a', 'b', 'c'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

// Draws whole rounds without tapping them; returns what each round shows.
function drawRounds(state, rounds) {
  const drawn = [];
  for (let i = 0; i < rounds; i++) drawn.push(nextRound(state));
  return drawn;
}

// Plays one whole round tap by tap; returns every tap result in tap order.
function playRound(state) {
  nextRound(state);
  beginRound(state);
  const taps = [];
  for (let i = 0; i < state.count; i++) taps.push(countItem(state, i));
  return taps;
}

describe('buildPool', () => {
  it('keeps the switched-on objects that have a photo', () => {
    expect(buildPool(objects).map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('drops switched-off objects, objects without a photo and null entries', () => {
    expect(buildPool([...objects, { id: 'e', active: true }]).map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('treats a missing list as an empty pool', () => {
    expect(buildPool(undefined)).toEqual([]);
    expect(buildPool(null)).toEqual([]);
  });
});

describe('effectiveCountUpTo', () => {
  it('uses the biggest number the parent chose', () => {
    expect(effectiveCountUpTo(1)).toBe(1);
    expect(effectiveCountUpTo(3)).toBe(3);
    expect(effectiveCountUpTo(5)).toBe(5);
    expect(effectiveCountUpTo(10)).toBe(10);
  });

  it('keeps the choice a whole number between 1 and 10', () => {
    expect(effectiveCountUpTo(0.4)).toBe(1);
    expect(effectiveCountUpTo(4.6)).toBe(5);
    expect(effectiveCountUpTo(99)).toBe(10);
  });

  it('accepts the choice as a string from the form', () => {
    expect(effectiveCountUpTo('5')).toBe(5);
    expect(effectiveCountUpTo('7')).toBe(7);
  });

  it('falls back to the default 3 when there is no valid choice', () => {
    expect(effectiveCountUpTo(undefined)).toBe(3);
    expect(effectiveCountUpTo({})).toBe(3);
    expect(effectiveCountUpTo('abc')).toBe(3);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('uses the number the parent chose', () => {
    expect(effectiveCelebrateEvery(7)).toBe(7);
  });

  it('defaults to a celebration every 5 counted rounds', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(5);
    expect(effectiveCelebrateEvery({})).toBe(5);
  });

  it('keeps the number between 2 and 10', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
  });
});

describe('createHitungState', () => {
  it('starts empty when the pool has no photo to count', () => {
    expect(createHitungState({ pool: [] }).phase).toBe('empty');
    expect(createHitungState().phase).toBe('empty');
  });

  it('starts loading with the parent\'s settings clamped to safe values', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 99, celebrateEvery: 1 } });
    expect(state.phase).toBe('loading');
    expect(state.settings.countUpTo).toBe(10);
    expect(state.settings.celebrateEvery).toBe(2);
  });

  it('falls back to the default settings when none are given', () => {
    const state = createHitungState({ pool });
    expect(state.settings.countUpTo).toBe(3);
    expect(state.settings.celebrateEvery).toBe(5);
  });
});

describe('nextRound counts', () => {
  it('climbs 1, 2 and stays at 3 when the limit is 3', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3 }, rng: highRng });
    expect(drawRounds(state, 4).map((r) => r.count)).toEqual([1, 2, 3, 3]);
  });

  it('climbs 1, 2, 3, 4, 5 when the limit is 5', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 5 }, rng: seqRng });
    expect(drawRounds(state, 5).map((r) => r.count)).toEqual([1, 2, 3, 4, 5]);
  });

  it('climbs all the way to 10 when the limit is 10', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 10 }, rng: seqRng });
    expect(drawRounds(state, 10).map((r) => r.count)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('counts a single photo when the limit is 1', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 1 }, rng: seqRng });
    expect(drawRounds(state, 3).map((r) => r.count)).toEqual([1, 1, 1]);
  });

  it('keeps every later count between 1 and the limit of 5', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 5 } });
    const counts = drawRounds(state, 50).map((r) => r.count);
    expect(counts.slice(0, 5)).toEqual([1, 2, 3, 4, 5]);
    for (const count of counts) {
      expect(count).toBeGreaterThanOrEqual(1);
      expect(count).toBeLessThanOrEqual(5);
    }
  });
});

describe('counting words and notes', () => {
  it('has one Indonesian word and one note for each number up to Sepuluh', () => {
    expect(NUMBER_WORDS).toEqual([
      'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh',
    ]);
    expect(COUNT_NOTE_FREQS).toHaveLength(NUMBER_WORDS.length);
    // The notes rise, so every number also sounds "one more".
    for (let i = 1; i < COUNT_NOTE_FREQS.length; i += 1) {
      expect(COUNT_NOTE_FREQS[i]).toBeGreaterThan(COUNT_NOTE_FREQS[i - 1]);
    }
  });
});

describe('nextRound photos', () => {
  it('never counts the same photo twice in a row', () => {
    for (const size of [3, 4]) {
      const photos = Array.from({ length: size }, (_, i) => (
        { id: `p${i}`, name: `p${i}`, active: true, imageUrl: `x/p${i}.webp` }
      ));
      const state = createHitungState({ pool: photos, settings: { countUpTo: 3 }, rng: seqRng });
      let previous = null;
      for (let i = 0; i < 60; i++) {
        const round = nextRound(state);
        expect(round.objectId).not.toBe(previous);
        previous = round.objectId;
      }
    }
  });

  it('uses every photo before repeating one (putar semua)', () => {
    const photos = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));
    const state = createHitungState({ pool: photos, settings: { countUpTo: 3 }, rng: seqRng });
    const ids = drawRounds(state, 4).map((r) => r.objectId);
    expect([...ids].sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('nextRound and roundObject with an empty pool', () => {
  it('draws nothing from an empty pool and the game stays empty', () => {
    const state = createHitungState({ pool: [] });
    expect(nextRound(state)).toBeNull();
    expect(state.phase).toBe('empty');
    expect(state.objectId).toBeNull();
  });

  it('finds the pool object the current round counts', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3 }, rng: seqRng });
    const round = nextRound(state);
    expect(roundObject(state).id).toBe(round.objectId);
    expect(state.pool).toContain(roundObject(state));
  });

  it('treats an empty pool as no photo', () => {
    const state = createHitungState({ pool: [] });
    expect(roundObject(state)).toBeNull();
  });
});

describe('beginRound', () => {
  it('lets taps count once the photos are on screen', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3 }, rng: seqRng });
    nextRound(state);
    expect(state.phase).toBe('loading');
    expect(beginRound(state)).toBe(true);
    expect(state.phase).toBe('playing');
  });

  it('does nothing while taps already count', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3 }, rng: seqRng });
    nextRound(state);
    beginRound(state);
    expect(beginRound(state)).toBe(false);
    expect(state.phase).toBe('playing');
  });

  it('does nothing during the small celebration or the milestone', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3, celebrateEvery: 2 }, rng: seqRng });
    playRound(state);
    expect(state.phase).toBe('celebrating');
    expect(beginRound(state)).toBe(false);
    playRound(state);
    expect(state.phase).toBe('milestone');
    expect(beginRound(state)).toBe(false);
  });

  it('does nothing when the pool is empty', () => {
    const state = createHitungState({ pool: [] });
    expect(beginRound(state)).toBe(false);
    expect(state.phase).toBe('empty');
  });
});

describe('countItem', () => {
  // Three draws: the rounds count 1, then 2, then 3 — so this round counts 3.
  function roundOf3() {
    const state = createHitungState({ pool, settings: { countUpTo: 3 }, rng: seqRng });
    nextRound(state);
    nextRound(state);
    nextRound(state);
    return state;
  }

  it('ignores taps before the photos are on screen', () => {
    const state = roundOf3();
    expect(state.phase).toBe('loading');
    expect(countItem(state, 0)).toEqual({ number: 0, complete: false, milestone: false, ignored: true });
    expect(state.countedCount).toBe(0);
  });

  it('counts each copy once, in tap order whatever place is tapped', () => {
    const state = roundOf3();
    beginRound(state);
    const first = countItem(state, 2); // the toddler pokes the last copy first
    expect(first).toEqual({ number: 1, complete: false, milestone: false, ignored: false });
    expect(state.phase).toBe('playing');
    const second = countItem(state, 0);
    expect(second.number).toBe(2);
    expect(second.complete).toBe(false);
    expect(second.ignored).toBe(false);
    expect(state.phase).toBe('playing');
    const third = countItem(state, 1);
    expect(third.number).toBe(3);
    expect(third.complete).toBe(true);
    expect(third.milestone).toBe(false);
    expect(state.phase).toBe('celebrating');
  });

  it('never counts the same copy twice', () => {
    const state = roundOf3();
    beginRound(state);
    expect(countItem(state, 1).number).toBe(1);
    expect(countItem(state, 1).ignored).toBe(true);
    expect(state.countedCount).toBe(1);
  });

  it('ignores a place that is not on screen or not a whole number', () => {
    const state = roundOf3();
    beginRound(state);
    expect(countItem(state, 3).ignored).toBe(true);
    expect(countItem(state, -1).ignored).toBe(true);
    expect(countItem(state, 1.5).ignored).toBe(true);
    expect(state.countedCount).toBe(0);
  });

  it('ignores taps while a celebration is playing', () => {
    const state = roundOf3();
    beginRound(state);
    countItem(state, 0);
    countItem(state, 1);
    countItem(state, 2); // the last copy finishes the round
    expect(state.phase).toBe('celebrating');
    expect(countItem(state, 0).ignored).toBe(true);
    expect(state.countedCount).toBe(3);
  });
});

describe('milestone celebration', () => {
  it('plays the big celebration on every X-th counted round', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3, celebrateEvery: 2 }, rng: seqRng });
    const first = playRound(state);
    expect(first[first.length - 1].milestone).toBe(false);
    expect(state.phase).toBe('celebrating');
    expect(state.roundsDone).toBe(1);
    expect(state.successes).toBe(1);
    const second = playRound(state);
    expect(second[second.length - 1].milestone).toBe(true);
    expect(state.phase).toBe('milestone');
    expect(state.roundsDone).toBe(2);
    expect(state.successes).toBe(2);
  });

  it('starts counting again from zero after the big celebration', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3, celebrateEvery: 2 }, rng: seqRng });
    playRound(state);
    playRound(state);
    endCelebration(state);
    expect(state.successes).toBe(0);
    expect(state.roundsDone).toBe(2); // finished rounds are never forgotten
    const third = playRound(state);
    expect(third[third.length - 1].milestone).toBe(false);
    expect(state.successes).toBe(1);
  });

  it('keeps the count through a small celebration', () => {
    const state = createHitungState({ pool, settings: { countUpTo: 3, celebrateEvery: 2 }, rng: seqRng });
    playRound(state); // one finished round is only a small celebration
    endCelebration(state);
    expect(state.successes).toBe(1);
    expect(state.roundsDone).toBe(1);
  });
});
