import { describe, it, expect } from 'vitest';
import { createCariSelectionTracker } from '@/cari-game/selection.js';

// Toddler fingers slide and come in pairs: a photo is chosen where a finger
// LIFTS, and only when that finger is the only one touching the screen.
describe('createCariSelectionTracker', () => {
  it('lets a single finger select when it lifts', () => {
    const t = createCariSelectionTracker();
    t.down(1);
    expect(t.up(1)).toBe(true);
  });

  it('ignores an unknown finger lifting (the press never went through the stage)', () => {
    const t = createCariSelectionTracker();
    expect(t.up(1)).toBe(false);
  });

  it('lets a finger that slid from empty space select on its release', () => {
    // Sliding is invisible to the tracker: only down/up matter, so a press on
    // empty space that ends on a photo is an ordinary single-finger release.
    const t = createCariSelectionTracker();
    t.down(1);
    expect(t.up(1)).toBe(true);
  });

  it('never selects while a second finger is still down', () => {
    const t = createCariSelectionTracker();
    t.down(1);
    t.down(2);
    expect(t.up(2)).toBe(false); // the second finger lifts on the photo
    expect(t.up(1)).toBe(false); // the first finger lifts too: still nothing
  });

  it('takes the chance away from a finger when a second finger lands', () => {
    // The child rests one finger, pokes the photo with another finger, the
    // resting finger lifts last: the resting finger selects nothing either.
    const t = createCariSelectionTracker();
    t.down(1);
    t.down(2);
    expect(t.up(2)).toBe(false);
    expect(t.up(1)).toBe(false);
  });

  it('selects again once every finger is up after a multi-touch moment', () => {
    const t = createCariSelectionTracker();
    t.down(1);
    t.down(2);
    t.up(2);
    t.up(1);
    t.down(3);
    expect(t.up(3)).toBe(true);
  });

  it('trusts nothing after a pointercancel until every finger is up', () => {
    const t = createCariSelectionTracker();
    t.down(1);
    t.down(2);
    t.cancel(2); // the browser took the gesture over while finger 1 is still down
    t.down(3); // a new finger while finger 1 is still down may not select
    expect(t.up(3)).toBe(false);
    expect(t.up(1)).toBe(false); // the finger that stayed pressed lost its chance too
    t.down(4); // everything has lifted: a fresh touch works again
    expect(t.up(4)).toBe(true);
  });

  it('forgets every pointer on reset', () => {
    const t = createCariSelectionTracker();
    t.down(1);
    t.reset();
    expect(t.up(1)).toBe(false);
    t.down(2);
    expect(t.up(2)).toBe(true);
  });
});
