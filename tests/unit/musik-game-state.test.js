import { describe, it, expect } from 'vitest';
import {
  BARS, barById, effectiveMaxNotes, effectiveCelebrateEvery, tuneLength,
  createMusikState, nextTune, listenAgain, startEcho, expectedBar, answer,
  showHint, endCelebration, recordNote,
} from '@/musik-game/game-state.js';

// Deterministic rng helpers: zeroRng always draws the first bar ('do');
// seqRng walks 0.01, 0.02, 0.03, ... (same style as balon-game-state.test.js).
const zeroRng = () => 0;
const seqRng = (() => { let n = 0; return () => { n += 0.01; return n % 1; }; })();

// Touch the bars in order, returning the raw answer results.
function echo(state, barIds) {
  return barIds.map((id) => answer(state, id));
}

// Put a fixed tune on the board and start the child's turn (phase 'echo').
function beginEcho(settings, tune) {
  const state = createMusikState({ settings, rng: zeroRng });
  nextTune(state);
  startEcho(state);
  state.tune = tune; // fix the tune so the echo can be scripted
  return state;
}

// Let the child's turn of an existing state play the given tune (bar ids).
function playTune(state, tune) {
  nextTune(state);
  startEcho(state);
  state.tune = tune; // fix the tune so the echo can be scripted
  return echo(state, tune);
}

