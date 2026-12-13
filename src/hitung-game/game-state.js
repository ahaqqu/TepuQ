// Pure game state for TepuQ Hitung (count by touching): which objects can play,
// how many photos a round shows, how a touch resolves, and when the milestone
// celebration fires. Kept side-effect-free (no DOM, no timers) so it can be
// unit tested directly; the game loop in index.js owns timers, speech, tones
// and rendering.

import { HITUNG_DEFAULT_SETTINGS } from '../config.js';

export const NUMBER_WORDS = [
  'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh',
];
// One rising pentatonic note per count (two octaves), so each number also
// sounds "one more".
export const COUNT_NOTE_FREQS = [
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
];
export const COUNT_UP_TO_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const MIN_ROUND = 1; // the first round counts one photo

const DEFAULT_COUNT_UP_TO = HITUNG_DEFAULT_SETTINGS.countUpTo;
const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = HITUNG_DEFAULT_SETTINGS.celebrateEvery;

// TepuQ Hitung has no content of its own: it counts the photos the parent
// switched on for TepuQ Gambar (`active`) that actually have a photo — the
// same pool as TepuQ Cari and TepuQ Balon.
export function buildPool(objects) {
  return (objects || []).filter((o) => o && o.active && (o.imageUrl || o.imageBlob));
}

// The biggest number a round counts to: 1-10. The parent's choice snaps to the
// nearest whole number in that range; anything invalid falls back to the
// default.
export function effectiveCountUpTo(value) {
  const wanted = Number(value);
  if (!Number.isFinite(wanted) || wanted <= 0) return DEFAULT_COUNT_UP_TO;
  return COUNT_UP_TO_OPTIONS.reduce((best, option) => (
    Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best
  ));
}

// Counted rounds between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.floor(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// All mutable game state in one place. The rng is kept on the state because
// nextRound() draws without taking one.
export function createHitungState({ pool, settings, rng = Math.random } = {}) {
  const usablePool = pool || [];
  return {
    phase: usablePool.length === 0 ? 'empty' : 'loading', // 'loading' | 'playing' | 'celebrating' | 'milestone' | 'empty'
    settings: {
      countUpTo: effectiveCountUpTo(settings?.countUpTo),
      celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery),
    },
    pool: usablePool,
    bag: [],           // object ids still to be drawn in this rotation
    rng,
    round: 0,          // 1-based round number
    roundsDone: 0,     // rounds counted in total
    successes: 0,      // rounds counted since the last milestone celebration
    objectId: null,    // the photo this round counts
    count: 0,          // how many copies of it are on screen
    counted: [],       // per copy (by its place on screen): already counted?
    countedCount: 0,   // how many copies were counted so far
  };
}

// Draw the next round. The count starts at one and climbs by one up to the
// parent's limit; after that it varies between one and the limit. The photo
// rotates through the whole pool before any repeat ("putar semua"), and the
// same photo is never counted twice in a row, even across rotations.
// Returns { objectId, count }, or null (with phase 'empty') when the pool has
// no usable photo.
export function nextRound(state) {
  if (!state.pool || state.pool.length === 0) {
    state.phase = 'empty';
    state.objectId = null;
    return null;
  }
  if (state.bag.length === 0) {
    state.bag = shuffle(state.pool.map((o) => o.id), state.rng);
    if (state.bag.length > 1 && state.bag[0] === state.objectId) {
      [state.bag[0], state.bag[1]] = [state.bag[1], state.bag[0]];
    }
  }
  const max = state.settings.countUpTo;
  const count = state.round === 0 ? MIN_ROUND
    : state.count < max ? state.count + 1
      : MIN_ROUND + Math.floor(state.rng() * (max - MIN_ROUND + 1));
  state.objectId = state.bag.shift();
  state.count = count;
  state.counted = new Array(count).fill(false);
  state.countedCount = 0;
  state.round += 1;
  state.phase = 'loading';
  return { objectId: state.objectId, count };
}

// The photos are on screen: taps may count. Returns true if the phase
// changed, false otherwise (no-op outside 'loading').
export function beginRound(state) {
  if (state.phase !== 'loading') return false;
  state.phase = 'playing';
  return true;
}

// The pool object this round counts.
export function roundObject(state) {
  return state.pool.find((o) => o.id === state.objectId) || null;
}

// The copy at `index` (its place on screen) was tapped. Returns
// { number, complete, milestone, ignored }: `number` is the count the copy was
// given (1-based), or 0 when the tap is ignored. Every copy is counted once.
// The last copy finishes the round: counters go up and the phase becomes
// 'milestone' on every celebrateEvery-th round, else 'celebrating'. Taps
// outside 'playing' are ignored.
export function countItem(state, index) {
  const ignored = { number: 0, complete: false, milestone: false, ignored: true };
  if (state.phase !== 'playing') return ignored;
  if (!Number.isInteger(index) || index < 0 || index >= state.count) return ignored;
  if (state.counted[index]) return ignored;
  state.counted[index] = true;
  const number = state.countedCount + 1;
  state.countedCount = number;
  if (state.countedCount < state.count) {
    return { number, complete: false, milestone: false, ignored: false };
  }
  state.roundsDone += 1;
  state.successes += 1;
  const milestone = state.successes >= state.settings.celebrateEvery;
  state.phase = milestone ? 'milestone' : 'celebrating';
  return { number, complete: true, milestone, ignored: false };
}

// The game loop calls this when a celebration is over. Only the milestone
// restarts the count; the small celebration keeps it.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.successes = 0;
}

// Fisher-Yates with an injectable rng (same as Cari's shuffle).
function shuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
