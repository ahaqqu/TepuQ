// DOM rendering for TepuQ Kata: slot row, scattered letter tiles, confetti,
// and the win screen. Reads state from src/kata-game/game-state.js and writes
// DOM into the #kataStage container. Slot/tile centers are measured after
// layout so the drag engine works in real pixels.

import { scatterLetters } from './slots.js';
import { isPhoneViewport, computePhoneLayout } from './layout.js';
import { bindDrag, snapToSlot } from './drag-engine.js';

// A fun, bright palette so each letter gets its own color — more engaging for a
// toddler than a single color. The color is assigned by letter so a tile and
// its matching slot share the same hue.
const LETTER_COLORS = {
  a: '#ef4444', b: '#f97316', c: '#f59e0b', d: '#eab308', e: '#84cc16',
  f: '#22c55e', g: '#10b981', h: '#14b8a6', i: '#06b6d4', j: '#0ea5e9',
  k: '#3b82f6', l: '#6366f1', m: '#8b5cf6', n: '#a855f7', o: '#d946ef',
  p: '#ec4899', q: '#f43f5e', r: '#fb7185', s: '#fda4af', t: '#fbbf24',
  u: '#a3e635', v: '#34d399', w: '#22d3ee', x: '#60a5fa', y: '#818cf8',
  z: '#c084fc',
};
function colorForLetter(letter) {
  return LETTER_COLORS[letter] || '#3b82f6';
}

let stage = null;
let cleanups = [];
let onSnapCb = null;
let onRejectCb = null;
let onPhotoTapCb = null;
let destroyKataCallback = null;
let keyboardBlocked = false;

// Visual gap between scattered tiles so their neon outlines don't overlap on
// small screens. The tile box stays the same size; the grid just leaves
// breathing room between centers.
const TILE_GAP_RATIO = 0.15;

export function initRenderer(container, { onSnap, onReject, onBackToMenu, onPhotoTap } = {}) {
  stage = container;
  onSnapCb = onSnap;
  onRejectCb = onReject;
  onPhotoTapCb = onPhotoTap;
  destroyKataCallback = onBackToMenu;
}

export function clearStage() {
  cleanups.forEach((fn) => fn());
  cleanups = [];
  keyboardBlocked = false;
  if (stage) stage.innerHTML = '';
}

