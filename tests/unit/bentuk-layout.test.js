import { describe, it, expect } from 'vitest';
import { computeLayout, gapFor, TOP_RESERVED, MIN_CELL, MAX_CELL } from '@/bentuk-game/layout.js';

// The plan's layout table (ADR 0023): one square cell per hole and per piece,
// the hole row starting below the stage's buttons.
describe('computeLayout reference sizes', () => {
  it('gives count 2 at 320x480 a 136 px cell, stacked', () => {
    const r = computeLayout({ areaW: 320, areaH: 480, count: 2 });
    expect(r.cell).toBe(136);
    expect(r.mode).toBe('stacked');
    expect(r.board.y).toBe(TOP_RESERVED);
  });

  it('gives count 3 at 320x480 a 98 px cell', () => {
    expect(computeLayout({ areaW: 320, areaH: 480, count: 3 }).cell).toBe(98);
  });

  it('clamps a 360x640 board at MAX_CELL', () => {
    expect(computeLayout({ areaW: 360, areaH: 640, count: 2 }).cell).toBe(MAX_CELL);
    expect(computeLayout({ areaW: 375, areaH: 667, count: 2 }).cell).toBe(MAX_CELL);
    expect(computeLayout({ areaW: 375, areaH: 667, count: 3 }).cell).toBe(117);
  });

  it('keeps the worst case (320x360, count 3) at 94 px and on screen', () => {
    const r = computeLayout({ areaW: 320, areaH: 360, count: 3 });
    expect(r.cell).toBe(94);
    expect(r.tray.y + r.cell).toBeLessThanOrEqual(360);
    expect(r.board.x).toBeGreaterThanOrEqual(0);
    expect(r.board.x + 3 * r.cell + 2 * r.gap).toBeLessThanOrEqual(320);
  });
});

describe('computeLayout mode choice', () => {
  it('picks the larger of stacked and side-by-side; a tie goes to stacked', () => {
    // A phone held sideways keeps the rows stacked: the side-by-side row is
    // never bigger there (the row-height shares bind both candidates), and a
    // tie goes to stacked.
    expect(computeLayout({ areaW: 667, areaH: 375, count: 2 }).mode).toBe('stacked');
    expect(computeLayout({ areaW: 667, areaH: 375, count: 3 }).mode).toBe('stacked');
    expect(computeLayout({ areaW: 390, areaH: 844, count: 2 }).mode).toBe('stacked');
    // A desktop window clamps either candidate at MAX_CELL.
    expect(computeLayout({ areaW: 1280, areaH: 800, count: 2 }).cell).toBe(MAX_CELL);
    expect(computeLayout({ areaW: 1280, areaH: 800, count: 3 }).cell).toBe(MAX_CELL);
  });
});

describe('computeLayout invariants', () => {
  const VIEWPORTS = [
    [320, 360], [320, 480], [360, 640], [375, 667], [390, 844],
    [667, 375], [844, 390], [1280, 800],
  ];

  for (const [areaW, areaH] of VIEWPORTS) {
    for (const count of [2, 3]) {
      it(`keeps the cell inside ${MIN_CELL}-${MAX_CELL} px and both rows inside the area at ${areaW}x${areaH}, count ${count}`, () => {
        const r = computeLayout({ areaW, areaH, count });
        expect(r.cell).toBeGreaterThanOrEqual(MIN_CELL);
        expect(r.cell).toBeLessThanOrEqual(MAX_CELL);
        // The hole row starts below the buttons and ends inside the area.
        expect(r.board.y).toBe(TOP_RESERVED);
        expect(r.board.y + r.cell).toBeLessThanOrEqual(areaH);
        // The tray row follows with one gap and ends inside the area.
        expect(r.tray.y).toBeGreaterThanOrEqual(r.board.y + r.cell);
        expect(r.tray.y + r.cell).toBeLessThanOrEqual(areaH);
        // Both rows fit the width.
        const rowW = count * r.cell + (count - 1) * r.gap;
        expect(r.board.x).toBeGreaterThanOrEqual(0);
        expect(r.board.x + rowW).toBeLessThanOrEqual(areaW);
        expect(r.tray.x).toBeGreaterThanOrEqual(0);
        expect(r.tray.x + rowW).toBeLessThanOrEqual(areaW);
        // In side-by-side mode the rows do not overlap.
        if (r.mode === 'sideBySide') {
          expect(r.tray.x).toBeGreaterThanOrEqual(r.board.x + rowW);
        }
      });
    }
  }
});

describe('gapFor', () => {
  it('grows to 2% of the shorter side but never below 12 px', () => {
    expect(gapFor(320, 480)).toBe(12);
    expect(gapFor(1280, 800)).toBe(16);
    expect(gapFor(800, 1280)).toBe(16);
  });
});
