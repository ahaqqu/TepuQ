// Pure game state for TepuQ Balon (balloon pop): which objects can play,
// how balloons spawn and rise, how touches pop them, and when the milestone
// celebration fires. Kept side-effect-free (no DOM) so it can be unit tested
// directly; the game loop in index.js owns timers, speech and rendering.
// There is no wrong answer here — every touch pops, so the only decision the
// pure module makes about a touch is popped vs ignored (while the milestone
// celebration plays).

import { BALON_DEFAULT_SETTINGS } from '../config.js';

export const MIN_BALLOONS = 1;
export const MAX_BALLOONS = 5;
export const MIN_CELEBRATE_EVERY = 2;
export const MAX_CELEBRATE_EVERY = 10;
export const SPEEDS = ['normal', 'slow'];

// How long one balloon takes to drift from the bottom of the sky up past the
// top edge. "slow" is for toddlers who need a little more time.
export const RISE_MS = { normal: 12000, slow: 20000 };

// TepuQ Balon has no content of its own: it plays with the photos the parent
// switched on for TepuQ Gambar (`active`) that actually have a photo.
export function buildPool(objects) {
  return (objects || []).filter((o) => o && o.active && (o.imageUrl || o.imageBlob));
}

// Balloons on screen at once: the parent's choice, kept inside 1-5 and never
// larger than the pool (so every balloon on screen carries a different photo).
export function effectiveBalloonCount(settings, poolSize) {
  const wanted = Math.round(Number(settings?.balloons) || BALON_DEFAULT_SETTINGS.balloons);
  return Math.max(MIN_BALLOONS, Math.min(wanted, MAX_BALLOONS, poolSize));
}

// Pops between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(settings) {
  const wanted = Math.round(Number(settings?.celebrateEvery) || BALON_DEFAULT_SETTINGS.celebrateEvery);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// Rise speed: anything the parent chose that is not 'slow' plays as 'normal'.
export function effectiveSpeed(settings) {
  return settings?.speed === 'slow' ? 'slow' : 'normal';
}

// How long one balloon rises, from the parent's speed choice.
export function riseDurationMs(speed) {
  return RISE_MS[effectiveSpeed({ speed })];
}

export function createBalonState(pool, settings) {
  return {
    phase: 'loading', // 'loading' | 'playing' | 'milestone' | 'empty'
    pool,
    settings: {
      balloons: effectiveBalloonCount(settings, pool.length),
      celebrateEvery: effectiveCelebrateEvery(settings),
      speed: effectiveSpeed(settings),
    },
    rotation: [],   // queue of pool ids; refilled (shuffled) when empty
    balloons: [],   // balloons currently on screen: { id, objectId }
    nextBalloonId: 1,
    pops: 0,        // pops since the last milestone celebration
  };
}

// Spawn one balloon: the photos rotate through the whole pool before any
// repeat ("putar semua", the same idea as TepuQ Cari's target rotation).
// The first spawn also starts play (loading -> playing), like Cari's
// nextRound does for rounds. Returns the new balloon { id, objectId }.
export function spawnBalloon(state, rng = Math.random) {
  if (state.pool.length === 0) return null;
  if (state.phase === 'loading') state.phase = 'playing';
  if (state.rotation.length === 0) {
    state.rotation = shuffle(state.pool.map((o) => o.id), rng);
    // Never repeat the photo that is still floating, even across rotations.
    const floating = state.balloons.map((b) => b.objectId);
    if (state.rotation.length > 1 && floating.includes(state.rotation[0])) {
      const swap = state.rotation.findIndex((id, i) => i > 0 && !floating.includes(id));
      if (swap > 0) [state.rotation[0], state.rotation[swap]] = [state.rotation[swap], state.rotation[0]];
    }
  }
  const objectId = state.rotation.shift();
  const balloon = { id: state.nextBalloonId, objectId };
  state.nextBalloonId += 1;
  state.balloons.push(balloon);
  return balloon;
}

// The balloon drifted past the top edge: take it back quietly (no penalty)
// so the game loop can spawn a replacement.
export function removeBalloon(state, balloonId) {
  state.balloons = state.balloons.filter((b) => b.id !== balloonId);
}

// Take every balloon off the screen at once (the milestone celebration clears
// the sky; startPlaying() spawns a fresh wave when it resumes).
export function clearBalloons(state) {
  state.balloons = [];
}

// A touch on a balloon. Returns 'popped' or 'ignored' (there is nothing to pop
// while the milestone celebration plays). A pop never pauses the game, so the
// next balloon can pop straight away and one drag pops several. Every
// celebrateEvery-th pop asks for the milestone celebration.
export function popBalloon(state, balloonId) {
  if (state.phase !== 'playing') return 'ignored';
  const balloon = state.balloons.find((b) => b.id === balloonId);
  if (!balloon) return 'ignored';
  state.balloons = state.balloons.filter((b) => b.id !== balloonId);
  state.pops += 1;
  if (state.pops >= state.settings.celebrateEvery) state.phase = 'milestone';
  return 'popped';
}

// The game loop calls this when a celebration is over. Only the milestone
// restarts the count; the small celebration keeps it.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.pops = 0;
}

// The object a balloon carries (the game loop needs its photo and name).
export function balloonObject(state, balloon) {
  return state.pool.find((o) => o.id === balloon?.objectId) || null;
}

// Fisher-Yates with an injectable rng (same idea as Cari's shuffle).
function shuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
