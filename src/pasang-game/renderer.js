// DOM rendering for TariQ Pasang (drag-and-assemble photo puzzle): back
// button, "hear the name again" prompt, the faded guide board with one slot
// per piece, the tray with the shuffled pieces, and the milestone
// celebration, all built inside the #pasangStage container.
// src/styles/pasang.css targets this DOM exactly, so the element/class names
// here are the stylesheet contract. The game loop (index.js) owns state,
// timers, speech and drag wiring; this module builds, positions and clears
// the elements.

import { cellPosition } from './game-state.js';

let stage = null;
let backBtn = null;
let topArea = null;
let promptBtn = null;
let playArea = null;
let board = null;
let tray = null;
let celebration = null;
let milestoneLine = null;
let objectUrls = []; // blob object URLs created for the picture on screen, revoked on clear

export function initPasangRenderer(container, { onReplay, onBackToMenu } = {}) {
  stage = container;
  clearPasangStage();

  // Back-to-menu button (top-left, toddler-safe minimum size).
  backBtn = document.createElement('button');
  backBtn.className = 'pasang-back-btn';
  backBtn.textContent = '‹ Menu';
  backBtn.addEventListener('click', () => onBackToMenu?.());
  stage.appendChild(backBtn);

  // Prompt row: the speaker button repeats the picture's name on tap.
  topArea = document.createElement('div');
  topArea.className = 'pasang-top';
  promptBtn = document.createElement('button');
  promptBtn.type = 'button';
  promptBtn.className = 'pasang-prompt';
  promptBtn.setAttribute('aria-label', 'Ulangi nama');
  promptBtn.textContent = '🔊';
  promptBtn.addEventListener('click', () => onReplay?.());
  topArea.appendChild(promptBtn);
  stage.appendChild(topArea);

  // Play area: the guide board and the piece tray the toddler drags between.
  // It is the drag engine's container, so every piece position below is a
  // play-area px offset.
  playArea = document.createElement('div');
  playArea.id = 'pasangPlayArea';
  playArea.className = 'pasang-area';
  stage.appendChild(playArea);

  // Milestone celebration overlay (hidden between celebrations).
  celebration = document.createElement('div');
  celebration.className = 'pasang-celebration hidden';
  celebration.innerHTML = `
    <div class="pasang-celebration__emoji">🎉</div>
    <div class="pasang-celebration__text"><span class="pasang-celebration__line">Kamu hebat!</span></div>
  `;
  milestoneLine = celebration.querySelector('.pasang-celebration__line');
  stage.appendChild(celebration);
}

export function clearPasangStage() {
  revokeUrls(objectUrls);
  objectUrls = [];
  if (stage) {
    stage.innerHTML = '';
    stage.removeAttribute('data-phase');
    stage.removeAttribute('data-successes');
    stage.removeAttribute('data-pieces');
    stage.removeAttribute('data-placed');
    stage.removeAttribute('data-object-id');
  }
  backBtn = null;
  topArea = null;
  promptBtn = null;
  playArea = null;
  board = null;
  tray = null;
  celebration = null;
  milestoneLine = null;
}

// Drop the current picture's board, tray and pieces (the buttons and the
// milestone overlay live outside the play area and stay).
export function clearPicture() {
  revokeUrls(objectUrls);
  objectUrls = [];
  if (playArea) playArea.innerHTML = '';
  board = null;
  tray = null;
}

// Photo source for the picture about to be shown, the same rule as TepuQ
// Cari's cards: a custom imageBlob wins (temporary object URL, tracked here
// and revoked when the picture is cleared), otherwise the stored imageUrl.
export function resolvePictureSource(obj) {
  if (obj?.imageBlob) {
    const url = URL.createObjectURL(obj.imageBlob);
    objectUrls.push(url);
    return url;
  }
  return obj?.imageUrl || null;
}

// Build one picture: the faded guide board with one outlined slot per piece
// (each showing a faded crop of that piece) and the hidden whole-photo img,
// the soft tray panel, and the shuffled pieces. Positions and sizes are then
// set by applyLayout.
export function renderPicture(puzzle, layout, src, trayCells) {
  // DOM-only reset — no revokeUrls here. The previous picture's object URL is
  // revoked by clearPicture() in startPicture(), which runs BEFORE the new
  // picture's URL is created in resolvePictureSource(); `src` arrives here
  // already tracked in objectUrls, so a clear/revoke at this point would kill
  // the fresh URL before any <img> has loaded it (uploaded photos rendered as
  // empty pieces). A clear only ever revokes what was on screen before it.
  if (playArea) playArea.innerHTML = '';
  board = null;
  tray = null;
  if (!playArea || !puzzle) return;

  board = document.createElement('div');
  board.className = 'pasang-board';
  for (let i = 0; i < puzzle.pieces; i++) {
    const slot = document.createElement('div');
    slot.className = 'pasang-slot';
    slot.dataset.slotIndex = String(i);
    // The drag engine matches a slot by its `letter`; Pasang uses the piece
    // index as that key (see index.js), so slot i owns key String(i).
    slot.dataset.letter = String(i);
    const crop = document.createElement('img');
    crop.className = 'pasang-slot-img';
    crop.alt = '';
    crop.draggable = false;
    crop.src = src;
    slot.appendChild(crop);
    board.appendChild(slot);
  }
  // Whole photo, hidden until the picture is complete (see pasang.css).
  const photo = document.createElement('img');
  photo.className = 'pasang-board-photo';
  photo.alt = '';
  photo.draggable = false;
  photo.src = src;
  board.appendChild(photo);
  playArea.appendChild(board);

  // Soft panel drawn behind the tray cells (visual only).
  tray = document.createElement('div');
  tray.className = 'pasang-tray';
  playArea.appendChild(tray);

  for (let i = 0; i < puzzle.pieces; i++) {
    const piece = document.createElement('div');
    piece.className = 'pasang-piece';
    piece.dataset.pieceIndex = String(i);
    piece.dataset.letter = String(i);    // drag-engine snap key: its own slot only
    piece.dataset.tileIndex = String(i); // read by the engine for onSnap/onReject
    const img = document.createElement('img');
    img.className = 'pasang-piece-photo';
    img.alt = '';
    img.draggable = false;
    img.src = src;
    piece.appendChild(img);
    playArea.appendChild(piece);
  }

  setPictureMeta(puzzle);
  applyLayout(puzzle, layout, trayCells);
}

