import { describe, it, expect } from 'vitest';
import {
  buildPool, effectiveChoices, effectiveCelebrateEvery, gridFor, fitTileSize,
  createCariState, nextRound, resolveTap, endCelebration,
} from '@/cari-game/game-state.js';

// Deterministic rng: 0.01, 0.02, 0.03, ... (same style as kata-game-state.test.js)
const seqRng = (() => { let n = 0; return () => { n += 0.01; return n % 1; }; })();

const objects = [
  { id: 'a', name: 'Papa', active: true, imageUrl: 'assets/starter/papa.webp?v=9' },
  { id: 'b', name: 'Mama', active: true, imageBlob: new Blob(['x'], { type: 'image/jpeg' }) },
  { id: 'c', name: 'Kucing', active: false, imageUrl: 'assets/starter/kucing.webp?v=9' },
  { id: 'd', name: 'Mobil', active: true },
  null,
];

describe('buildPool', () => {
  it('keeps the photos the parent switched on for TepuQ Gambar', () => {
    expect(buildPool(objects).map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('drops objects without a photo, switched-off objects and blank entries', () => {
    expect(buildPool([...objects, { id: 'e', active: true }]).map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('treats a missing list as an empty pool', () => {
    expect(buildPool(undefined)).toEqual([]);
    expect(buildPool(null)).toEqual([]);
  });
});

describe('effectiveChoices', () => {
  it('uses the number of photos the parent chose', () => {
    expect(effectiveChoices({ choices: 4 }, 17)).toBe(4);
    expect(effectiveChoices({ choices: 2 }, 17)).toBe(2);
  });

  it('falls back to 3 photos when no setting is given', () => {
    expect(effectiveChoices(undefined, 17)).toBe(3);
    expect(effectiveChoices({}, 17)).toBe(3);
  });

  it('keeps the choice between 2 and 4', () => {
    expect(effectiveChoices({ choices: 1 }, 17)).toBe(2);
    expect(effectiveChoices({ choices: 9 }, 17)).toBe(4);
  });

  it('never asks for more photos than the pool has', () => {
    expect(effectiveChoices({ choices: 4 }, 2)).toBe(2);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('uses the number the parent chose', () => {
    expect(effectiveCelebrateEvery({ celebrateEvery: 7 })).toBe(7);
  });

  it('defaults to a celebration every 5 correct taps', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(5);
    expect(effectiveCelebrateEvery({})).toBe(5);
  });

  it('keeps the number between 2 and 10', () => {
    expect(effectiveCelebrateEvery({ celebrateEvery: 1 })).toBe(2);
    expect(effectiveCelebrateEvery({ celebrateEvery: 99 })).toBe(10);
  });
});

describe('gridFor', () => {
  it('lays the photos out in one row in landscape', () => {
    expect(gridFor(2, false)).toEqual({ cols: 2, rows: 1 });
    expect(gridFor(4, false)).toEqual({ cols: 4, rows: 1 });
  });

  it('stacks 2 or 3 photos in a column in portrait', () => {
    expect(gridFor(2, true)).toEqual({ cols: 1, rows: 2 });
    expect(gridFor(3, true)).toEqual({ cols: 1, rows: 3 });
  });

  it('uses a 2x2 grid for 4 photos in portrait', () => {
    expect(gridFor(4, true)).toEqual({ cols: 2, rows: 2 });
  });
});

describe('fitTileSize', () => {
  it('is limited by the width', () => {
    expect(fitTileSize({ width: 360, height: 700 }, 3, 1)).toBe(120);
  });

  it('is limited by the height', () => {
    expect(fitTileSize({ width: 360, height: 300 }, 1, 3)).toBe(100);
  });

  it('subtracts the gaps', () => {
    expect(fitTileSize({ width: 360, height: 300 }, 1, 2, 20)).toBe(140);
  });

  it('fills the height when there is width to spare', () => {
    expect(fitTileSize({ width: 1000, height: 1000 }, 1, 1)).toBe(1000);
  });

  it('is never smaller than 1px', () => {
    expect(fitTileSize({ width: 0, height: 0 }, 1, 1)).toBe(1);
  });
});

describe('nextRound', () => {
  const pool = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  it('shows the chosen number of photos', () => {
    const state = createCariState(pool, { choices: 4 });
    nextRound(state, seqRng);
    expect(state.cardIds).toHaveLength(4);
  });

  it('always includes the photo that was asked for, exactly once', () => {
    const state = createCariState(pool, { choices: 3 });
    nextRound(state, seqRng);
    expect(state.cardIds.filter((id) => id === state.target.id)).toHaveLength(1);
  });

  it('fills the rest of the board with other photos from the pool', () => {
    const state = createCariState(pool, { choices: 3 });
    nextRound(state, seqRng);
    const others = state.cardIds.filter((id) => id !== state.target.id);
    expect(new Set(others).size).toBe(2);
    others.forEach((id) => expect(pool.some((o) => o.id === id)).toBe(true));
  });

  it('starts the round and forgets the wrong taps of the previous one', () => {
    const state = createCariState(pool, { choices: 3 });
    nextRound(state, seqRng);
    resolveTap(state, state.cardIds.find((id) => id !== state.target.id));
    nextRound(state, seqRng);
    expect(state.round).toBe(2);
    expect(state.phase).toBe('playing');
    expect(state.wrongIds).toEqual([]);
  });
});

describe('target rotation (putar semua)', () => {
  const pool = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  const targets = (n) => {
    const state = createCariState(pool, { choices: 2 });
    const out = [];
    for (let i = 0; i < n; i++) out.push(nextRound(state, seqRng).id);
    return out;
  };

  it('asks for every photo once before any photo is asked for again', () => {
    expect(targets(4).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(targets(8).slice(4).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('never asks for the same photo twice in a row, even across rotations', () => {
    const list = targets(24);
    for (let i = 1; i < list.length; i++) expect(list[i]).not.toBe(list[i - 1]);
  });
});

describe('resolveTap', () => {
  const pool = ['a', 'b', 'c'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  function playingRound() {
    const state = createCariState(pool, { choices: 3, celebrateEvery: 5 });
    nextRound(state, seqRng);
    return { state, target: state.target.id, other: state.cardIds.find((id) => id !== state.target.id) };
  }

  it('counts a tap on the photo that was asked for and starts the small celebration', () => {
    const { state, target } = playingRound();
    expect(resolveTap(state, target)).toBe('correct');
    expect(state.successes).toBe(1);
    expect(state.phase).toBe('celebrating');
  });

  it('remembers a wrong tap and keeps the round going', () => {
    const { state, other } = playingRound();
    expect(resolveTap(state, other)).toBe('wrong');
    expect(state.phase).toBe('playing');
    expect(state.wrongIds).toEqual([other]);
  });

  it('ignores a photo that was already tapped wrongly', () => {
    const { state, other } = playingRound();
    resolveTap(state, other);
    expect(resolveTap(state, other)).toBe('ignored');
    expect(state.wrongIds).toEqual([other]);
  });

  it('ignores taps while a celebration is playing', () => {
    const { state, target } = playingRound();
    resolveTap(state, target);
    expect(resolveTap(state, target)).toBe('ignored');
    expect(state.successes).toBe(1);
  });

  it('still accepts the right photo after a wrong tap', () => {
    const { state, target, other } = playingRound();
    resolveTap(state, other);
    expect(resolveTap(state, target)).toBe('correct');
  });
});

describe('milestone celebration', () => {
  const pool = ['a', 'b', 'c'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  function playRound(state) {
    endCelebration(state);
    nextRound(state, seqRng);
    return resolveTap(state, state.target.id);
  }

  it('plays the big celebration on every X-th correct tap', () => {
    const state = createCariState(pool, { choices: 3, celebrateEvery: 2 });
    expect(playRound(state)).toBe('correct');
    expect(state.phase).toBe('celebrating');
    expect(playRound(state)).toBe('correct');
    expect(state.phase).toBe('milestone');
  });

  it('starts counting again from zero after the big celebration', () => {
    const state = createCariState(pool, { choices: 3, celebrateEvery: 2 });
    playRound(state);
    playRound(state);
    endCelebration(state);
    expect(state.successes).toBe(0);
    playRound(state);
    expect(state.successes).toBe(1);
    expect(state.phase).toBe('celebrating');
    expect(playRound(state)).toBe('correct');
    expect(state.phase).toBe('milestone');
  });

  it('keeps the count through a small celebration', () => {
    const state = createCariState(pool, { choices: 3, celebrateEvery: 5 });
    playRound(state);
    endCelebration(state);
    expect(state.successes).toBe(1);
  });
});