// Render one word: scatter tiles on top, photo + slot row at the bottom.
// The photo is the SAME photo as TepuQ Gambar (shared word/photo library), so
// the toddler learns the word and its meaning at the same time.
export function renderWord(wordRecord, settings, state) {
  clearStage();
  if (!stage || !wordRecord) return;

  // Phones use their own layout (layout.js, ADR 0010): the letters are sized
  // independently of the targets so they stay big enough for a small finger.
  const phone = isPhoneViewport(window.innerWidth, window.innerHeight);

  const word = wordRecord.word.toLowerCase();
  const letters = word.split('');

  // Letters scale with the screen: the stored settings are the mobile base.
  // Phones get slightly bigger letters; desktops get much bigger ones
  // (capped at 2x). Slots are then adapted so long words never tower into the
  // scatter area, and tiles are adapted so they never spill onto the photo.
  const sizes = scaledSizes(settings);
  const slotSize = fitSlotSize(letters.length, sizes.slotSize);
  stage.style.setProperty('--kata-slot-size', `${slotSize}px`);
  keyboardBlocked = false;

  // Back-to-menu button (top-left, toddler-safe minimum size).
  const backBtn = document.createElement('button');
  backBtn.className = 'kata-back-btn';
  backBtn.textContent = '‹ Menu';
  backBtn.addEventListener('click', () => {
    destroyKataCallback?.();
  });
  stage.appendChild(backBtn);

  // Scatter area (top, flexible — tiles are dragged here).
  const scatter = document.createElement('div');
  scatter.className = 'kata-scatter';
  stage.appendChild(scatter);

  // Bottom area: photo of the word + slot row (targets at the bottom).
  const bottomArea = document.createElement('div');
  bottomArea.className = 'kata-bottom';

  // Photo: the object's shared photo (starter HTTP URL or a custom image
  // Blob), so the child sees what the word means. Custom blobs get a temporary
  // object URL that is revoked when the stage is cleared.
  const photo = createPhoto(wordRecord);
  if (photo) bottomArea.appendChild(photo);

  const slotRow = document.createElement('div');
  slotRow.className = 'kata-slot-row';
  slotRow.dataset.word = word;
  letters.forEach((letter, index) => {
    const slot = document.createElement('div');
    slot.className = 'kata-slot';
    slot.dataset.index = index;
    slot.dataset.letter = letter;
    slot.style.width = `${slotSize}px`;
    slot.style.height = `${slotSize}px`;
    slot.style.setProperty('--kata-letter-color', colorForLetter(letter));
    const slotLetter = document.createElement('span');
    slotLetter.className = 'kata-slot-letter';
    slotLetter.textContent = letter.toUpperCase();
    slot.appendChild(slotLetter);
    slotRow.appendChild(slot);
  });
  bottomArea.appendChild(slotRow);
  stage.appendChild(bottomArea);

  // Defer measuring until the scatter area is laid out.
  requestAnimationFrame(() => {
    const area = { width: scatter.clientWidth, height: scatter.clientHeight };
    let commonSize;
    let origins;
    if (phone) {
      // Phones: the layout maths sizes the targets, the photo and the letters.
      const layout = applyPhoneLayout({ scatter, slotRow, photo, backBtn, letters: letters.length, settings });
      commonSize = layout.tileSize;
      origins = scatterLetters(word, area, commonSize, Math.random, {
        cells: layout.cells,
      });
    } else {
      const fit = fitTileSize(letters.length, area, sizes.letterSize);
      // Keep the draggable letters the same size as the target slots so the
      // toddler has a consistent visual target. The shared size is the smaller
      // of the slot-row fit and the scatter-area fit, guaranteeing both fit.
      commonSize = Math.min(slotSize, fit.size);
      stage.style.setProperty('--kata-slot-size', `${commonSize}px`);
      stage.style.setProperty('--kata-tile-size', `${commonSize}px`);
      slotRow.querySelectorAll('.kata-slot').forEach((slot) => {
        slot.style.width = `${commonSize}px`;
        slot.style.height = `${commonSize}px`;
      });

      // When the tiles had to shrink to fit, scatter them on a deterministic
      // grid (shuffled into cells) so they can never spill onto the photo.
      // A little extra spacing (TILE_GAP_RATIO) keeps the neon outlines from
      // visually merging on small screens.
      origins = scatterLetters(word, area, commonSize, Math.random, {
        gridFirst: fit.shrunk,
        cellSize: fit.cellSize,
      });
    }

    letters.forEach((letter, tileIndex) => {
      const tile = document.createElement('div');
      tile.className = 'kata-tile';
      tile.dataset.letter = letter;
      tile.dataset.tileIndex = tileIndex;
      tile.style.setProperty('--kata-letter-color', colorForLetter(letter));
      const tileLetter = document.createElement('span');
      tileLetter.className = 'kata-tile-letter';
      tileLetter.textContent = letter.toUpperCase();
      tile.appendChild(tileLetter);
      tile.style.width = `${commonSize}px`;
      tile.style.height = `${commonSize}px`;
      const origin = origins[tileIndex] || { x: 0, y: 0 };
      tile.style.left = `${origin.x}px`;
      tile.style.top = `${origin.y}px`;
      scatter.appendChild(tile);

      const cleanup = bindDrag(tile, {
        container: scatter,
        getSlots: () => getSlotList(slotRow),
        snapDistance: () => settings.snapDistance,
        onSnap: (ti, si) => handleSnap(ti, si, state, settings, slotRow, scatter),
        onReject: (ti) => handleReject(ti, scatter),
        // Slide-to-grab: a finger that starts on empty space (or the photo)
        // and slides onto a letter picks that letter up. The whole stage is
        // the slide area, so the first line of letters — which starts beside
        // the back button — is covered too.
        slideGrab: true,
        slideArea: stage,
      });
      cleanups.push(cleanup);
    });
  });
}

