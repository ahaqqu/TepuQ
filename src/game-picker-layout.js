// Game Picker button sizing — pure maths, no DOM. See ADR 0011.
// The picker shows one square button per game. With eight of them a fixed
// size (34vmin) no longer fits on every phone, tablet and desktop, and no
// stylesheet formula can say "the largest square that fits". This works it
// out instead: for every number of buttons per row, the biggest square that
// fits both the width and the height; the arrangement with the largest
// square wins. Below PICKER_MIN_BUTTON the grid scrolls rather than
// shrinking.

// px — the smallest picker button a small finger can still tap. When the
// buttons cannot all fit at this size, the grid scrolls instead of shrinking.
export const PICKER_MIN_BUTTON = 60;

//   count        number of visible buttons
//   availWidth   inner width available to the button grid
//   availHeight  inner height available to the button grid
//   columnGap    horizontal gap between two buttons
//   rowGap       vertical gap between two rows of buttons
//   rowExtra     height every row needs in addition to the button itself
//                (for example a bottom margin on the buttons)
//   maxSize      the square is never bigger than this (the stylesheet default)
//   minSize      the square is never smaller than this unless the width itself is narrower
// Returns { size, perRow, rows }: the square size in px, how many buttons go
// on a full row, and how many rows that makes. The result also carries
// `overflows: true` when the buttons only fit by scrolling.
export function fitPickerButtonSize({ count, availWidth, availHeight, columnGap, rowGap, rowExtra, maxSize, minSize = 1 }) {
  const n = Math.max(1, count);
  let best = null;
  let bestRagged = 0;
  // From the widest row down to one column.
  for (let perRow = n; perRow >= 1; perRow -= 1) {
    const rows = Math.ceil(n / perRow);
    const widest = Math.min(n, perRow);
    const byWidth = (availWidth - (widest - 1) * columnGap) / widest;
    const byHeight = (availHeight - (rows - 1) * rowGap) / rows - rowExtra;
    const size = Math.floor(Math.min(maxSize, byWidth, byHeight));
    // How many places the last row leaves empty (0 when every row is full).
    const ragged = perRow - (n - (rows - 1) * perRow);
    // The biggest button wins. On a tie the fullest rows win, so the menu
    // looks even (4 + 3 beats 5 + 2, and one full row beats both). If that
    // ties too, the wider arrangement is kept because it was seen first.
    if (!best || size > best.size || (size === best.size && ragged < bestRagged)) {
      best = { size, perRow, rows };
      bestRagged = ragged;
    }
  }
  if (best.size >= minSize) return best;
  // No arrangement reaches the floor: keep every button at least minSize and
  // use the widest row that still fits the width, so the fewest rows have to
  // scroll. The caller scrolls the grid when it sees `overflows`.
  const floor = Math.max(1, Math.min(Math.floor(minSize), Math.floor(availWidth)));
  let perRow = 1;
  while (perRow < n && (perRow + 1) * floor + perRow * columnGap <= availWidth) perRow += 1;
  return { size: floor, perRow, rows: Math.ceil(n / perRow), overflows: true };
}
