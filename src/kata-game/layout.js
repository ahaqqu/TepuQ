// Phone layout for TariQ Kata — pure maths, no DOM. See ADR 0010.
// On phones the scattered letter tiles came out tiny, so this module works out
// how big they can actually be: the slot row stays one row while it can, the
// photo gives up height only when the letters need it, and the letters sit in
// centred lines that keep clear of the "‹ Menu" button.

export const PHONE_BREAKPOINT = 600; // px on the shorter screen edge: below it this layout is used
export const PHONE_SCALE = 1.3;      // phone scale of the parent's base letter/slot sizes
export const TILE_GAP = 8;           // px between letter tiles laid out in lines
export const AREA_MARGIN = 4;        // px kept free around the tile lines
export const MIN_TILE = 48;          // px, the smallest letter tile the scan accepts
export const MIN_SLOT = 36;          // px, the target row stays one row while a slot is at least this big
export const SLOT_HEIGHT_SHARE = 0.2; // a target row never takes more of the stage height than this
export const MIN_PHOTO = 96;         // px, the photo never shrinks below this

// True on phones held either way (the shorter screen edge is under
// PHONE_BREAKPOINT px); tablets and desktops keep the original sizing.
// This breakpoint is deliberately not the stylesheet's phone media query
// (max-width: 640px): a 667x375 phone held sideways is a phone here and not
// there. That is harmless — the renderer reads the real computed CSS lengths
// (readLayoutMetrics in renderer.js), so the maths always matches the CSS.
export function isPhoneViewport(width, height) {
  return Math.min(width, height) < PHONE_BREAKPOINT;
}

// Size everything for one word on a phone. All lengths are CSS px.
//   width, height      viewport size
//   letters            number of letters in the word
//   letterSize, slotSize   the parent's base sizes (Kata settings)
//   photoHeight        the photo's CSS height
//   buttonRight        x distance from the left edge of the stage's inner box
//                      to the right edge of the "‹ Menu" button
//   metrics            { stagePad, stageGap, bottomPad, bottomGap, slotGap, slotRowGap }
//   minScatterHeight   the letter area's CSS min-height (optional, default 0).
//                      The stylesheet never lets the area get shorter, so the
//                      photo gives up height to make room for it.
export function computePhoneLayout({ width, height, letters, letterSize, slotSize, photoHeight, buttonRight, metrics, minScatterHeight = 0 }) {
  const n = Math.max(1, letters);
  const W = width - 2 * metrics.stagePad;
  const H = height - 2 * metrics.stagePad;
  const preferredTile = letterSize * PHONE_SCALE;
  const preferredSlot = slotSize * PHONE_SCALE;

  // Tiles per line for tile size t. The first line starts right of the back
  // button; every later line may use the full inner width.
  const linesFor = (t) => {
    const first = Math.max(1, Math.floor((W - AREA_MARGIN - (buttonRight + AREA_MARGIN) + TILE_GAP) / (t + TILE_GAP)));
    const rest = Math.max(1, Math.floor((W - 2 * AREA_MARGIN + TILE_GAP) / (t + TILE_GAP)));
    if (n <= first) return [n];
    const lines = [first];
    let left = n - first;
    while (left > 0) {
      const take = Math.min(rest, left);
      lines.push(take);
      left -= take;
    }
    return lines;
  };
  // Height of the tile lines plus their top and bottom margins.
  const linesHeight = (lines, t) => lines.length * t + (lines.length - 1) * TILE_GAP + 2 * AREA_MARGIN;
  // The biggest tile size whose lines fit the given scatter height; MIN_TILE
  // when not even the smallest tile fits.
  const largestTile = (scatterHeight) => {
    for (let t = Math.floor(preferredTile); t >= MIN_TILE; t -= 1) {
      if (linesHeight(linesFor(t), t) <= scatterHeight + 1e-6) return t;
    }
    return MIN_TILE;
  };

  // 1. The target row: one row while every slot keeps MIN_SLOT px, else two rows.
  let slotRows = 1;
  let slotsPerRow = n;
  slotSize = Math.min(preferredSlot, Math.floor((W - (n - 1) * metrics.slotGap) / n));
  if (slotSize < MIN_SLOT) {
    slotRows = 2;
    slotsPerRow = Math.ceil(n / 2);
    slotSize = Math.min(preferredSlot, Math.floor((W - (slotsPerRow - 1) * metrics.slotGap) / slotsPerRow));
  }
  // A short screen (a phone held sideways) keeps the row to a fifth of the height.
  slotSize = Math.max(MIN_SLOT, Math.min(slotSize, Math.floor(SLOT_HEIGHT_SHARE * H)));
  const slotRowHeight = slotRows === 1 ? slotSize : 2 * slotSize + metrics.slotRowGap;

  // 2. Everything except the photo has a fixed height; the letters get the rest.
  const fixedHeight = slotRowHeight + metrics.bottomPad + metrics.bottomGap + metrics.stageGap;
  const scatterHeightFor = (photo) => H - fixedHeight - photo;

  // 3. Letters: as big as the letter area allows, up to the preferred size. When
  //    they would have to shrink, the photo gives up height first (never below
  //    MIN_PHOTO, never more than it has) — only as much as the letters need.
  const smallestPhoto = Math.min(photoHeight, MIN_PHOTO);
  let photo = photoHeight;
  let tileSize = largestTile(scatterHeightFor(photo));
  if (tileSize < Math.floor(preferredTile)) {
    const best = largestTile(scatterHeightFor(smallestPhoto));
    const needed = linesHeight(linesFor(best), best);
    photo = Math.max(smallestPhoto, Math.min(photoHeight, photoHeight - (needed - scatterHeightFor(photoHeight))));
    tileSize = largestTile(scatterHeightFor(photo));
  }
  // The stylesheet never lets the letter area render shorter than its CSS
  // min-height. When the maths leaves it less room than that, the photo gives
  // up the difference (never below MIN_PHOTO) so the target row stays on
  // screen, and the letters — which only gained room — are sized again.
  if (minScatterHeight > scatterHeightFor(photo)) {
    photo = Math.max(smallestPhoto, Math.min(photo, H - fixedHeight - minScatterHeight));
    tileSize = largestTile(scatterHeightFor(photo));
  }
  const tileLines = linesFor(tileSize);
  // The height the letter area really renders with: never under the CSS floor.
  const scatterHeight = Math.max(scatterHeightFor(photo), minScatterHeight);

  // 4. Cell positions: every line centred in its span, the block centred vertically
  //    when the area has spare height (otherwise flush with the top margin).
  const blockHeight = linesHeight(tileLines, tileSize) - 2 * AREA_MARGIN;
  const top = Math.max(AREA_MARGIN, (scatterHeight - blockHeight) / 2);
  const cells = [];
  tileLines.forEach((count, row) => {
    const spanLeft = row === 0 ? buttonRight + AREA_MARGIN : AREA_MARGIN;
    const spanWidth = W - AREA_MARGIN - spanLeft;
    const lineWidth = count * tileSize + (count - 1) * TILE_GAP;
    const x0 = spanLeft + Math.max(0, (spanWidth - lineWidth) / 2);
    for (let i = 0; i < count; i += 1) {
      cells.push({ x: x0 + i * (tileSize + TILE_GAP), y: top + row * (tileSize + TILE_GAP) });
    }
  });

  return {
    slotSize,
    slotRows,
    slotsPerRow,
    photoHeight: photo,
    tileSize,
    tileLines,
    scatterHeight,
    areaWidth: W,
    buttonRight,
    cells,
  };
}
