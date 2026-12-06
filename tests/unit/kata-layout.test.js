import { describe, it, expect } from 'vitest';
import {
  computePhoneLayout,
  isPhoneViewport,
  PHONE_SCALE,
  TILE_GAP,
  AREA_MARGIN,
  MIN_TILE,
  MIN_SLOT,
  MIN_PHOTO,
} from '@/kata-game/layout.js';

// Shared inputs from the layout reference sheet.
const PORTRAIT = {
  width: 360,
  height: 640,
  letterSize: 110,
  slotSize: 120,
  photoHeight: 180,
  buttonRight: 82.4,
  metrics: { stagePad: 14.4, stageGap: 10.8, bottomPad: 7.2, bottomGap: 7.2, slotGap: 14.4, slotRowGap: 14.4 },
};

const SIDEWAYS = {
  width: 844,
  height: 390,
  letterSize: 110,
  slotSize: 120,
  photoHeight: 220,
  buttonRight: 110.1,
  metrics: { stagePad: 15.6, stageGap: 11.7, bottomPad: 7.8, bottomGap: 7.8, slotGap: 15.6, slotRowGap: 15.6 },
};

// Assert one returned cell against expected {x, y} reference numbers.
function expectCell(cells, i, x, y, msg) {
  expect(cells[i].x, `${msg} — cell ${i} x`).toBeCloseTo(x);
  expect(cells[i].y, `${msg} — cell ${i} y`).toBeCloseTo(y);
}

describe('isPhoneViewport', () => {
  it('knows a portrait phone is a phone', () => {
    expect(isPhoneViewport(390, 844)).toBe(true);
  });

  it('knows a phone held sideways is still a phone', () => {
    expect(isPhoneViewport(844, 390)).toBe(true);
  });

  it('counts a small tablet-ish window just under the breakpoint as a phone', () => {
    expect(isPhoneViewport(599, 900)).toBe(true);
  });

  it('draws the line at exactly the breakpoint: 600 px is not a phone', () => {
    expect(isPhoneViewport(600, 600)).toBe(false);
  });

  it('keeps tablets on the original sizing', () => {
    expect(isPhoneViewport(768, 1024)).toBe(false);
  });

  it('keeps desktop windows on the original sizing', () => {
    expect(isPhoneViewport(1280, 720)).toBe(false);
  });
});

describe('computePhoneLayout reference layouts (360x640)', () => {
  it('gives a 3-letter word full-size tiles in two lines and keeps the photo', () => {
    const r = computePhoneLayout({ ...PORTRAIT, letters: 3 });
    expect(r.slotSize).toBe(100);
    expect(r.slotRows).toBe(1);
    expect(r.slotsPerRow).toBe(3);
    expect(r.photoHeight).toBe(180);
    expect(r.tileSize).toBe(143);
    expect(r.tileLines).toEqual([1, 2]);
    expect(r.scatterHeight).toBeCloseTo(306);
    expect(r.areaWidth).toBeCloseTo(331.2);
    expect(r.buttonRight).toBe(82.4);
    // The vertical centring puts the 2-line block at y 6 (1 px of spare height
    // is split after the top-margin clamp), i.e. the block sits 2 px lower than
    // the 4 px flush-top variant.
    expectCell(r.cells, 0, 135.3, 6, '3 letters');
    expectCell(r.cells, 1, 18.6, 157, '3 letters');
    expectCell(r.cells, 2, 169.6, 157, '3 letters');
  });

  it('gives a 4-letter word big tiles by letting the photo give up height', () => {
    const r = computePhoneLayout({ ...PORTRAIT, letters: 4 });
    expect(r.slotSize).toBe(72);
    expect(r.slotRows).toBe(1);
    expect(r.slotsPerRow).toBe(4);
    expect(r.photoHeight).toBeCloseTo(97);
    expect(r.tileSize).toBe(131);
    expect(r.tileLines).toEqual([1, 2, 1]);
    expect(r.scatterHeight).toBeCloseTo(417);
    expectCell(r.cells, 0, 141.3, 4, '4 letters');
    expectCell(r.cells, 1, 30.6, 143, '4 letters');
    expectCell(r.cells, 2, 169.6, 143, '4 letters');
    expectCell(r.cells, 3, 100.1, 282, '4 letters');
  });

  it('gives a 6-letter word 116 px tiles in three pairs', () => {
    const r = computePhoneLayout({ ...PORTRAIT, letters: 6 });
    expect(r.slotSize).toBe(43);
    expect(r.slotRows).toBe(1);
    expect(r.slotsPerRow).toBe(6);
    expect(r.photoHeight).toBeCloseTo(171);
    expect(r.tileSize).toBe(116);
    expect(r.tileLines).toEqual([2, 2, 2]);
    expect(r.scatterHeight).toBeCloseTo(372);
    expectCell(r.cells, 0, 86.8, 4, '6 letters');
    expectCell(r.cells, 1, 210.8, 4, '6 letters');
    expectCell(r.cells, 2, 45.6, 128, '6 letters');
    expectCell(r.cells, 3, 169.6, 128, '6 letters');
    expectCell(r.cells, 4, 45.6, 252, '6 letters');
    expectCell(r.cells, 5, 169.6, 252, '6 letters');
  });

  it('wraps a 7-letter word onto two slot rows and shrinks tiles to 102 px', () => {
    const r = computePhoneLayout({ ...PORTRAIT, letters: 7 });
    expect(r.slotSize).toBe(72);
    expect(r.slotRows).toBe(2);
    expect(r.slotsPerRow).toBe(4);
    expect(r.photoHeight).toBeCloseTo(97.6);
    expect(r.tileSize).toBe(102);
    expect(r.tileLines).toEqual([2, 3, 2]);
    expect(r.scatterHeight).toBeCloseTo(330);
  });
});

