// Tracked timers for a game loop. Every delayed callback goes through
// later(), so the end of a session can cancel everything at once and nothing
// ever fires after the game has been destroyed (the same idea as the timer
// bookkeeping in src/balon-game/index.js).

export function createTimers() {
  const pending = new Set();
  let destroyed = false;
  const timers = {
    later(ms, fn) {
      const id = setTimeout(() => {
        pending.delete(id);
        if (!destroyed) fn();
      }, ms);
      pending.add(id);
      return id;
    },
    cancel(id) {
      if (id == null) return;
      clearTimeout(id);
      pending.delete(id);
    },
    clear() {
      pending.forEach((id) => clearTimeout(id));
      pending.clear();
    },
    // Start of a session: drop leftover timers from a previous one.
    reset() {
      destroyed = false;
      timers.clear();
    },
    // End of a session: cancel everything and never run a callback again.
    destroy() {
      destroyed = true;
      timers.clear();
    },
    get destroyed() {
      return destroyed;
    },
  };
  return timers;
}
