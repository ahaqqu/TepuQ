import { describe, it, expect } from 'vitest';
import { fitPickerButtonSize, PICKER_MIN_BUTTON } from '@/game-picker-layout.js';

const DESKTOP = { count: 7, availWidth: 1240, availHeight: 468, columnGap: 18, rowGap: 18, rowExtra: 0, maxSize: 244.8 };
const TALL_PHONE = { count: 7, availWidth: 350, availHeight: 540, columnGap: 18, rowGap: 18, rowExtra: 5.85, maxSize: 132.6 };
const SMALL_PHONE = { count: 7, availWidth: 320, availHeight: 340, columnGap: 18, rowGap: 18, rowExtra: 5.4, maxSize: 122.4 };

describe('fitPickerButtonSize reference layouts', () => {
  it('fits seven buttons on a desktop window as four plus three', () => {
    expect(fitPickerButtonSize(DESKTOP)).toEqual({ size: 225, perRow: 4, rows: 2 });
  });

  it('fits seven buttons on a tall phone as four rows of two', () => {
    expect(fitPickerButtonSize(TALL_PHONE)).toEqual({ size: 115, perRow: 2, rows: 4 });
  });

  it('fits seven buttons on a small phone as three rows of three', () => {
    expect(fitPickerButtonSize(SMALL_PHONE)).toEqual({ size: 94, perRow: 3, rows: 3 });
  });

  it('puts three buttons in one column when the space is narrow and tall', () => {
    expect(fitPickerButtonSize({ count: 3, availWidth: 100, availHeight: 1000, columnGap: 0, rowGap: 0, rowExtra: 0, maxSize: 200 }))
      .toEqual({ size: 100, perRow: 1, rows: 3 });
  });
});

describe('fitPickerButtonSize rules', () => {
  it('never makes a button bigger than the stylesheet default', () => {
    expect(fitPickerButtonSize({ count: 1, availWidth: 1000, availHeight: 1000, columnGap: 0, rowGap: 0, rowExtra: 0, maxSize: 200 }))
      .toEqual({ size: 200, perRow: 1, rows: 1 });
  });

  it('keeps the wider arrangement when two arrangements give the same size and equally full rows', () => {
    expect(fitPickerButtonSize({ count: 2, availWidth: 236, availHeight: 236, columnGap: 18, rowGap: 18, rowExtra: 0, maxSize: 109 }))
      .toEqual({ size: 109, perRow: 2, rows: 1 });
  });

  it('prefers even rows when two arrangements give the same size', () => {
    // A phone held sideways (667x375): five plus two and four plus three both
    // allow 93 px buttons, so the even rows win.
    expect(fitPickerButtonSize({ count: 7, availWidth: 627, availHeight: 205.7, columnGap: 18, rowGap: 18, rowExtra: 0, maxSize: 127.5 }))
      .toEqual({ size: 93, perRow: 4, rows: 2 });
  });

  it('puts every button in one full row when that is as big as two rows', () => {
    expect(fitPickerButtonSize({ count: 7, availWidth: 948, availHeight: 258, columnGap: 18, rowGap: 18, rowExtra: 0, maxSize: 200 }))
      .toEqual({ size: 120, perRow: 7, rows: 1 });
  });

  it('counts the extra height every row needs', () => {
    const space = { count: 2, availWidth: 200, availHeight: 240, columnGap: 100, rowGap: 0, maxSize: 200 };
    expect(fitPickerButtonSize({ ...space, rowExtra: 0 })).toEqual({ size: 120, perRow: 1, rows: 2 });
    expect(fitPickerButtonSize({ ...space, rowExtra: 50 })).toEqual({ size: 70, perRow: 1, rows: 2 });
  });

  it('returns whole pixels', () => {
    const result = fitPickerButtonSize(SMALL_PHONE);
    expect(Number.isInteger(result.size)).toBe(true);
  });
});