describe('computePhoneLayout reference layouts (844x390, phone held sideways)', () => {
  it('lays a 4-letter word on one line beside the back button', () => {
    const r = computePhoneLayout({ ...SIDEWAYS, letters: 4 });
    expect(r.slotSize).toBe(71);
    expect(r.slotRows).toBe(1);
    expect(r.slotsPerRow).toBe(4);
    expect(r.photoHeight).toBeCloseTo(109.5);
    expect(r.tileSize).toBe(143);
    expect(r.tileLines).toEqual([4]);
    expect(r.scatterHeight).toBeCloseTo(151);
    expectCell(r.cells, 0, 163.45, 4, 'sideways 4 letters');
    expectCell(r.cells, 1, 314.45, 4, 'sideways 4 letters');
    expectCell(r.cells, 2, 465.45, 4, 'sideways 4 letters');
    expectCell(r.cells, 3, 616.45, 4, 'sideways 4 letters');
  });

  it('lays a 6-letter word on one line at 109 px', () => {
    const r = computePhoneLayout({ ...SIDEWAYS, letters: 6 });
    expect(r.slotSize).toBe(71);
    expect(r.slotRows).toBe(1);
    expect(r.photoHeight).toBeCloseTo(143.5);
    expect(r.tileSize).toBe(109);
    expect(r.tileLines).toEqual([6]);
    expect(r.scatterHeight).toBeCloseTo(117);
  });
});

describe('computePhoneLayout corner cases', () => {
  it('places a single letter on its own line', () => {
    const r = computePhoneLayout({ ...PORTRAIT, letters: 1 });
    expect(r.tileLines).toEqual([1]);
    expect(r.cells).toHaveLength(1);
  });

  it('never shrinks an already-tiny photo further', () => {
    const r = computePhoneLayout({ ...PORTRAIT, photoHeight: 60, letters: 6 });
    expect(r.photoHeight).toBe(60);
    expect(r.tileSize).toBeGreaterThanOrEqual(MIN_TILE);
    expect(Number.isInteger(r.tileSize)).toBe(true);
  });
});