// Letter/slot scale per screen. The stored settings are the phone base:
// mobile gets a small bump (1.15x), and the scale grows with the screen up to
// 2x on big desktops. The fitted sizes below can only shrink from here when a
// long word would otherwise overflow the layout.
function scaledSizes(settings) {
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const factor = Math.min(2, Math.max(1.15, vmin / 540));
  return {
    letterSize: Math.round((settings.letterSize || 90) * factor),
    slotSize: Math.round((settings.slotSize || 100) * factor),
  };
}

// Width available to the slot row: the stage content width, minus the photo
// when the wide-screen layout puts the photo beside the slots. Keep the
// breakpoint in sync with the @media rule in src/styles/kata.css.
function slotRowWidth() {
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const padPx = (4 * vmin) / 100; // #kataStage padding 4vmin per side
  const wide = window.innerWidth >= 1400;
  const photoPx = Math.min(360, Math.max(110, (30 * vmin) / 100));
  const gapPx = (2 * vmin) / 100; // .kata-bottom gap 2vmin
  return window.innerWidth - 2 * padPx - (wide ? photoPx + gapPx : 0);
}

// Slot size adapted to the row width: prefer one row (shrinking a bit if
// needed, down to 96px) so the slots never tower into the scatter area; fall
// back to two rows only when one row would be too small.
function fitSlotSize(n, preferred) {
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const gap = (2.5 * vmin) / 100; // .kata-slot-row gap 2.5vmin
  const rowWidth = slotRowWidth();
  const perRow = (rows) =>
    Math.floor((rowWidth - (Math.ceil(n / rows) - 1) * gap) / Math.ceil(n / rows));
  const one = perRow(1);
  if (one >= preferred) return preferred;
  if (one >= 96) return one;
  return Math.max(Math.min(perRow(2), preferred), 96);
}

// Tile size that packs n tiles into the scatter area without spilling onto the
// photo below. Mirrors the packed-grid math in slots.js: n tiles need
// ceil(n/cols) grid rows and the last row must still end inside the area.
// Returns { size, shrunk } — shrunk tells the caller to use the grid-first
// scatter: either the tiles had to shrink, or the area's grid cannot hold n
// distinct cells for the random path (in which case the grid fits by
// construction at the returned size).
function fitTileSize(n, area, preferred) {
  let t = preferred;
  while (t > 80) {
    const pad = t / 2;
    const cell = t * (1 + TILE_GAP_RATIO);
    const minX = pad;
    const maxX = Math.max(minX, area.width - t - pad);
    const cols = Math.max(1, Math.floor((maxX - minX) / cell) + 1);
    const rows = Math.ceil(n / cols);
    if (rows * cell + pad <= area.height) {
      const maxRow = Math.max(0, Math.floor((area.height - t - pad) / cell));
      const capacity = (maxRow + 1) * cols;
      return {
        size: Math.round(t),
        cellSize: Math.round(cell),
        shrunk: t < preferred || capacity < n,
      };
    }
    t -= 4;
  }
  const cell = t * (1 + TILE_GAP_RATIO);
  return { size: Math.round(t), cellSize: Math.round(cell), shrunk: true };
}