describe('fitPickerButtonSize minimum size', () => {
  // A phone-sized space where eight buttons just fit at 60px or more, but ten do not.
  const SPACE = { availWidth: 280, availHeight: 266, columnGap: 18, rowGap: 10, rowExtra: 5.85, maxSize: 108.8 };

  it('leaves the layout alone when the buttons already reach the minimum', () => {
    const base = fitPickerButtonSize({ count: 8, ...SPACE });
    const result = fitPickerButtonSize({ count: 8, ...SPACE, minSize: 60 });
    expect(result).toEqual(base);
    expect(result.overflows).toBeUndefined();
  });

  it('keeps shrinking below 60px when no minimum is asked for', () => {
    const result = fitPickerButtonSize({ count: 10, ...SPACE });
    expect(result.size).toBeLessThan(60);
    expect(result.overflows).toBeUndefined();
  });

  it('keeps every button at 60px and scrolls when ten buttons do not fit', () => {
    expect(fitPickerButtonSize({ count: 10, ...SPACE, minSize: 60 }))
      .toEqual({ size: 60, perRow: 3, rows: 4, overflows: true });
  });

  it('uses the widest row that still fits the width at the minimum', () => {
    // Four per row would need 4 * 60 + 3 * 18 = 294 px, more than the 280 px
    // available, so three per row is the widest that fits at the minimum.
    expect(fitPickerButtonSize({ count: 13, ...SPACE, minSize: 60 }))
      .toEqual({ size: 60, perRow: 3, rows: 5, overflows: true });
  });

  it('never makes a button wider than the screen', () => {
    const result = fitPickerButtonSize({
      count: 10,
      availWidth: 50,
      availHeight: 266,
      columnGap: 18,
      rowGap: 10,
      rowExtra: 0,
      maxSize: 108.8,
      minSize: 60,
    });
    expect(result.size).toBe(50);
    expect(result.perRow).toBe(1);
    expect(result.overflows).toBe(true);
  });

  it('pins the minimum at 60px', () => {
    expect(PICKER_MIN_BUTTON).toBe(60);
  });
});

describe('fitPickerButtonSize always produces a grid that fits', () => {
  // Each space is [availWidth, availHeight].
  const SPACES = [
    [280, 266],
    [320, 340],
    [350, 540],
    [600, 150],
    [627, 168],
    [728, 772],
    [760, 297],
    [984, 516],
    [1240, 468],
  ];
  const COLUMN_GAP = 18;
  const ROW_GAP = 18;
  const ROW_EXTRA = 5.85;
  const MAX_SIZE = 132.6;

  for (let count = 1; count <= 7; count += 1) {
    it(`fits ${count} button(s) in every space`, () => {
      for (const [availWidth, availHeight] of SPACES) {
        const result = fitPickerButtonSize({
          count,
          availWidth,
          availHeight,
          columnGap: COLUMN_GAP,
          rowGap: ROW_GAP,
          rowExtra: ROW_EXTRA,
          maxSize: MAX_SIZE,
        });
        const message = `count=${count} ${availWidth}x${availHeight}`;
        expect(result.perRow * result.size + (result.perRow - 1) * COLUMN_GAP, message).toBeLessThanOrEqual(availWidth);
        expect(result.rows * (result.size + ROW_EXTRA) + (result.rows - 1) * ROW_GAP, message).toBeLessThanOrEqual(availHeight + 1e-6);
        expect(result.size, message).toBeLessThanOrEqual(MAX_SIZE);
        expect(result.size, message).toBeGreaterThanOrEqual(1);
        expect(result.rows * result.perRow, message).toBeGreaterThanOrEqual(count);
        expect((result.rows - 1) * result.perRow, message).toBeLessThan(count);
      }
    });
  }

  // The same spaces with a 60px floor: either everything still fits, or the
  // grid overflows and the caller scrolls it instead of shrinking buttons.
  for (let count = 1; count <= 13; count += 1) {
    it(`keeps ${count} button(s) at least 60px wide in every space`, () => {
      for (const [availWidth, availHeight] of SPACES) {
        const result = fitPickerButtonSize({
          count,
          availWidth,
          availHeight,
          columnGap: COLUMN_GAP,
          rowGap: ROW_GAP,
          rowExtra: ROW_EXTRA,
          maxSize: MAX_SIZE,
          minSize: 60,
        });
        const message = `count=${count} ${availWidth}x${availHeight}`;
        if (!result.overflows) {
          expect(result.perRow * result.size + (result.perRow - 1) * COLUMN_GAP, message).toBeLessThanOrEqual(availWidth);
          expect(result.rows * (result.size + ROW_EXTRA) + (result.rows - 1) * ROW_GAP, message).toBeLessThanOrEqual(availHeight + 1e-6);
          expect(result.size, message).toBeLessThanOrEqual(MAX_SIZE);
          expect(result.size, message).toBeGreaterThanOrEqual(60);
          expect(result.rows * result.perRow, message).toBeGreaterThanOrEqual(count);
          expect((result.rows - 1) * result.perRow, message).toBeLessThan(count);
        } else {
          expect(result.overflows, message).toBe(true);
          expect(result.size, message).toBe(Math.min(60, availWidth));
          expect(result.perRow * result.size + (result.perRow - 1) * COLUMN_GAP, message).toBeLessThanOrEqual(availWidth);
        }
      }
    });
  }
});
