import { describe, it, expect } from 'vitest';
import { buildSlots, scatterLetters, findSnapSlot, tileAtPoint, distance } from '@/kata-game/slots.js';

describe('buildSlots', () => {
  it('builds one slot per letter in order', () => {
    const slots = buildSlots('are');
    expect(slots).toEqual([
      { index: 0, letter: 'a' },
      { index: 1, letter: 'r' },
      { index: 2, letter: 'e' },
    ]);
  });

  it('keeps duplicate letters as distinct slots distinguished by position', () => {
    const slots = buildSlots('mama');
    expect(slots.map((s) => s.letter)).toEqual(['m', 'a', 'm', 'a']);
    expect(slots.map((s) => s.index)).toEqual([0, 1, 2, 3]);
  });

  it('lowercases the word', () => {
    expect(buildSlots('MAMA').map((s) => s.letter)).toEqual(['m', 'a', 'm', 'a']);
  });

  it('handles an empty word', () => {
    expect(buildSlots('')).toEqual([]);
  });
});

describe('scatterLetters', () => {
  it('produces one position per letter', () => {
    const rng = () => 0.5;
    const area = { width: 600, height: 400 };
    const positions = scatterLetters('are', area, 90, rng);
    expect(positions).toHaveLength(3);
  });

  it('keeps positions within the bounded area', () => {
    const rng = () => 0.9;
    const area = { width: 500, height: 300 };
    const positions = scatterLetters('kucing', area, 90, rng);
    positions.forEach((p) => {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(area.width);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(area.height);
    });
  });

  it('returns positions in tile order', () => {
    const rng = () => 0.3;
    const area = { width: 600, height: 400 };
    const positions = scatterLetters('bola', area, 90, rng);
    expect(positions).toHaveLength(4);
    positions.forEach((p) => {
      expect(p).toHaveProperty('x');
      expect(p).toHaveProperty('y');
    });
  });

  it('never fully overlaps tiles, even for long words in a short area', () => {
    // The photo layout gives the scatter area a short vertical range; a long
    // word must still scatter with every tile staying inside the area and its
    // center never covered by another tile's box (distance >= tileSize/2), so
    // no letter is ever hidden behind another.
    const area = { width: 900, height: 334 };
    const tileSize = 110;
    for (let trial = 0; trial < 500; trial++) {
      const positions = scatterLetters('kucing', area, tileSize, Math.random);
      positions.forEach((p) => {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(area.width);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(area.height);
      });
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          expect(distance(positions[i], positions[j])).toBeGreaterThanOrEqual(tileSize / 2);
        }
      }
    }
  });

  it('grid-first mode keeps every tile inside a tight area without overlap', () => {
    // A phone-sized scatter area above the photo: 6 letters must stay inside
    // the bounds and stay tappable (no overlap).
    const area = { width: 359, height: 433 };
    const tileSize = 118;
    for (let trial = 0; trial < 50; trial++) {
      const positions = scatterLetters('pisang', area, tileSize, Math.random, { gridFirst: true });
      positions.forEach((p) => {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(area.width);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(area.height);
      });
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          expect(distance(positions[i], positions[j])).toBeGreaterThanOrEqual(tileSize);
        }
      }
    }
  });

  it('returns positions in shuffled tile order in grid-first mode', () => {
    const rng = () => 0.5;
    const area = { width: 360, height: 440 };
    const positions = scatterLetters('bola', area, 110, rng, { gridFirst: true });
    expect(positions).toHaveLength(4);
    positions.forEach((p) => {
      expect(p).toHaveProperty('x');
      expect(p).toHaveProperty('y');
    });
  });
});

