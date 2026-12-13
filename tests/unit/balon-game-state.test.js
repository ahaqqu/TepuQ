import { describe, it, expect } from 'vitest';
import {
  buildPool, effectiveBalloonCount, effectiveCelebrateEvery, effectiveSpeed,
  riseDurationMs, createBalonState, spawnBalloon, removeBalloon, clearBalloons,
  popBalloon, endCelebration, balloonObject,
} from '@/balon-game/game-state.js';

// Deterministic rng: 0.01, 0.02, 0.03, ... (same style as cari-game-state.test.js)
const seqRng = (() => { let n = 0; return () => { n += 0.01; return n % 1; }; })();

const objects = [
  { id: 'a', name: 'Papa', active: true, imageUrl: 'assets/starter/papa.webp?v=11' },
  { id: 'b', name: 'Mama', active: true, imageBlob: new Blob(['x'], { type: 'image/jpeg' }) },
  { id: 'c', name: 'Kucing', active: false, imageUrl: 'assets/starter/kucing.webp?v=11' },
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

describe('effectiveBalloonCount', () => {
  it('uses the number of balloons the parent chose', () => {
    expect(effectiveBalloonCount({ balloons: 3 }, 17)).toBe(3);
    expect(effectiveBalloonCount({ balloons: 1 }, 17)).toBe(1);
  });

  it('falls back to 5 balloons when no setting is given', () => {
    expect(effectiveBalloonCount(undefined, 17)).toBe(5);
    expect(effectiveBalloonCount({}, 17)).toBe(5);
  });

  it('keeps the choice between 1 and 5', () => {
    expect(effectiveBalloonCount({ balloons: -1 }, 17)).toBe(1);
    expect(effectiveBalloonCount({ balloons: 9 }, 17)).toBe(5);
  });

  it('treats a zero as no choice and uses the default 5', () => {
    expect(effectiveBalloonCount({ balloons: 0 }, 17)).toBe(5);
  });

  it('never puts more balloons on screen than the pool has photos', () => {
    expect(effectiveBalloonCount({ balloons: 3 }, 2)).toBe(2);
    expect(effectiveBalloonCount({ balloons: 3 }, 0)).toBe(1);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('uses the number the parent chose', () => {
    expect(effectiveCelebrateEvery({ celebrateEvery: 7 })).toBe(7);
    expect(effectiveCelebrateEvery({ celebrateEvery: 25 })).toBe(25);
  });

  it('defaults to a celebration every 25 pops', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(25);
    expect(effectiveCelebrateEvery({})).toBe(25);
  });

  it('keeps the number between 2 and 25', () => {
    expect(effectiveCelebrateEvery({ celebrateEvery: 1 })).toBe(2);
    expect(effectiveCelebrateEvery({ celebrateEvery: 99 })).toBe(25);
  });
});

describe('effectiveSpeed', () => {
  it('uses the speed the parent chose', () => {
    expect(effectiveSpeed({ speed: 'slow' })).toBe('slow');
    expect(effectiveSpeed({ speed: 'normal' })).toBe('normal');
  });

  it('falls back to normal when no setting is given', () => {
    expect(effectiveSpeed(undefined)).toBe('normal');
    expect(effectiveSpeed({})).toBe('normal');
    expect(effectiveSpeed({ speed: 'warp' })).toBe('normal');
  });
});

describe('riseDurationMs', () => {
  it('gives a normal balloon 12 seconds to rise', () => {
    expect(riseDurationMs('normal')).toBe(12000);
    expect(riseDurationMs(undefined)).toBe(12000);
  });

  it('gives a slow balloon 20 seconds to rise', () => {
    expect(riseDurationMs('slow')).toBe(20000);
  });
});

describe('spawnBalloon', () => {
  const pool = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  it('spawns balloons with rising ids', () => {
    const state = createBalonState(pool, { balloons: 2 });
    const first = spawnBalloon(state, seqRng);
    const second = spawnBalloon(state, seqRng);
    expect(second.id).toBe(first.id + 1);
    expect(state.balloons.map((b) => b.id)).toEqual([first.id, second.id]);
  });

  it('never shows the same photo twice on screen at once', () => {
    const state = createBalonState(pool, { balloons: 3 });
    const photos = () => state.balloons.map((b) => b.objectId);
    // Cycle spawns and pops long enough to cross several rotation refills.
    for (let i = 0; i < 24; i++) {
      spawnBalloon(state, seqRng);
      while (state.balloons.length >= 3) removeBalloon(state, state.balloons[0].id);
      const onScreen = photos();
      expect(new Set(onScreen).size).toBe(onScreen.length);
    }
  });

  it('shows every photo before repeating one (putar semua)', () => {
    const state = createBalonState(pool, { balloons: 1 });
    const seen = [];
    for (let i = 0; i < 4; i++) seen.push(spawnBalloon(state, seqRng).objectId);
    expect(seen.sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('spawns nothing from an empty pool', () => {
    const state = createBalonState([], { balloons: 2 });
    expect(spawnBalloon(state, seqRng)).toBeNull();
  });
});

describe('popBalloon', () => {
  const pool = ['a', 'b', 'c'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  function playing() {
    const state = createBalonState(pool, { balloons: 2, celebrateEvery: 5 });
    spawnBalloon(state, seqRng);
    return state;
  }

  it('counts a pop and takes the balloon down without pausing play', () => {
    const state = playing();
    const id = state.balloons[0].id;
    expect(popBalloon(state, id)).toBe('popped');
    expect(state.pops).toBe(1);
    expect(state.balloons).toEqual([]);
    expect(state.phase).toBe('playing');
  });

  it('ignores a tap on a balloon that is not on screen', () => {
    const state = playing();
    expect(popBalloon(state, 999)).toBe('ignored');
    expect(state.pops).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('pops the next balloon straight away, so one drag pops several', () => {
    const state = playing();
    popBalloon(state, state.balloons[0].id);
    spawnBalloon(state, seqRng);
    expect(popBalloon(state, state.balloons[0].id)).toBe('popped');
    expect(state.pops).toBe(2);
    expect(state.phase).toBe('playing');
  });

  it('ignores touches while the milestone celebration plays', () => {
    // celebrateEvery is clamped to at least 2, so two pops reach the milestone.
    const state = createBalonState(pool, { balloons: 2, celebrateEvery: 2 });
    spawnBalloon(state, seqRng);
    spawnBalloon(state, seqRng);
    expect(popBalloon(state, state.balloons[0].id)).toBe('popped');
    expect(popBalloon(state, state.balloons[0].id)).toBe('popped');
    expect(state.phase).toBe('milestone');
    spawnBalloon(state, seqRng);
    expect(popBalloon(state, state.balloons[0].id)).toBe('ignored');
    expect(state.pops).toBe(2);
  });
});

describe('removeBalloon and clearBalloons', () => {
  const pool = ['a', 'b', 'c'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  it('takes an escaped balloon back quietly, without a pop or a penalty', () => {
    const state = createBalonState(pool, { balloons: 2, celebrateEvery: 5 });
    spawnBalloon(state, seqRng);
    spawnBalloon(state, seqRng);
    const id = state.balloons[0].id;
    removeBalloon(state, id);
    expect(state.balloons.map((b) => b.id)).not.toContain(id);
    expect(state.pops).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('clears the whole sky (the milestone takes it over)', () => {
    const state = createBalonState(pool, { balloons: 3, celebrateEvery: 5 });
    spawnBalloon(state, seqRng);
    spawnBalloon(state, seqRng);
    clearBalloons(state);
    expect(state.balloons).toEqual([]);
    expect(state.pops).toBe(0);
  });
});

describe('milestone celebration', () => {
  const pool = ['a', 'b', 'c'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

  // Play is never paused by a normal pop, so one balloon after another can be popped.
  function pop(state) {
    spawnBalloon(state, seqRng);
    return popBalloon(state, state.balloons[0].id);
  }

  it('plays the big celebration on every X-th pop', () => {
    const state = createBalonState(pool, { balloons: 2, celebrateEvery: 2 });
    expect(pop(state)).toBe('popped');
    expect(state.phase).toBe('playing');
    expect(pop(state)).toBe('popped');
    expect(state.phase).toBe('milestone');
  });

  it('starts counting again from zero after the big celebration', () => {
    const state = createBalonState(pool, { balloons: 2, celebrateEvery: 2 });
    pop(state);
    pop(state);
    endCelebration(state);
    expect(state.pops).toBe(0);
    // The game loop's startPlaying marks play resumed once the milestone ends;
    // endCelebration alone only resets the count.
    state.phase = 'playing';
    pop(state);
    expect(state.pops).toBe(1);
    expect(state.phase).toBe('playing');
    pop(state);
    expect(state.phase).toBe('milestone');
  });

  it('keeps the count while play continues', () => {
    const state = createBalonState(pool, { balloons: 2, celebrateEvery: 5 });
    pop(state);
    endCelebration(state);
    expect(state.pops).toBe(1);
  });
});

describe('balloonObject', () => {
  it('finds the photo a balloon carries', () => {
    const pool = ['a', 'b'].map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));
    const state = createBalonState(pool, { balloons: 1 });
    const balloon = spawnBalloon(state, seqRng);
    expect(balloonObject(state, balloon).id).toBe(balloon.objectId);
  });

  it('treats a missing balloon as no photo', () => {
    const state = createBalonState([], {});
    expect(balloonObject(state, null)).toBeNull();
  });
});
