// Toddler-safe selection rules for TepuQ Cari (pure, no DOM): deciding whether
// a pointer release may choose a photo. Toddlers touch with several fingers at
// once and their fingers slide, so two rules decide everything:
// - Selection happens on RELEASE, and where the finger lifted decides — a
//   finger may start on empty space and slide onto a photo before it lifts.
// - A release may only choose while it is the ONLY finger touching the screen:
//   a second finger landing cancels the chance for every finger already down
//   (the same multi-touch rule as the drag engine, ADR 0003). pointercancel
//   (the browser took the gesture over) trusts nothing until every finger is up.

export function createCariSelectionTracker() {
  const active = new Map(); // pointerId -> { eligible: boolean }
  return {
    // A finger touches the screen. A second finger arriving demotes every
    // finger already down: nothing may be selected by this round of touching.
    down(pointerId) {
      const wasOnly = active.size === 0;
      active.forEach((p) => { p.eligible = false; });
      active.set(pointerId, { eligible: wasOnly });
    },
    // A finger lifts. Returns true only when it may select a photo: it was
    // the only finger when it landed, and every other finger is already up.
    up(pointerId) {
      const mine = active.get(pointerId);
      active.delete(pointerId);
      return Boolean(mine?.eligible) && active.size === 0;
    },
    // The browser took the gesture over (scroll, system swipe): trust nothing
    // this contact did, and nothing the still-pressed fingers do either.
    cancel(pointerId) {
      active.delete(pointerId);
      active.forEach((p) => { p.eligible = false; });
    },
    // Fresh game session: forget every pointer.
    reset() {
      active.clear();
    },
  };
}