describe('computePhoneLayout properties on every phone size', () => {
  // The same metrics formula the phone stage uses: everything scales with the
  // shorter screen edge.
  const metricsFor = (vmin) => ({
    stagePad: 0.04 * vmin,
    stageGap: 0.03 * vmin,
    bottomPad: 0.02 * vmin,
    bottomGap: 0.02 * vmin,
    slotGap: 0.04 * vmin,
    slotRowGap: 0.04 * vmin,
  });

  const VIEWPORTS = [
    [320, 480],
    [360, 640],
    [375, 667],
    [390, 844],
    [430, 932],
    [640, 360],
    [844, 390],
    [915, 412],
  ];

  for (const [width, height] of VIEWPORTS) {
    it(`keeps every word of 1-12 letters inside a tidy layout on ${width}x${height}`, () => {
      const photoCss = width <= 640 ? 180 : 220;
      const buttonRight = 120;

      for (let letters = 1; letters <= 12; letters += 1) {
        const r = computePhoneLayout({
          width,
          height,
          letters,
          letterSize: 110,
          slotSize: 120,
          photoHeight: photoCss,
          buttonRight,
          metrics: metricsFor(Math.min(width, height)),
        });
        const msg = `${width}x${height}, letters=${letters}`;

        // One cell per letter, and the lines account for every letter.
        expect(r.cells.length, `${msg} — one cell per letter`).toBe(letters);
        expect(
          r.tileLines.reduce((sum, count) => sum + count, 0),
          `${msg} — tile lines sum to the word`,
        ).toBe(letters);

        // The chosen tile size stays inside the allowed band.
        expect(r.tileSize, `${msg} — tile size at most the preferred size`).toBeLessThanOrEqual(
          Math.floor(110 * PHONE_SCALE),
        );
        expect(r.tileSize, `${msg} — tile size at least the minimum`).toBeGreaterThanOrEqual(MIN_TILE);

        // "The block really fits": the tile lines plus their gaps need no more
        // height than the letter area. The one exception is the pure fallback
        // (a 640x360 area with 12 letters is smaller than a single MIN_TILE
        // line): the maths then returns MIN_TILE per spec and overflows.
        const blockNeeded = r.tileLines.length * r.tileSize + (r.tileLines.length - 1) * TILE_GAP;
        const blockFits = r.scatterHeight + 1e-6 >= blockNeeded;
        expect(blockFits || r.tileSize === MIN_TILE, `${msg} — block fits`).toBe(true);

        if (blockFits) {
          // Every tile box lies inside the letter area.
          r.cells.forEach((c, i) => {
            expect(
              c.x >= -1e-6 && c.x + r.tileSize <= r.areaWidth + 1e-6,
              `${msg} — cell ${i} inside the area horizontally`,
            ).toBe(true);
            expect(
              c.y >= -1e-6 && c.y + r.tileSize <= r.scatterHeight + 1e-6,
              `${msg} — cell ${i} inside the area vertically`,
            ).toBe(true);
          });
        }

        // First-line cells keep clear of the back button.
        r.cells.forEach((c, i) => {
          if (c.y === r.cells[0].y) {
            expect(
              c.x,
              `${msg} — first-line cell ${i} clears the back button`,
            ).toBeGreaterThanOrEqual(buttonRight + AREA_MARGIN - 1e-6);
          }
        });

        // No two tile boxes overlap: same line keeps TILE_GAP horizontally,
        // different lines keep TILE_GAP vertically.
        for (let i = 0; i < r.cells.length; i += 1) {
          for (let j = i + 1; j < r.cells.length; j += 1) {
            const a = r.cells[i];
            const b = r.cells[j];
            if (a.y === b.y) {
              expect(
                Math.abs(a.x - b.x),
                `${msg} — tiles ${i} and ${j} keep their gap`,
              ).toBeGreaterThanOrEqual(r.tileSize + TILE_GAP - 1e-6);
            } else {
              expect(
                Math.abs(a.y - b.y),
                `${msg} — rows of tiles ${i} and ${j} keep their gap`,
              ).toBeGreaterThanOrEqual(r.tileSize + TILE_GAP - 1e-6);
            }
          }
        }

        // The photo only ever gives up height, and never below MIN_PHOTO.
        expect(r.photoHeight, `${msg} — photo at most its own height`).toBeLessThanOrEqual(photoCss + 1e-6);
        expect(r.photoHeight, `${msg} — photo at least its floor`).toBeGreaterThanOrEqual(
          Math.min(photoCss, MIN_PHOTO) - 1e-6,
        );

        // Slot sizing stays in band.
        expect(r.slotSize, `${msg} — slot at least the minimum`).toBeGreaterThanOrEqual(MIN_SLOT);
        expect(r.slotSize, `${msg} — slot at most the preferred size`).toBeLessThanOrEqual(156);

        // A two-row target row splits the word evenly.
        if (r.slotRows === 2) {
          expect(r.slotsPerRow, `${msg} — two rows split evenly`).toBe(Math.ceil(letters / 2));
        }

        // The slot row fits the area width. The MIN_SLOT clamp is allowed to
        // widen a two-row block on a very narrow screen (320 px with 11-12
        // letters) — the algorithm accepts that overflow by design.
        const slotCount = r.slotRows === 1 ? letters : r.slotsPerRow;
        const slotsWidth = slotCount * r.slotSize + (slotCount - 1) * metricsFor(Math.min(width, height)).slotGap;
        if (!(r.slotRows === 2 && r.slotSize === MIN_SLOT)) {
          expect(slotsWidth, `${msg} — slot row fits the width`).toBeLessThanOrEqual(r.areaWidth + 1e-6);
        }
      }
    });
  }
});

