// DOM rendering for TariQ Bentuk (fit the shape): the board with its
// silhouette holes, the tray with the chunky coloured pieces, the ghost piece
// that demonstrates a board, and the shared stage furniture (back button,
// replay button, milestone celebration — src/play-kit/stage.js). The stage is
// the #bentukStage container. src/styles/bentuk.css targets this DOM exactly,
// so the element/class names here are the stylesheet contract.
//
// Pieces and holes are positioned with left/top (play-area px), which is what
// the shared drag engine expects; the layout numbers come from layout.js.

import { buildStage, clearStage } from '../play-kit/stage.js';

let stage = null;
let play = null;
let layout = null;           // the computeLayout() result the board was laid out with
let board = null;            // the current board's state (hole/tray order, colours)
let holeEls = [];            // parallel to the board's hole order
const pieceEls = new Map();  // shape id -> tray piece element
let ghost = null;

// The three shapes as chunky SVG bodies (a thick outline is added by CSS).
const SHAPE_SVGS = {
  lingkaran: '<circle cx="50" cy="50" r="38"/>',
  persegi: '<rect x="15" y="15" width="70" height="70" rx="14"/>',
  segitiga: '<path d="M50 13 L87 81 L13 81 Z"/>',
};

const SHAPE_LABELS = { lingkaran: 'Lingkaran', persegi: 'Persegi', segitiga: 'Segitiga' };

export function shapeSvg(shape, className) {
  return `<svg class="${className}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${SHAPE_SVGS[shape] || ''}</svg>`;
}

export function initBentukRenderer(container, { onBackToMenu, onReplay } = {}) {
  const handle = buildStage(container, { onBackToMenu, onReplay });
  stage = container;
  play = handle.play;
  return {
    ...handle,
    play,
    renderBoard,
    layoutBoard,
    holeEls: () => holeEls,
    pieceEl: (shape) => pieceEls.get(shape) || null,
    loosePieceEls,
    markPlaced,
    returnPiece,
    hint,
    showGhost,
    moveGhost,
    pulseGhost,
    fadeGhost,
    hideGhost,
    boardCenter,
    setPlaced,
  };
}

export function clearBentukStage() {
  clearStage(stage);
  stage = null;
  play = null;
  layout = null;
  board = null;
  holeEls = [];
  pieceEls.clear();
  ghost = null;
}

// A fresh board: one silhouette hole per active shape (hole order) above one
// row of the same shapes as coloured pieces (tray order). Everything of the
// previous board is removed.
export function renderBoard(state, boardLayout) {
  if (!play) return;
  layout = boardLayout;
  board = state;
  play.querySelectorAll('.bentuk-hole, .bentuk-piece, .bentuk-ghost').forEach((el) => el.remove());
  holeEls = [];
  pieceEls.clear();
  ghost = null;

  state.holes.forEach((shape, index) => {
    const hole = document.createElement('div');
    hole.className = 'bentuk-hole';
    hole.dataset.shape = shape;
    const pos = holePosition(index);
    hole.style.left = `${pos.x}px`;
    hole.style.top = `${pos.y}px`;
    hole.style.width = `${layout.cell}px`;
    hole.style.height = `${layout.cell}px`;
    hole.innerHTML = shapeSvg(shape, 'bentuk-silhouette');
    play.appendChild(hole);
    holeEls.push(hole);
  });

  state.tray.forEach((shape, index) => {
    const piece = document.createElement('div');
    piece.className = 'bentuk-piece';
    piece.dataset.shape = shape;
    // The drag engine matches on this key: only the hole carrying the same
    // shape id accepts the piece.
    piece.dataset.letter = shape;
    piece.dataset.tileIndex = '0';
    piece.setAttribute('role', 'img');
    piece.setAttribute('aria-label', SHAPE_LABELS[shape] || shape);
    const pos = trayPosition(index);
    piece.style.left = `${pos.x}px`;
    piece.style.top = `${pos.y}px`;
    piece.style.width = `${layout.cell}px`;
    piece.style.height = `${layout.cell}px`;
    piece.style.setProperty('--bentuk-piece-colour', state.colours[shape] || '#888');
    piece.innerHTML = shapeSvg(shape, 'bentuk-shape');
    play.appendChild(piece);
    pieceEls.set(shape, piece);
  });

  setBoard(state.boardIndex);
  setPlaced(state.placedCount);
}

