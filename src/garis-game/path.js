// Road maths for TariQ Garis — pure geometry, no DOM: the shapes of the roads
// and how a point on the screen maps onto one. A road is a polyline of pixel
// points from the car's start to the house, and every point knows how far
// down the road it lies.

const SAMPLES = 72; // points a curved road is made of

// The roads as points in a 1 x 1 box (x to the right, y down), start first.
//   turn   on a screen held sideways the shape is turned a quarter turn, so
//          the road runs along the long side of the screen
//   even   the shape keeps its proportions (a circle stays round) and only
//          grows or shrinks to fit; the other roads stretch to fill the room
//   closed the road ends where it began
export const ROAD_SHAPES = {
  turun: { points: [[0.5, 0], [0.5, 1]] },
  samping: { points: [[0, 0.5], [1, 0.5]] },
  zigzag: {
    turn: true,
    points: [[0.18, 0.06], [0.82, 0.28], [0.18, 0.5], [0.82, 0.72], [0.18, 0.94]],
  },
  // A wave: two and a half swings from the top to the bottom.
  gelombang: { turn: true, points: samples((t) => [0.5 + 0.3 * Math.sin(Math.PI * 5 * t), t]) },
  // A circle from the top, clockwise.
  lingkaran: {
    even: true,
    closed: true,
    points: samples((t) => [0.5 + 0.5 * Math.sin(Math.PI * 2 * t), 0.5 - 0.5 * Math.cos(Math.PI * 2 * t)]),
  },
  // One long bend (an S) from the top to the bottom.
  lekuk: { turn: true, points: samples((t) => [0.5 - 0.32 * Math.sin(Math.PI * 2 * t), t]) },
  // A switchback: right, down, left, down, right, down, left.
  ular: {
    turn: true,
    points: [[0.08, 0.06], [0.92, 0.06], [0.92, 0.28], [0.08, 0.28], [0.08, 0.5], [0.92, 0.5], [0.92, 0.72], [0.08, 0.72], [0.08, 0.94]],
  },
};

function samples(curve) {
  const points = [];
  for (let i = 0; i <= SAMPLES; i += 1) points.push(curve(i / SAMPLES));
  return points;
}

// A road ready to be driven: its pixel points, and `cum[i]` the distance
// along the road up to point i (so cum[last] is its length).
export function makeRoad(points, { closed = false } = {}) {
  const cum = [0];
  for (let i = 1; i < points.length; i += 1) {
    cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return { points, closed, cum, length: cum[cum.length - 1] };
}

// The road `kind` laid out inside `box` ({ x, y, width, height }, in pixels
// of the play area). Null for an unknown kind.
export function buildRoad(kind, box) {
  const shape = ROAD_SHAPES[kind];
  if (!shape) return null;
  let unit = shape.points;
  if (shape.turn && box.width > box.height) unit = unit.map(([x, y]) => [y, x]);
  let { x, y } = box;
  let sx = box.width;
  let sy = box.height;
  if (shape.even) {
    const side = Math.min(box.width, box.height);
    sx = side;
    sy = side;
    x += (box.width - side) / 2;
    y += (box.height - side) / 2;
  }
  const points = unit.map(([px, py]) => [x + px * sx, y + py * sy]);
  // A closed road ends exactly where it began, so a touch on that point is
  // never mistaken for the end of a lap.
  if (shape.closed) points[points.length - 1] = [...points[0]];
  return makeRoad(points, { closed: Boolean(shape.closed) });
}

// The same road driven the other way round (start and end swapped).
export function reverseRoad(road) {
  return makeRoad([...road.points].reverse(), { closed: road.closed });
}

// Of all the points on the road, the one nearest to (x, y): how far away it
// is (dist) and how far along the road it lies (along), both in pixels.
export function nearestOnRoad(road, x, y) {
  let best = { dist: Infinity, along: 0 };
  const pts = road.points;
  for (let i = 1; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1];
    const dx = pts[i][0] - ax;
    const dy = pts[i][1] - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    const dist = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    // On a tie the point nearer the start wins (the start of a closed road).
    if (dist < best.dist - 1e-9) best = { dist, along: road.cum[i - 1] + Math.sqrt(len2) * t };
  }
  return best;
}

// The point `along` pixels down the road, and the direction the road runs
// there (angle in degrees: 0 to the right, 90 down).
export function pointOnRoad(road, along) {
  const d = Math.min(road.length, Math.max(0, along));
  const pts = road.points;
  let i = 1;
  while (i < pts.length - 1 && road.cum[i] < d) i += 1;
  const [ax, ay] = pts[i - 1];
  const [bx, by] = pts[i];
  const seg = road.cum[i] - road.cum[i - 1];
  const t = seg > 0 ? (d - road.cum[i - 1]) / seg : 0;
  return {
    x: ax + (bx - ax) * t,
    y: ay + (by - ay) * t,
    angle: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI,
  };
}

// The road as an SVG path data string ("M x y L x y …"), for the renderer.
export function roadPath(road) {
  const n = (v) => Math.round(v * 10) / 10;
  const d = road.points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join(' ');
  return road.closed ? `${d} Z` : d;
}
