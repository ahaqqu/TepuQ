// Pure game state for TepuQ Musik (xylophone echo): the bars, how long a tune
// is, how the child's touches resolve, and when the milestone celebration
// fires. Kept side-effect-free (no DOM, no audio, no timers) so it can be unit
// tested directly; the game loop in index.js owns timers, speech and tones.

import { MUSIK_DEFAULT_SETTINGS } from '../config.js';

// The five bars, low to high: a pentatonic set, so any tune sounds pleasant.
// `freq` is the note in Hz, `color` the bar's colour.
export const BARS = [
  { id: 'do', freq: 523.25, color: '#ef4444' },
  { id: 're', freq: 587.33, color: '#f97316' },
  { id: 'mi', freq: 659.25, color: '#eab308' },
  { id: 'sol', freq: 783.99, color: '#22c55e' },
  { id: 'la', freq: 880.0, color: '#3b82f6' },
];
export const MAX_NOTES_OPTIONS = [2, 3, 4];

const DEFAULT_MAX_NOTES = MUSIK_DEFAULT_SETTINGS.maxNotes;
const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = MUSIK_DEFAULT_SETTINGS.celebrateEvery;
const SOLVED_PER_EXTRA_NOTE = 2; // every two solved tunes make the next tune one note longer

export function barById(id) {
  return BARS.find((bar) => bar.id === id) || null;
}

// The longest tune the child echoes: 2, 3 or 4 notes. The parent's choice
// snaps to the nearer one (a tie goes to the lower number, kinder for small
// listeners); anything invalid falls back to the default.
export function effectiveMaxNotes(value) {
  const wanted = Number(value);
  if (!Number.isFinite(wanted) || wanted <= 0) return DEFAULT_MAX_NOTES;
  return MAX_NOTES_OPTIONS.reduce((best, option) => (
    Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best
  ));
}

// Solved tunes between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.floor(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// How many notes the next tune has: it starts at two and grows by one for
// every two solved tunes, never longer than the parent's limit.
export function tuneLength(state) {
  return Math.min(state.settings.maxNotes, 2 + Math.floor(state.solved / SOLVED_PER_EXTRA_NOTE));
}

// All mutable game state in one place. The rng is kept on the state because
// nextTune() draws without taking one.
export function createMusikState({ settings, rng = Math.random } = {}) {
  return {
    phase: 'loading', // 'loading' | 'listen' | 'echo' | 'celebrating' | 'milestone'
    settings: {
      maxNotes: effectiveMaxNotes(settings?.maxNotes),
      celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery),
    },
    rng,
    tune: [],      // bar ids, in order
    progress: 0,   // how many notes of the tune the child already echoed
    solved: 0,     // tunes echoed in total
    successes: 0,  // tunes echoed since the last milestone celebration
    hint: false,   // the next bar to touch is glowing
    played: [],    // every note the game sounded (bar ids), newest last
  };
}

// Start a fresh tune: random bars, never the same bar twice in a row. The
// child has echoed nothing yet and the hint is off. Returns the tune.
export function nextTune(state) {
  const length = tuneLength(state);
  const tune = [];
  for (let i = 0; i < length; i += 1) {
    let index = Math.min(BARS.length - 1, Math.floor(state.rng() * BARS.length));
    if (i > 0 && BARS[index].id === tune[i - 1]) index = (index + 1) % BARS.length;
    tune.push(BARS[index].id);
  }
  state.tune = tune;
  state.progress = 0;
  state.hint = false;
  state.phase = 'listen';
  return tune;
}

// Play the current tune again (after a wrong bar, or the "listen again"
// button): back to 'listen' and the child starts their turn over. `hint`
// decides whether the next bar will glow; it keeps its value by default.
export function listenAgain(state, { hint = state.hint } = {}) {
  state.progress = 0;
  state.hint = Boolean(hint);
  state.phase = 'listen';
}

// The tune has been played: the child's turn. Returns true if the phase
// changed, false otherwise (no-op outside 'listen').
export function startEcho(state) {
  if (state.phase !== 'listen') return false;
  state.progress = 0;
  state.phase = 'echo';
  return true;
}

// The bar the child must touch next, or null when it is not their turn.
export function expectedBar(state) {
  if (state.phase !== 'echo') return null;
  return state.tune[state.progress] || null;
}

// The child touched `barId` during their turn. Returns
// { result: 'correct' | 'wrong' | 'complete' | 'ignored', milestone }.
// A wrong bar sends the turn back to the start and switches the hint on (the
// game replays the tune and the next bar glows). The last right note finishes
// the tune: counters go up and the phase becomes 'milestone' on every
// celebrateEvery-th tune, else 'celebrating'. Touches outside 'echo' are
// ignored (free play).
export function answer(state, barId) {
  if (state.phase !== 'echo' || barById(barId) == null) return { result: 'ignored', milestone: false };
  if (barId !== state.tune[state.progress]) {
    state.progress = 0;
    state.hint = true;
    return { result: 'wrong', milestone: false };
  }
  state.progress += 1;
  if (state.progress < state.tune.length) return { result: 'correct', milestone: false };
  state.solved += 1;
  state.successes += 1;
  state.hint = false;
  const milestone = state.successes >= state.settings.celebrateEvery;
  state.phase = milestone ? 'milestone' : 'celebrating';
  return { result: 'complete', milestone };
}

// Switch the idle hint on (no progress for a while). Returns true when the
// hint was not on yet, false when nothing changed.
export function showHint(state) {
  if (state.phase !== 'echo' || state.hint) return false;
  state.hint = true;
  return true;
}

// The game loop calls this when a celebration is over. Only the milestone
// restarts the count; the small celebration keeps it.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.successes = 0;
}

// The game sounded a note (the tune, the child's touch, the flourish). Only
// the last 50 notes are kept.
export function recordNote(state, barId) {
  state.played.push(barId);
  if (state.played.length > 50) state.played.shift();
}