// Phone layout (see layout.js and ADR 0010): size the targets, the photo and
// the letters from the real CSS metrics, then write the sizes to the DOM.
function applyPhoneLayout({ scatter, slotRow, photo, backBtn, letters, settings }) {
  const metrics = readLayoutMetrics(slotRow);
  // The letters live inside the letter area, which the stylesheet caps at
  // 900px and centres on wide-but-short viewports, so its own width and its
  // left edge are the reference — not the window's.
  const areaLeft = scatter.getBoundingClientRect().left;
  const layout = computePhoneLayout({
    width: scatter.clientWidth + 2 * metrics.stagePad,
    height: window.innerHeight,
    letters,
    letterSize: settings.letterSize || 90,
    slotSize: settings.slotSize || 100,
    photoHeight: photo ? photo.offsetHeight : 0,
    buttonRight: backBtn.getBoundingClientRect().right - areaLeft,
    // The letter area never renders shorter than its CSS min-height.
    minScatterHeight: parseFloat(getComputedStyle(scatter).minHeight) || 0,
    metrics,
  });

  stage.style.setProperty('--kata-slot-size', `${layout.slotSize}px`);
  stage.style.setProperty('--kata-tile-size', `${layout.tileSize}px`);
  slotRow.querySelectorAll('.kata-slot').forEach((slot) => {
    slot.style.width = `${layout.slotSize}px`;
    slot.style.height = `${layout.slotSize}px`;
  });
  // With two target rows, wrap after exactly slotsPerRow slots.
  slotRow.style.flexWrap = layout.slotRows === 1 ? 'nowrap' : 'wrap';
  slotRow.style.maxWidth = layout.slotRows === 1
    ? 'none'
    : `${layout.slotsPerRow * layout.slotSize + (layout.slotsPerRow - 1) * metrics.slotGap}px`;
  // The photo keeps its stylesheet height unless the letters need the room.
  if (photo) photo.style.setProperty('--kata-photo-h', `${layout.photoHeight}px`);

  // A letter that snaps into a smaller target shrinks a little, so
  // neighbouring placed letters keep clear of each other.
  const placedSize = Math.min(layout.tileSize, 1.25 * (layout.slotSize + metrics.slotGap));
  if (placedSize < layout.tileSize) {
    scatter.style.setProperty('--kata-placed-scale', (placedSize / layout.tileSize).toFixed(4));
  }
  return layout;
}

// The CSS lengths the phone layout maths needs, read from the real elements
// so the maths and the stylesheet cannot drift apart.
function readLayoutMetrics(slotRow) {
  const bottom = slotRow.parentElement;
  const px = (value) => parseFloat(value) || 0;
  const stageStyle = getComputedStyle(stage);
  const bottomStyle = getComputedStyle(bottom);
  const rowStyle = getComputedStyle(slotRow);
  return {
    stagePad: px(stageStyle.paddingTop),
    stageGap: px(stageStyle.rowGap),
    bottomPad: px(bottomStyle.paddingBottom),
    bottomGap: px(bottomStyle.rowGap),
    slotGap: px(rowStyle.columnGap),
    slotRowGap: px(rowStyle.rowGap),
  };
}

// Build the live slot list with centers (viewport coords) and filled state,
// read from game state so the drag engine sees the current fill.
function getSlotList(slotRow) {
  const slotEls = slotRow.querySelectorAll('.kata-slot');
  const stateSlots = (window.__kataState?.slots) || [];
  return Array.from(slotEls).map((el, index) => {
    const rect = el.getBoundingClientRect();
    return {
      index,
      letter: el.dataset.letter,
      center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      filled: stateSlots[index]?.filled || false,
    };
  });
}

function handleSnap(tileIndex, slotIndex, state, settings, slotRow, scatter, { animate = false } = {}) {
  const slotEl = slotRow.querySelector(`.kata-slot[data-index="${slotIndex}"]`);
  const tileEl = scatter.querySelector(`.kata-tile[data-tile-index="${tileIndex}"]`);
  if (!slotEl || !tileEl) return;
  // Update state via the game loop callback rather than touching state here.
  onSnapCb?.(tileIndex, slotIndex);
  slotEl.classList.add('filled');
  // Move the tile to the slot's center, relative to the scatter container.
  const scatterRect = scatter.getBoundingClientRect();
  const slotRect = slotEl.getBoundingClientRect();
  const slotCenter = {
    x: slotRect.left + slotRect.width / 2 - scatterRect.left,
    y: slotRect.top + slotRect.height / 2 - scatterRect.top,
  };
  if (animate) {
    animateTileToSlot(tileEl, slotCenter, 650);
  } else {
    snapToSlot(tileEl, slotCenter, scatterRect);
  }
  tileEl.classList.add('placed');
}

