// Pure game state for TepuQ Cari (listen-and-find): which objects can play,
// how a round is laid out, how taps resolve, and when the milestone
// celebration fires. Kept side-effect-free (no DOM) so it can be unit tested
// directly; the game loop in index.js owns timers, speech and rendering.

import { CARI_DEFAULT_SETTINGS } from '../config.js';

export const MIN_CHOICES = 2;
export const MAX_CHOICES = 4;
export const MIN_CELEBRATE_EVERY = 2;
export const MAX_CELEBRATE_EVERY = 10;

// TepuQ Cari has no content of its own: it plays with the photos the parent
// switched on for TepuQ Gambar (`active`) that actually have a photo.
export function buildPool(objects) {
  return (objects || []).filter((o) => o && o.active && (o.imageUrl || o.imageBlob));
}

// Photos per round: the parent's choice, kept inside 2-4 and never larger
// than the pool.
export function effectiveChoices(settings, poolSize) {
  const wanted = Math.round(Number(settings?.choices) || CARI_DEFAULT_SETTINGS.choices);
  return Math.max(MIN_CHOICES, Math.min(wanted, MAX_CHOICES, poolSize));
}

// Correct taps between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(settings) {
  const wanted = Math.round(Number(settings?.celebrateEvery) || CARI_DEFAULT_SETTINGS.celebrateEvery);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// Board layout: one row in landscape; a column for 2-3 photos or a 2x2 grid
// for 4 photos in portrait.
export function gridFor(count, portrait) {
  if (!portrait) return { cols: count, rows: 1 };
  return count === 4 ? { cols: 2, rows: 2 } : { cols: 1, rows: count };
}

// Largest square tile that fits `cols` x `rows` into `area`, so the board
// fills the space below the speaker button.
export function fitTileSize(area, cols, rows, gap = 0) {
  const byWidth = (area.width - gap * (cols - 1)) / cols;
  const byHeight = (area.height - gap * (rows - 1)) / rows;
  return Math.max(1, Math.floor(Math.min(byWidth, byHeight)));
}

export function createCariState(pool, settings) {
  return {
    phase: 'loading', // 'loading' | 'playing' | 'celebrating' | 'milestone' | 'empty'
    pool,
    settings: {
      choices: effectiveChoices(settings, pool.length),
      celebrateEvery: effectiveCelebrateEvery(settings),
    },
    rotation: [],
    round: 0,        // 1-based round number
    target: null,    // the object to find
    cardIds: [],     // object ids on the board, in display order
    wrongIds: [],    // photos already tapped wrongly this round
    successes: 0,    // correct taps since the last milestone celebration
  };
}

// Draw the next round: the target rotates through the whole pool before any
// repeat ("putar semua"); the other photos are picked at random from the pool.
// Returns the target object.
export function nextRound(state, rng = Math.random) {
  if (state.rotation.length === 0) {
    state.rotation = shuffle(state.pool.map((o) => o.id), rng);
    // Never ask for the same photo twice in a row, even across rotations.
    if (state.rotation.length > 1 && state.rotation[0] === state.target?.id) {
      [state.rotation[0], state.rotation[1]] = [state.rotation[1], state.rotation[0]];
    }
  }
  const targetId = state.rotation.shift();
  state.target = state.pool.find((o) => o.id === targetId);
  const others = shuffle(state.pool.filter((o) => o.id !== targetId).map((o) => o.id), rng);
  state.cardIds = shuffle([targetId, ...others.slice(0, state.settings.choices - 1)], rng);
  state.wrongIds = [];
  state.round += 1;
  state.phase = 'playing';
  return state.target;
}

// Returns 'correct', 'wrong' or 'ignored'. A wrongly tapped photo is
// remembered so the UI can dim it; tapping it again does nothing. Every
// celebrateEvery-th correct tap asks for the milestone celebration instead of
// the small one.
export function resolveTap(state, objectId) {
  if (state.phase !== 'playing' || state.wrongIds.includes(objectId)) return 'ignored';
  if (objectId !== state.target?.id) {
    state.wrongIds.push(objectId);
    return 'wrong';
  }
  state.successes += 1;
  state.phase = state.successes >= state.settings.celebrateEvery ? 'milestone' : 'celebrating';
  return 'correct';
}

// The game loop calls this when a celebration is over. Only the milestone
// restarts the count; the small celebration keeps it.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.successes = 0;
}

// Fisher-Yates with an injectable rng (same idea as Kata's prepareSession).
function shuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