describe("computePhoneLayout with the letter area's CSS minimum height", () => {
  // .kata-scatter { min-height: 22vmin } in src/styles/kata.css: the letter
  // area never renders shorter than 22% of the shorter screen edge.
  // 667x375 is a short sideways screen as the stylesheet sizes it.
  const SMALL_SIDEWAYS = {
    width: 667,
    height: 375,
    letterSize: 110,
    slotSize: 120,
    photoHeight: 220,
    buttonRight: 71.25,
    metrics: { stagePad: 15, stageGap: 11.25, bottomPad: 7.5, bottomGap: 7.5, slotGap: 15, slotRowGap: 15 },
  };
  const MIN_AREA = 0.22 * 375; // 82.5

  it('sizes the letter area by the letters alone when no minimum is given', () => {
    const r = computePhoneLayout({ ...SMALL_SIDEWAYS, letters: 7 });
    expect(r.tileSize).toBe(72);
    expect(r.tileLines).toEqual([7]);
    expect(r.scatterHeight).toBe(80);
    expect(r.photoHeight).toBeCloseTo(169.75, 5);
  });

  it('gives the area its minimum by taking the difference from the photo', () => {
    const r = computePhoneLayout({ ...SMALL_SIDEWAYS, letters: 7, minScatterHeight: MIN_AREA });
    expect(r.scatterHeight).toBeCloseTo(82.5, 5);
    expect(r.photoHeight).toBeCloseTo(167.25, 5);
    expect(r.tileSize).toBe(72);
    expect(r.tileLines).toEqual([7]);
  });

  it('keeps the whole column inside the screen height', () => {
    const r = computePhoneLayout({ ...SMALL_SIDEWAYS, letters: 7, minScatterHeight: MIN_AREA });
    const m = SMALL_SIDEWAYS.metrics;
    const slotRowHeight = r.slotRows === 1 ? r.slotSize : 2 * r.slotSize + m.slotRowGap;
    const innerHeight = SMALL_SIDEWAYS.height - 2 * m.stagePad;
    expect(
      slotRowHeight + m.bottomPad + m.bottomGap + m.stageGap + r.scatterHeight + r.photoHeight,
    ).toBeLessThanOrEqual(innerHeight + 1e-6);
  });

  it('never takes the photo below its floor, even for a tall minimum', () => {
    const r = computePhoneLayout({ ...SMALL_SIDEWAYS, letters: 7, photoHeight: 100, minScatterHeight: 160 });
    expect(r.photoHeight).toBeGreaterThanOrEqual(Math.min(100, MIN_PHOTO) - 1e-6);
    expect(r.scatterHeight).toBeGreaterThanOrEqual(160 - 1e-6);
  });
});

describe('computePhoneLayout keeps the column on screen on every phone size', () => {
  const metricsFor = (vmin) => ({
    stagePad: 0.04 * vmin,
    stageGap: 0.03 * vmin,
    bottomPad: 0.02 * vmin,
    bottomGap: 0.02 * vmin,
    slotGap: 0.04 * vmin,
    slotRowGap: 0.04 * vmin,
  });
  // A realistic "‹ Menu" button: about 75 px wide up to 640 px, 99 px beyond.
  const buttonRightFor = (width, vmin) => (width <= 640 ? 75 : 99) - 0.01 * vmin;

  const VIEWPORTS = [
    [320, 480],
    [360, 640],
    [375, 667],
    [390, 844],
    [430, 932],
    [640, 360],
    [667, 375],
    [844, 390],
    [960, 540],
  ];

  for (const [width, height] of VIEWPORTS) {
    it(`keeps the target row, the letters and the photo inside ${width}x${height} for 1-12 letter words`, () => {
      const vmin = Math.min(width, height);
      const metrics = metricsFor(vmin);
      const minScatterHeight = 0.22 * vmin;

      for (let letters = 1; letters <= 12; letters += 1) {
        const r = computePhoneLayout({
          width,
          height,
          letters,
          letterSize: 110,
          slotSize: 120,
          photoHeight: width <= 640 ? 180 : 220,
          buttonRight: buttonRightFor(width, vmin),
          metrics,
          minScatterHeight,
        });
        const msg = `${width}x${height}, letters=${letters}`;
        const slotRowHeight = r.slotRows === 1 ? r.slotSize : 2 * r.slotSize + metrics.slotRowGap;
        const innerHeight = height - 2 * metrics.stagePad;

        expect(r.scatterHeight, `${msg} — letter area at least its minimum`).toBeGreaterThanOrEqual(minScatterHeight - 1e-6);
        expect(
          slotRowHeight + metrics.bottomPad + metrics.bottomGap + metrics.stageGap + r.scatterHeight + r.photoHeight,
          `${msg} — column fits the screen`,
        ).toBeLessThanOrEqual(innerHeight + 1e-6);
      }
    });
  }
});