// On a free drop (no slot nearby), the tile stays exactly where the child
// released it — no bounce-back. The child can re-grab and try again.
function handleReject(tileIndex, scatter) {
  const tileEl = scatter.querySelector(`.kata-tile[data-tile-index="${tileIndex}"]`);
  if (!tileEl) return;
  const scatterRect = scatter.getBoundingClientRect();
  const tileRect = tileEl.getBoundingClientRect();
  // Commit the current dragged position as the new left/top, clear transform.
  const newLeft = tileRect.left - scatterRect.left;
  const newTop = tileRect.top - scatterRect.top;
  tileEl.style.left = `${newLeft}px`;
  tileEl.style.top = `${newTop}px`;
  tileEl.style.transform = '';
  tileEl.style.zIndex = '';
  onRejectCb?.(tileIndex);
}

// Move a tile to a slot's center with a slow, visible CSS transition so a
// toddler can follow what happened when they typed a key. Used by keyboard
// input; drag snaps stay instant via snapToSlot().
function animateTileToSlot(tileEl, slotCenter, durationMs) {
  tileEl.classList.add('kata-tile--keyboard');
  const rect = tileEl.getBoundingClientRect();
  const targetLeft = slotCenter.x - rect.width / 2;
  const targetTop = slotCenter.y - rect.height / 2;

  let finished = false;
  const finish = (e) => {
    if (e && e.target !== tileEl) return;
    if (finished) return;
    finished = true;
    tileEl.removeEventListener('transitionend', finish);
    tileEl.classList.remove('kata-tile--keyboard');
    tileEl.classList.add('snapped');
    keyboardBlocked = false;
  };
  tileEl.addEventListener('transitionend', finish);
  // Guard against transitions that silently fail to fire.
  setTimeout(() => finish(), durationMs + 100);

  requestAnimationFrame(() => {
    tileEl.style.left = `${targetLeft}px`;
    tileEl.style.top = `${targetTop}px`;
  });
}

// Create the photo img element. Preserve the original image aspect ratio so
// the picture is never cropped; we only clamp the max size so it can't push
// the slot row off the screen.
function createPhoto(wordRecord) {
  let src = null;
  let cleanup = null;
  if (wordRecord.imageBlob) {
    const photoUrl = URL.createObjectURL(wordRecord.imageBlob);
    src = photoUrl;
    cleanup = () => URL.revokeObjectURL(photoUrl);
  } else if (wordRecord.imageUrl) {
    src = wordRecord.imageUrl;
  }
  if (!src) return null;
  const photo = document.createElement('img');
  photo.className = 'kata-photo';
  photo.src = src;
  photo.alt = wordRecord.word;
  photo.onerror = () => { photo.style.display = 'none'; };
  // Tapping the photo says the word out loud ("what is this?"), so the toddler
  // can hear the name any time without finishing the spelling first.
  photo.addEventListener('click', () => {
    onPhotoTapCb?.(wordRecord);
  });
  if (cleanup) cleanups.push(cleanup);
  return photo;
}

export function showEmptyState() {
  clearStage();
  if (!stage) return;
  const empty = document.createElement('div');
  empty.className = 'kata-empty';
  empty.innerHTML = `
    <h2>Belum ada kata</h2>
    <p>Buka mode admin untuk menambahkan kata.</p>
    <a href="?mode=admin">Buka Admin</a>
  `;
  stage.appendChild(empty);
}

// Expose state for the renderer's getSlotList without a circular import.
export function setKataStateRef(stateRef) {
  window.__kataState = stateRef;
}

// Keyboard typing support: when a toddler presses a letter key, move the
// matching unplaced tile to the first unfilled slot for that letter with a
// slow animated glide. One keypress places exactly one tile.
export function handleTypedLetter(key) {
  if (keyboardBlocked) return false;
  const state = window.__kataState;
  if (!state || state.phase !== 'PLAYING') return false;

  const slotRow = stage?.querySelector('.kata-slot-row');
  const scatter = stage?.querySelector('.kata-scatter');
  if (!slotRow || !scatter) return false;

  const lower = key.toLowerCase();
  const slotIndex = state.slots.findIndex((s) => !s.filled && s.letter === lower);
  if (slotIndex === -1) return false;

  const tile = state.tiles[slotIndex];
  if (!tile || tile.placed) return false;

  keyboardBlocked = true;
  handleSnap(slotIndex, slotIndex, state, null, slotRow, scatter, { animate: true });
  return true;
}