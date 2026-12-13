// Pure game state for TepuQ Suara (listen and match a sound): the built-in
// pack of photos and sounds, how a round is drawn, how a tap resolves, and
// when the hint and the milestone celebration come on. Kept side-effect-free
// (no DOM, no timers) so it can be unit tested directly; the game loop in
// index.js owns the clips, speech and rendering. The loop itself is TepuQ
// Cari's (src/cari-game/game-state.js) with a sound in place of a name.
// See ADR 0021.

import { SUARA_DEFAULT_SETTINGS } from '../config.js';

// The built-in pack, in a child's order: the animals, then the vehicles.
//   name  what the voice says ("Kucing! Hebat!")
//   kind  drives the difficulty (see pickOthers)
//   ms    how long the clip lasts, so the loop can time the line that follows
export const SOUND_PACK = [
  { id: 'kucing', name: 'Kucing', kind: 'animal', ms: 754 },
  { id: 'anjing', name: 'Anjing', kind: 'animal', ms: 1083 },
  { id: 'sapi', name: 'Sapi', kind: 'animal', ms: 1874 },
  { id: 'ayam', name: 'Ayam', kind: 'animal', ms: 718 },
  { id: 'bebek', name: 'Bebek', kind: 'animal', ms: 1013 },
  { id: 'katak', name: 'Katak', kind: 'animal', ms: 1343 },
  { id: 'mobil', name: 'Mobil', kind: 'vehicle', ms: 880 },
  { id: 'sepeda', name: 'Sepeda', kind: 'vehicle', ms: 1530 },
  { id: 'kereta', name: 'Kereta api', kind: 'vehicle', ms: 1182 },
];
export const CHOICES = 3;          // photos on the board
export const EASY_ROUNDS = 6;      // rounds that put the other kind next to the sound
export const MISSES_FOR_HINT = 2;  // taps on other photos before the asked one pulses
const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = SUARA_DEFAULT_SETTINGS.celebrateEvery;

export function soundById(id) {
  return SOUND_PACK.find((s) => s.id === id) || null;
}

// Correct answers between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.round(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// All mutable game state in one place. The rng is kept on the state because
// nextRound() draws without taking one.
//   phase  'loading' | 'playing' | 'celebrating' | 'milestone'
// TepuQ Suara carries its own pack, so there is no 'empty' phase.
export function createSuaraState({ settings, rng = Math.random } = {}) {
  return {
    phase: 'loading',
    rng,
    settings: { celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery) },
    rotation: [],   // pack ids still to be asked for in this rotation
    round: 0,       // 1-based round number
    target: null,   // the sound asked for now (a SOUND_PACK entry)
    cardIds: [],    // the photos on the board, in display order
    misses: 0,      // taps on other photos since the sound was played
    hint: false,    // the asked photo pulses
    found: 0,       // sounds matched in total
    foundSinceMilestone: 0,
  };
}

// Draw the next round: the sound rotates through the whole pack before any
// repeat and is never the same twice in a row. Returns the target.
export function nextRound(state) {
  if (state.rotation.length === 0) {
    state.rotation = shuffle(SOUND_PACK.map((s) => s.id), state.rng);
    if (state.rotation.length > 1 && state.rotation[0] === state.target?.id) {
      [state.rotation[0], state.rotation[1]] = [state.rotation[1], state.rotation[0]];
    }
  }
  state.target = soundById(state.rotation.shift());
  state.round += 1;
  state.cardIds = shuffle([state.target.id, ...pickOthers(state)], state.rng);
  state.misses = 0;
  state.hint = false;
  state.phase = 'playing';
  return state.target;
}

// The two other photos. Early rounds put the OTHER kind next to the sound (a
// moo among a horn and a bell is easy to tell apart); later rounds two of the
// SAME kind (a meow among a bark and a cluck is not).
function pickOthers(state) {
  const kind = state.round <= EASY_ROUNDS ? otherKind(state.target.kind) : state.target.kind;
  const pool = SOUND_PACK.filter((s) => s.id !== state.target.id && s.kind === kind).map((s) => s.id);
  return shuffle(pool, state.rng).slice(0, CHOICES - 1);
}

function otherKind(kind) {
  return kind === 'animal' ? 'vehicle' : 'animal';
}

// The photos on the board now, in display order.
export function board(state) {
  return state.cardIds.map(soundById).filter(Boolean);
}

// A photo was tapped (`id` its pack id). Returns { kind, sound, milestone }:
//   'found'  the asked photo: counts, and the phase becomes 'milestone' on
//            every celebrateEvery-th find, else 'celebrating'
//   'other'  another photo: nothing is lost; after MISSES_FOR_HINT of them the
//            hint switches on
//   'none'   empty space, or no sound is waiting
export function tapCard(state, id) {
  if (state.phase !== 'playing' || !state.target) return { kind: 'none', sound: null, milestone: false };
  const sound = soundById(id);
  if (!sound) return { kind: 'none', sound: null, milestone: false };
  if (sound.id !== state.target.id) {
    state.misses += 1;
    state.hint = state.hint || state.misses >= MISSES_FOR_HINT;
    return { kind: 'other', sound, milestone: false };
  }
  state.found += 1;
  state.foundSinceMilestone += 1;
  state.hint = false;
  const milestone = state.foundSinceMilestone >= state.settings.celebrateEvery;
  state.phase = milestone ? 'milestone' : 'celebrating';
  return { kind: 'found', sound, milestone };
}

// No progress for a while: the asked photo starts pulsing (only while a
// sound is waiting).
export function showHint(state) {
  if (state.phase === 'playing' && state.target) state.hint = true;
  return state.hint;
}

// The game loop calls this when a celebration is over (before the next round
// moves the phase on). Only the milestone restarts the count.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.foundSinceMilestone = 0;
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