// The screen turned: re-fit the same board. Placed pieces go back onto their
// hole centres, loose ones back to their tray cells.
export function layoutBoard(state, boardLayout) {
  if (!play || !boardLayout) return;
  layout = boardLayout;
  board = state;
  state.holes.forEach((shape, index) => {
    const hole = holeEls[index];
    if (!hole) return;
    const pos = holePosition(index);
    hole.style.left = `${pos.x}px`;
    hole.style.top = `${pos.y}px`;
    hole.style.width = `${layout.cell}px`;
    hole.style.height = `${layout.cell}px`;
  });
  pieceEls.forEach((piece, shape) => {
    piece.style.width = `${layout.cell}px`;
    piece.style.height = `${layout.cell}px`;
    const pos = piece.classList.contains('placed')
      ? holePosition(state.holes.indexOf(shape))
      : trayPosition(state.tray.indexOf(shape));
    piece.style.left = `${pos.x}px`;
    piece.style.top = `${pos.y}px`;
  });
}

// The piece sits right: the hole plays its inlay animation under it. The
// piece itself is snapped onto the hole centre by the game loop (the drag
// engine's snapToSlot) and given its .placed class there.
export function markPlaced(shape) {
  const index = board ? board.holes.indexOf(shape) : -1;
  const hole = holeEls[index];
  if (hole) hole.classList.add('bentuk-hole--filled');
}

// A drop that did not count: glide the piece back to its tray cell. The
// glide itself lives in the --returning class; the caller removes it when it
// is over.
export function returnPiece(shape) {
  const piece = pieceEls.get(shape);
  if (!piece || !layout || !board) return;
  piece.classList.remove('snapped');
  const pos = trayPosition(Math.max(0, board.tray.indexOf(shape)));
  piece.classList.add('bentuk-piece--returning');
  // Set the new left/top one frame later so the transition class is in
  // effect when the move starts (same pattern as TariQ Pasang).
  requestAnimationFrame(() => {
    piece.style.left = `${pos.x}px`;
    piece.style.top = `${pos.y}px`;
  });
}

// Pulse the matching piece AND its hole (the hint), or stop every pulse
// (shape null or on false clears every pulse).
export function hint(shape, on) {
  if (!on || shape == null) {
    pieceEls.forEach((el) => el.classList.remove('bentuk-hint'));
    holeEls.forEach((hole) => hole.classList.remove('bentuk-hint'));
    return;
  }
  const piece = pieceEls.get(shape);
  if (piece) piece.classList.add('bentuk-hint');
  holeEls.forEach((hole) => {
    hole.classList.toggle('bentuk-hint', hole.dataset.shape === shape);
  });
}

// ---- The ghost piece --------------------------------------------------------

// A 55%-opacity copy of `shape`, parked on its tray cell.
export function showGhost(shape) {
  hideGhost();
  if (!play || !layout || !board) return;
  ghost = document.createElement('div');
  ghost.className = 'bentuk-ghost';
  ghost.style.width = `${layout.cell}px`;
  ghost.style.height = `${layout.cell}px`;
  ghost.style.setProperty('--bentuk-piece-colour', board.colours[shape] || '#888');
  ghost.innerHTML = shapeSvg(shape, 'bentuk-shape');
  const from = trayPosition(Math.max(0, board.tray.indexOf(shape)));
  ghost.style.left = `${from.x}px`;
  ghost.style.top = `${from.y}px`;
  play.appendChild(ghost);
}

// Centre the ghost on (x, y) (play-area px).
export function moveGhost(x, y) {
  if (!ghost) return;
  const half = ghost.offsetWidth / 2;
  ghost.style.left = `${x - half}px`;
  ghost.style.top = `${y - half}px`;
}

export function pulseGhost(on) {
  ghost?.classList.toggle('bentuk-ghost--settle', Boolean(on));
}

export function fadeGhost(on) {
  ghost?.classList.toggle('bentuk-ghost--fade', Boolean(on));
}

export function hideGhost() {
  ghost?.remove();
  ghost = null;
}

// ---- Small helpers ----------------------------------------------------------

// The middle of the hole row, in viewport coordinates (a confetti origin).
export function boardCenter() {
  if (holeEls.length === 0) return null;
  const first = holeEls[0].getBoundingClientRect();
  const last = holeEls[holeEls.length - 1].getBoundingClientRect();
  return { x: (first.left + last.right) / 2, y: (first.top + last.bottom) / 2 };
}

// The pieces a finger may still pick up (a placed piece never counts).
export function loosePieceEls() {
  return [...pieceEls.values()].filter((el) => !el.classList.contains('placed'));
}

export function setPlaced(count) {
  stage?.setAttribute('data-placed', String(count));
}

function setBoard(index) {
  stage?.setAttribute('data-board', String(index));
}

// Top-left corner of hole `index` (play-area px).
function holePosition(index) {
  return {
    x: layout.board.x + index * (layout.cell + layout.gap),
    y: layout.board.y,
  };
}

// Top-left corner of tray cell `index` (play-area px).
function trayPosition(index) {
  return {
    x: layout.tray.x + index * (layout.cell + layout.gap),
    y: layout.tray.y,
  };
}
