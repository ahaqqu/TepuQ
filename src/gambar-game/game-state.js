const FRESH_STATE = () => ({
  currentMode: null,
  currentObjectId: null,
  lastInteractionTime: 0,
  burstActive: false,
  burstObjectId: null,
  burstTimer: null,
  autoSmashTimer: null,
  targetTransitionTimer: null,
  celebrationTimers: [], // milestone confetti/TTS timeout ids; cancelled on exit
  shufflePool: [],
  targetStreak: 0, // successful target taps; every 5th celebrates (see logic.js)
  targetCelebration: false, // true during the 5th-tap milestone pause
});

let state = FRESH_STATE();

export function getState() {
  return state;
}

// Mutate in place so getState() references can never go stale.
export function setState(patch) {
  Object.assign(state, patch);
}

export function resetGameState() {
  // A reset must also cancel scheduled callbacks: a timeout that outlives the
  // reset would fire against the new mode (or none) with stale closures.
  if (state.burstTimer) clearTimeout(state.burstTimer);
  if (state.autoSmashTimer) clearTimeout(state.autoSmashTimer);
  if (state.targetTransitionTimer) clearTimeout(state.targetTransitionTimer);
  state.celebrationTimers.forEach(clearTimeout);
  Object.assign(state, FRESH_STATE());
}
