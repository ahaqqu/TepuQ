// Layout for TariQ Bentuk — pure maths, no DOM. See ADR 0023.
// A board is one row of silhouette holes, a tray one row of the same number
// of chunky pieces: piece = hole = one square cell. This module works out how
// big that cell can be on the screen at hand — the hole row stacked above the
// tray row (portrait), or beside it (landscape) — whichever shows the bigger
// pieces, always starting below the "‹ Menu" and 🔊 buttons.

export const TOP_RESERVED = 90; // px kept clear below the stage top for the back/replay buttons
export const MIN_CELL = 64;     // px, the smallest piece a toddler finger still grabs
export const MAX_CELL = 160;    // px, the biggest a piece grows on a large screen
export const MIN_GAP = 12;      // px between cells, grown to ~2% of the shorter side

// The board row may take this share of the inner height, the tray row this
// share — in either mode (a side-by-side row is just as tall as a stacked one).
const BOARD_ROW_SHARE = 0.52;
const TRAY_ROW_SHARE = 0.35;
// In side-by-side mode the board row lives in this share of the width and the
// tray row in the rest.
const BOARD_WIDTH_SHARE = 0.55;
const TRAY_WIDTH_SHARE = 0.38;

// The gap between cells: at least MIN_GAP, else 2% of the shorter side.
export function gapFor(areaW, areaH) {
  return Math.max(MIN_GAP, Math.round(0.02 * Math.min(areaW, areaH)));
}

// Lay `count` holes above (or beside) `count` pieces inside one play area.
// All values are CSS px inside that area (its top-left corner is the origin);
// the board row starts at y = TOP_RESERVED, so nothing renders under the
// stage's buttons. Never touches the DOM.
export function computeLayout({ areaW, areaH, count }) {
  const n = Math.max(1, count);
  const gap = gapFor(areaW, areaH);
  const innerH = areaH - TOP_RESERVED;

  // Candidate 1: the board row stacked above the tray row.
  const stackedCell = Math.min(
    (areaW - 2 * gap) / n,
    innerH * BOARD_ROW_SHARE,
    innerH * TRAY_ROW_SHARE,
  );

  // Candidate 2: the board row on the left, the tray row on the right.
  const sideCell = Math.min(
    (areaW * BOARD_WIDTH_SHARE - 2 * gap) / n,
    (areaW * TRAY_WIDTH_SHARE - 2 * gap) / n,
    innerH - 2 * gap,
    innerH * BOARD_ROW_SHARE,
    innerH * TRAY_ROW_SHARE,
  );

  // Keep the layout that shows the bigger pieces; a tie goes to stacked.
  const mode = sideCell > stackedCell ? 'sideBySide' : 'stacked';
  // Every row position is derived from the cell the pieces really render at.
  const cell = Math.min(MAX_CELL, Math.max(MIN_CELL, Math.floor(mode === 'sideBySide' ? sideCell : stackedCell)));

  const board = mode === 'sideBySide'
    ? {
        x: Math.round((areaW * BOARD_WIDTH_SHARE - rowWidth(cell, n, gap)) / 2),
        y: TOP_RESERVED,
      }
    : {
        x: Math.round((areaW - rowWidth(cell, n, gap)) / 2),
        y: TOP_RESERVED,
      };
  const tray = mode === 'sideBySide'
    ? {
        x: Math.round(areaW * BOARD_WIDTH_SHARE + (areaW * TRAY_WIDTH_SHARE - rowWidth(cell, n, gap)) / 2),
        y: TOP_RESERVED,
      }
    : {
        x: board.x,
        y: TOP_RESERVED + cell + gap,
      };

  return { mode, cell, gap, board, tray };
}

// Width of one centred row: `count` cells with a gap between neighbours.
function rowWidth(cell, count, gap) {
  return count * cell + (count - 1) * gap;
}