describe('findSnapSlot', () => {
  const slots = [
    { index: 0, letter: 'm', center: { x: 100, y: 100 }, filled: false },
    { index: 1, letter: 'a', center: { x: 200, y: 100 }, filled: false },
    { index: 2, letter: 'm', center: { x: 300, y: 100 }, filled: false },
    { index: 3, letter: 'a', center: { x: 400, y: 100 }, filled: false },
  ];

  it('snaps to the nearest unfilled matching slot within the snap distance', () => {
    // 'm' tile near slot 2 (x=300) — closer than slot 0 (x=100).
    const result = findSnapSlot('m', { x: 290, y: 100 }, slots, 60);
    expect(result).toBe(2);
  });

  it('handles duplicate letters by nearest unfilled position', () => {
    // 'a' tile near slot 1 (x=200).
    expect(findSnapSlot('a', { x: 210, y: 100 }, slots, 60)).toBe(1);
  });

  it('returns null when no matching slot is within snap distance', () => {
    expect(findSnapSlot('m', { x: 500, y: 100 }, slots, 60)).toBeNull();
  });

  it('returns null for a letter that does not appear in any slot', () => {
    expect(findSnapSlot('z', { x: 100, y: 100 }, slots, 60)).toBeNull();
  });

  it('skips already-filled slots', () => {
    const filledSlots = slots.map((s) => (s.index === 2 ? { ...s, filled: true } : s));
    // 'm' near slot 0 (x=100) snaps to slot 0; slot 2 (x=300) is filled and skipped.
    expect(findSnapSlot('m', { x: 110, y: 100 }, filledSlots, 60)).toBe(0);
  });
});

describe('distance', () => {
  it('computes Euclidean distance', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});

describe('tileAtPoint', () => {
  const boxes = [
    { left: 10, top: 10, right: 50, bottom: 50 },
    { left: 60, top: 10, right: 100, bottom: 50 },
  ];

  it('returns the index of the box that contains the point', () => {
    expect(tileAtPoint({ x: 30, y: 30 }, boxes)).toBe(0);
    expect(tileAtPoint({ x: 80, y: 30 }, boxes)).toBe(1);
  });

  it('returns -1 when no box contains the point and no margin is given', () => {
    // (55, 30) falls in the gap between the two boxes.
    expect(tileAtPoint({ x: 55, y: 30 }, boxes)).toBe(-1);
  });

  it('counts a point just outside a box when a margin covers it', () => {
    // (55, 30) is 5px from both boxes' real edges: margin 6 reaches it,
    // margin 4 does not.
    expect(tileAtPoint({ x: 55, y: 30 }, boxes, 6)).toBe(0);
    expect(tileAtPoint({ x: 55, y: 30 }, boxes, 4)).toBe(-1);
  });

  it('when two grown boxes overlap, the box whose real edge is nearer wins', () => {
    expect(tileAtPoint({ x: 54, y: 30 }, boxes, 8)).toBe(0);
    expect(tileAtPoint({ x: 56, y: 30 }, boxes, 8)).toBe(1);
  });

  it('a perfect tie picks the first box', () => {
    // (55, 30) is exactly 5px from both real edges with margin 5.
    expect(tileAtPoint({ x: 55, y: 30 }, boxes, 5)).toBe(0);
  });

  it('returns -1 for an empty box list', () => {
    expect(tileAtPoint({ x: 30, y: 30 }, [])).toBe(-1);
  });

  it('a point exactly on a box edge counts as inside', () => {
    expect(tileAtPoint({ x: 50, y: 30 }, boxes)).toBe(0);
  });
});

describe('scatterLetters with opts.cells', () => {
  const cells = [
    { x: 10, y: 10 },
    { x: 120, y: 10 },
    { x: 230, y: 10 },
  ];

  it('returns one position per letter, all taken from the given cells', () => {
    const positions = scatterLetters('abc', { width: 300, height: 300 }, 100, () => 0.5, { cells });
    expect(positions).toHaveLength(3);
    positions.forEach((p) => {
      expect(cells).toContain(p);
    });
    // None of the cells is missing: the positions are exactly the cells.
    expect([...positions].sort((a, b) => a.x - b.x)).toEqual(cells);
  });

  it('shuffles the letters into the cells instead of keeping letter order', () => {
    // With rng always 0, shuffledIndices(3) returns [1, 2, 0], so tile 0
    // lands in cells[2], tile 1 in cells[0], tile 2 in cells[1].
    const rng = () => 0;
    const positions = scatterLetters('abc', { width: 300, height: 300 }, 100, rng, { cells });
    expect(positions).toEqual([cells[2], cells[0], cells[1]]);
  });

  it('works for a 1-letter word', () => {
    const rng = () => 0;
    const positions = scatterLetters('a', { width: 300, height: 300 }, 100, rng, { cells });
    expect(positions).toEqual([cells[0]]);
  });
});