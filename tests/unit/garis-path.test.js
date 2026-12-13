import { describe, it, expect } from 'vitest';
import {
  ROAD_SHAPES, makeRoad, buildRoad, reverseRoad, nearestOnRoad, pointOnRoad, roadPath,
} from '../../src/garis-game/path.js';

const PORTRAIT = { x: 0, y: 0, width: 390, height: 844 };  // a phone held upright
const LANDSCAPE = { x: 0, y: 0, width: 667, height: 375 }; // a phone held sideways

// Every point of the road lies inside the box.
function expectInside(box, road) {
  for (const [x, y] of road.points) {
    expect(x).toBeGreaterThanOrEqual(box.x);
    expect(x).toBeLessThanOrEqual(box.x + box.width);
    expect(y).toBeGreaterThanOrEqual(box.y);
    expect(y).toBeLessThanOrEqual(box.y + box.height);
  }
}

describe('ROAD_SHAPES', () => {
  it('knows the seven roads', () => {
    expect(Object.keys(ROAD_SHAPES))
      .toEqual(['turun', 'samping', 'zigzag', 'gelombang', 'lingkaran', 'lekuk', 'ular']);
  });

  it('builds every road inside a portrait and a landscape box', () => {
    for (const kind of Object.keys(ROAD_SHAPES)) {
      expectInside(PORTRAIT, buildRoad(kind, PORTRAIT));
      expectInside(LANDSCAPE, buildRoad(kind, LANDSCAPE));
    }
  });
});

describe('makeRoad', () => {
  it('measures the polyline and counts distance from the start', () => {
    const road = makeRoad([[0, 0], [3, 4], [3, 10], [0, 10]]);
    expect(road.length).toBe(14); // 5 + 6 + 3
    expect(road.cum[0]).toBe(0);
    expect(road.cum).toEqual([0, 5, 11, 14]); // one entry per point
  });

  it('keeps the closed flag', () => {
    expect(makeRoad([[0, 0], [10, 0]]).closed).toBe(false);
    expect(makeRoad([[0, 0], [10, 0]], { closed: true }).closed).toBe(true);
  });
});

describe('buildRoad', () => {
  it('runs turun from the top middle to the bottom middle', () => {
    const road = buildRoad('turun', PORTRAIT);
    expect(road.points[0]).toEqual([195, 0]);
    expect(road.points[road.points.length - 1]).toEqual([195, 844]);
  });

  it('runs samping from the left to the right', () => {
    const road = buildRoad('samping', PORTRAIT);
    expect(road.points[0]).toEqual([0, 422]);
    expect(road.points[road.points.length - 1]).toEqual([390, 422]);
  });

  it('answers null for an unknown kind', () => {
    expect(buildRoad('tidak-ada', PORTRAIT)).toBeNull();
  });

  it('turns the turning roads a quarter turn on a wide screen', () => {
    const portrait = buildRoad('zigzag', PORTRAIT);
    const landscape = buildRoad('zigzag', LANDSCAPE);
    const norm = (road, box) => road.points.map(([x, y]) => [(x - box.x) / box.width, (y - box.y) / box.height]);
    const p = norm(portrait, PORTRAIT);
    const l = norm(landscape, LANDSCAPE);
    expect(l).toHaveLength(p.length);
    l.forEach(([x, y], i) => {
      expect(x, `point ${i} x is the portrait y`).toBeCloseTo(p[i][1]);
      expect(y, `point ${i} y is the portrait x`).toBeCloseTo(p[i][0]);
    });
    // and so the road now runs along the long side, left to right
    expect(l[0][0]).toBeLessThan(0.2);
    expect(l[l.length - 1][0]).toBeGreaterThan(0.8);
  });

  it('keeps the circle round and closed on a wide screen', () => {
    const road = buildRoad('lingkaran', LANDSCAPE);
    const xs = road.points.map(([x]) => x);
    const ys = road.points.map(([, y]) => y);
    const side = Math.min(LANDSCAPE.width, LANDSCAPE.height); // 375
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(side);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(side);
    expect(Math.min(...xs)).toBeCloseTo((LANDSCAPE.width - side) / 2); // centred sideways
    expect(Math.min(...ys)).toBeCloseTo(0); // centred vertically
    expect(road.closed).toBe(true);
    expect(road.points[road.points.length - 1]).toEqual(road.points[0]);
  });
});

describe('reverseRoad', () => {
  it('walks the same road the other way', () => {
    const road = buildRoad('zigzag', PORTRAIT);
    const back = reverseRoad(road);
    expect(back.points).toEqual([...road.points].reverse());
    expect(back.length).toBeCloseTo(road.length, 6);
    expect(back.closed).toBe(false);
  });

  it('keeps a closed road closed', () => {
    const circle = buildRoad('lingkaran', PORTRAIT);
    expect(reverseRoad(circle).closed).toBe(true);
  });
});

describe('nearestOnRoad', () => {
  it('finds a finger on the middle of a segment', () => {
    const road = buildRoad('zigzag', PORTRAIT);
    const [ax, ay] = road.points[1];
    const [bx, by] = road.points[2];
    const near = nearestOnRoad(road, (ax + bx) / 2, (ay + by) / 2);
    expect(near.dist).toBeCloseTo(0, 6);
    expect(near.along).toBeCloseTo((road.cum[1] + road.cum[2]) / 2, 6);
  });

  it('measures the sideways distance to the road', () => {
    const road = buildRoad('turun', PORTRAIT);
    const near = nearestOnRoad(road, 245, 422);
    expect(near.dist).toBeCloseTo(50, 6);
    expect(near.along).toBeCloseTo(422, 6);
  });

  it('counts a touch on the start of a closed road as the start, not the end', () => {
    const circle = buildRoad('lingkaran', PORTRAIT);
    const [x, y] = circle.points[0];
    const near = nearestOnRoad(circle, x, y);
    expect(near.dist).toBe(0);
    expect(near.along).toBe(0);
  });
});

describe('pointOnRoad', () => {
  it('sits on the first point at 0 and on the last at the full length', () => {
    const road = buildRoad('turun', PORTRAIT);
    expect(pointOnRoad(road, 0)).toMatchObject({ x: 195, y: 0 });
    expect(pointOnRoad(road, road.length)).toMatchObject({ x: 195, y: 844 });
  });

  it('faces the way the road runs there', () => {
    expect(pointOnRoad(buildRoad('turun', PORTRAIT), 100).angle).toBeCloseTo(90);
    expect(pointOnRoad(buildRoad('samping', PORTRAIT), 100).angle).toBeCloseTo(0);
  });

  it('clamps positions outside the road', () => {
    const road = buildRoad('turun', PORTRAIT);
    expect(pointOnRoad(road, -50)).toMatchObject({ x: 195, y: 0 });
    expect(pointOnRoad(road, 99999)).toMatchObject({ x: 195, y: 844 });
  });
});

describe('roadPath', () => {
  it('draws an M-L path with one-decimal coordinates', () => {
    expect(roadPath(makeRoad([[1.26, 2.44], [3, 4]]))).toBe('M1.3 2.4 L3 4');
    expect(roadPath(buildRoad('turun', PORTRAIT))).toBe('M195 0 L195 844');
  });

  it('closes a closed road with Z', () => {
    expect(roadPath(makeRoad([[0, 0], [5, 5]], { closed: true }))).toBe('M0 0 L5 5 Z');
    expect(roadPath(buildRoad('lingkaran', PORTRAIT))).toMatch(/ Z$/);
    expect(roadPath(buildRoad('turun', PORTRAIT))).not.toMatch(/ Z$/);
  });
});