describe('BARS', () => {
  it('holds five bars with unique ids, rising tones and a colour each', () => {
    expect(BARS).toHaveLength(5);
    expect(new Set(BARS.map((bar) => bar.id)).size).toBe(5);
    for (let i = 1; i < BARS.length; i += 1) {
      expect(BARS[i].freq).toBeGreaterThan(BARS[i - 1].freq);
    }
    BARS.forEach((bar) => expect(bar.color).toMatch(/^#/));
  });

  it('finds a bar by its id and returns null for an unknown id', () => {
    expect(barById('mi')).toBe(BARS[2]);
    expect(barById('xx')).toBeNull();
  });
});

describe('effectiveMaxNotes', () => {
  it('keeps a choice of 2, 3 or 4 notes (numbers or strings)', () => {
    expect(effectiveMaxNotes(2)).toBe(2);
    expect(effectiveMaxNotes(3)).toBe(3);
    expect(effectiveMaxNotes(4)).toBe(4);
    expect(effectiveMaxNotes('3')).toBe(3);
  });

  it('falls back to 2 notes when no valid choice is given', () => {
    expect(effectiveMaxNotes(undefined)).toBe(2);
    expect(effectiveMaxNotes({})).toBe(2);
    expect(effectiveMaxNotes('abc')).toBe(2);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('uses the number the parent chose', () => {
    expect(effectiveCelebrateEvery(7)).toBe(7);
  });

  it('falls back to 3 when no choice is given', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(3);
    expect(effectiveCelebrateEvery({})).toBe(3);
  });

  it('keeps the number between 2 and 10', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
  });
});

describe('tuneLength', () => {
  // The growth curve needs room: the widest parent limit (4 notes) lets the
  // tune actually grow; the lower-limit test below caps it again.
  function lengthFor(solved, settings = { maxNotes: 4 }) {
    const state = createMusikState({ settings });
    state.solved = solved;
    return tuneLength(state);
  }

  it('starts at two notes and grows by one every two solved tunes', () => {
    expect(lengthFor(0)).toBe(2);
    expect(lengthFor(1)).toBe(2);
    expect(lengthFor(2)).toBe(3);
    expect(lengthFor(3)).toBe(3);
    expect(lengthFor(4)).toBe(4);
    expect(lengthFor(5)).toBe(4);
  });

  it('never grows past four notes', () => {
    expect(lengthFor(6)).toBe(4);
    expect(lengthFor(100)).toBe(4);
  });

  it('respects the parent\'s lower limit', () => {
    expect(lengthFor(4, { maxNotes: 3 })).toBe(3);
    expect(lengthFor(50, { maxNotes: 3 })).toBe(3);
    expect(lengthFor(0, { maxNotes: 2 })).toBe(2);
    expect(lengthFor(20, { maxNotes: 2 })).toBe(2);
  });
});

describe('createMusikState', () => {
  it('starts in the loading phase with an empty tune and nothing played', () => {
    const state = createMusikState({ settings: {} });
    expect(state.phase).toBe('loading');
    expect(state.tune).toEqual([]);
    expect(state.played).toEqual([]);
    expect(state.progress).toBe(0);
    expect(state.solved).toBe(0);
    expect(state.successes).toBe(0);
    expect(state.hint).toBe(false);
  });

  it('clamps the parent\'s settings into the allowed ranges', () => {
    const state = createMusikState({ settings: { maxNotes: 99, celebrateEvery: 1 } });
    expect(state.settings).toEqual({ maxNotes: 4, celebrateEvery: 2 });
  });
});

describe('nextTune', () => {
  it('draws as many notes as tuneLength asks for and only real bars', () => {
    const state = createMusikState({ settings: { maxNotes: 4 }, rng: seqRng });
    for (let solved = 0; solved <= 5; solved += 1) {
      state.solved = solved;
      const tune = nextTune(state);
      expect(tune).toHaveLength(tuneLength(state));
      tune.forEach((id) => expect(barById(id)).not.toBeNull());
    }
  });

  it('never puts the same bar twice in a row, even when the rng keeps picking one', () => {
    const state = createMusikState({ settings: { maxNotes: 4 }, rng: zeroRng });
    state.solved = 5; // tuneLength -> 4 notes
    const tune = nextTune(state);
    expect(tune).toEqual(['do', 're', 'do', 're']); // a repeat steps one bar up
    for (let i = 1; i < tune.length; i += 1) expect(tune[i]).not.toBe(tune[i - 1]);
  });

  it('puts the game in the listen phase with no progress and no hint', () => {
    const state = createMusikState({ settings: {}, rng: zeroRng });
    state.progress = 2;
    state.hint = true;
    nextTune(state);
    expect(state.phase).toBe('listen');
    expect(state.progress).toBe(0);
    expect(state.hint).toBe(false);
  });
});

describe('startEcho', () => {
  it('moves the listen phase into the echo turn and says so', () => {
    const state = createMusikState({ settings: {}, rng: zeroRng });
    expect(startEcho(state)).toBe(false); // still loading
    nextTune(state);
    expect(startEcho(state)).toBe(true);
    expect(state.phase).toBe('echo');
    expect(startEcho(state)).toBe(false); // already echoing
  });

  it('refuses to start from the other phases', () => {
    const state = createMusikState({ settings: {}, rng: zeroRng });
    ['celebrating', 'milestone'].forEach((phase) => {
      state.phase = phase;
      expect(startEcho(state)).toBe(false);
    });
  });
});

describe('answer', () => {
  it('ignores touches outside the child\'s echo turn', () => {
    const state = createMusikState({ settings: {}, rng: zeroRng });
    expect(answer(state, 'do')).toEqual({ result: 'ignored', milestone: false }); // loading
    nextTune(state);
    expect(answer(state, 'do')).toEqual({ result: 'ignored', milestone: false }); // listen
    expect(state.progress).toBe(0);
  });

  it('ignores a bar the xylophone does not have', () => {
    const state = beginEcho({}, ['do', 're']);
    expect(answer(state, 'xx')).toEqual({ result: 'ignored', milestone: false });
    expect(state.progress).toBe(0);
    expect(state.phase).toBe('echo');
  });

  it('counts the right bars and completes the tune on the last note', () => {
    const state = beginEcho({}, ['do', 'mi', 'sol']);
    expect(expectedBar(state)).toBe('do');
    expect(answer(state, 'do')).toEqual({ result: 'correct', milestone: false });
    expect(expectedBar(state)).toBe('mi');
    expect(answer(state, 'mi')).toEqual({ result: 'correct', milestone: false });
    expect(expectedBar(state)).toBe('sol');
    expect(answer(state, 'sol')).toEqual({ result: 'complete', milestone: false });
    expect(expectedBar(state)).toBeNull(); // the turn is over
    expect(state.solved).toBe(1);
    expect(state.successes).toBe(1);
    expect(state.hint).toBe(false);
    expect(state.phase).toBe('celebrating');
  });

  it('sends the turn back to the start on a wrong bar and switches the hint on', () => {
    const state = beginEcho({}, ['do', 'mi', 'sol']);
    expect(answer(state, 'do').result).toBe('correct');
    expect(answer(state, 'sol')).toEqual({ result: 'wrong', milestone: false });
    expect(state.progress).toBe(0);
    expect(state.hint).toBe(true);
    expect(expectedBar(state)).toBe('do'); // the tune's first bar again
  });
});

describe('listenAgain', () => {
  it('goes back to the listen phase and keeps the hint by default', () => {
    const state = beginEcho({}, ['do', 're']);
    answer(state, 'mi'); // wrong: the hint switches on
    expect(state.hint).toBe(true);
    listenAgain(state);
    expect(state.phase).toBe('listen');
    expect(state.progress).toBe(0);
    expect(state.hint).toBe(true);
  });

  it('can switch the hint off for the replay', () => {
    const state = beginEcho({}, ['do', 're']);
    answer(state, 'mi'); // wrong: the hint switches on
    listenAgain(state, { hint: false });
    expect(state.phase).toBe('listen');
    expect(state.hint).toBe(false);
  });
});

describe('milestone celebration', () => {
  it('plays the big celebration on every X-th solved tune', () => {
    const state = createMusikState({ settings: { celebrateEvery: 2 }, rng: zeroRng });
    let results = playTune(state, ['do', 're']);
    expect(results[1]).toEqual({ result: 'complete', milestone: false });
    expect(state.phase).toBe('celebrating');
    results = playTune(state, ['mi', 'sol']);
    expect(results[1]).toEqual({ result: 'complete', milestone: true });
    expect(state.phase).toBe('milestone');
    expect(state.successes).toBe(2);
  });

  it('starts counting again from zero after the big celebration', () => {
    const state = createMusikState({ settings: { celebrateEvery: 2 }, rng: zeroRng });
    playTune(state, ['do', 're']);
    playTune(state, ['mi', 'sol']); // milestone
    endCelebration(state);
    expect(state.successes).toBe(0);
    playTune(state, ['do', 're']);
    expect(state.successes).toBe(1);
    expect(state.phase).toBe('celebrating');
  });

  it('keeps the count through a small celebration', () => {
    const state = createMusikState({ settings: { celebrateEvery: 3 }, rng: zeroRng });
    playTune(state, ['do', 're']);
    endCelebration(state);
    expect(state.successes).toBe(1);
    expect(state.phase).toBe('celebrating');
  });
});

describe('showHint', () => {
  it('switches the hint on once during the echo turn', () => {
    const state = beginEcho({}, ['do', 're']);
    expect(showHint(state)).toBe(true);
    expect(state.hint).toBe(true);
    expect(showHint(state)).toBe(false); // already on
  });

  it('does nothing outside the echo turn', () => {
    const state = createMusikState({ settings: {}, rng: zeroRng });
    expect(showHint(state)).toBe(false); // loading
    nextTune(state);
    expect(showHint(state)).toBe(false); // listen
  });
});

describe('recordNote', () => {
  it('keeps every sounded note in order, newest last', () => {
    const state = createMusikState({ settings: {} });
    recordNote(state, 'do');
    recordNote(state, 'mi');
    recordNote(state, 'sol');
    expect(state.played).toEqual(['do', 'mi', 'sol']);
  });

  it('keeps only the last 50 notes', () => {
    const state = createMusikState({ settings: {} });
    const ids = BARS.map((bar) => bar.id);
    for (let i = 0; i < 55; i += 1) recordNote(state, ids[i % ids.length]);
    expect(state.played).toHaveLength(50);
    expect(state.played[0]).toBe(ids[5 % ids.length]); // the 6th note is now the oldest
    expect(state.played[49]).toBe(ids[54 % ids.length]);
  });
});