// Position (or reposition after a window resize) everything for one picture:
// board and tray panels, slot crops, piece sizes and crops, placed pieces on
// their slots and loose pieces on their tray cells.
export function layoutPicture(puzzle, layout, trayCells) {
  if (!playArea || !board || !tray) return;
  applyLayout(puzzle, layout, trayCells);
}

function applyLayout(puzzle, layout, trayCells) {
  const { cols } = puzzle;
  const { boardW, boardH, pieceW, pieceH } = layout;

  board.style.left = `${layout.board.x}px`;
  board.style.top = `${layout.board.y}px`;
  board.style.width = `${boardW}px`;
  board.style.height = `${boardH}px`;
  tray.style.left = `${layout.tray.x}px`;
  tray.style.top = `${layout.tray.y}px`;
  tray.style.width = `${boardW}px`;
  tray.style.height = `${boardH}px`;

  const slotEls = getSlotEls();
  const pieceEls = getPieceEls();
  for (let i = 0; i < puzzle.pieces; i++) {
    const offset = {
      left: -(i % cols) * pieceW, // show only this piece's region of the photo
      top: -Math.floor(i / cols) * pieceH,
    };
    const slot = slotEls[i];
    const slotCell = cellPosition({ x: 0, y: 0 }, pieceW, pieceH, cols, i);
    slot.style.left = `${slotCell.x}px`;
    slot.style.top = `${slotCell.y}px`;
    slot.style.width = `${pieceW}px`;
    slot.style.height = `${pieceH}px`;
    sizePictureImg(slot.querySelector('.pasang-slot-img'), boardW, boardH, offset);

    const piece = pieceEls[i];
    const home = puzzle.placed[i]
      ? cellPosition(layout.board, pieceW, pieceH, cols, i)
      : cellPosition(layout.tray, pieceW, pieceH, cols, trayCells[i]);
    piece.style.left = `${home.x}px`;
    piece.style.top = `${home.y}px`;
    piece.style.width = `${pieceW}px`;
    piece.style.height = `${pieceH}px`;
    sizePictureImg(piece.querySelector('.pasang-piece-photo'), boardW, boardH, offset);
  }
}

// Each piece (or slot crop) shows one region of the whole picture: the img is
// the full picture size, shifted so the piece's own region fills its box.
function sizePictureImg(img, boardW, boardH, offset) {
  if (!img) return;
  img.style.width = `${boardW}px`;
  img.style.height = `${boardH}px`;
  img.style.left = `${offset.left}px`;
  img.style.top = `${offset.top}px`;
}

export function getPlayAreaEl() {
  return playArea;
}

export function getBoardEl() {
  return board;
}

export function getSlotEls() {
  return board ? Array.from(board.querySelectorAll('.pasang-slot')) : [];
}

export function getPieceEls() {
  return playArea ? Array.from(playArea.querySelectorAll('.pasang-piece')) : [];
}

export function markPiecePlaced(slotIndex) {
  getSlotEls()[slotIndex]?.classList.add('filled');
}

// The picture is finished: outlines fade and the whole photo pops in.
export function setBoardComplete() {
  board?.classList.add('pasang-complete');
}

export function setPhase(phase, successes = 0) {
  if (!stage) return;
  stage.dataset.phase = phase;
  stage.dataset.successes = String(successes);
}

function setPictureMeta(puzzle) {
  if (!stage) return;
  stage.dataset.pieces = String(puzzle.pieces);
  stage.dataset.placed = String(puzzle.placedCount);
  stage.dataset.objectId = String(puzzle.objectId);
}

export function setPlacedCount(count) {
  if (stage) stage.dataset.placed = String(count);
}

export function setPromptActive(active) {
  promptBtn?.classList.toggle('pasang-prompt--speaking', active);
}

export function showMilestone(text) {
  setMilestoneText(text);
  celebration?.classList.remove('hidden');
}

export function setMilestoneText(text) {
  if (milestoneLine) milestoneLine.textContent = text;
}

export function hideMilestone() {
  celebration?.classList.add('hidden');
}

// No playable photos: swap the play area for a short hint with an admin
// link. The back button stays so the parent can leave.
export function showEmptyState() {
  if (!stage) return;
  stage.querySelector('.pasang-empty')?.remove();
  clearPicture();
  hideMilestone();
  topArea?.classList.add('hidden');
  playArea?.classList.add('hidden');
  const empty = document.createElement('div');
  empty.className = 'pasang-empty';
  empty.innerHTML = `
    <h2>Belum ada foto untuk disusun</h2>
    <p>Nyalakan minimal satu objek dengan foto lewat mode admin.</p>
    <a href="?mode=admin">Buka Admin</a>
  `;
  stage.appendChild(empty);
}

function revokeUrls(urls) {
  urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch {} });
}
