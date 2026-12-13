// DOM rendering for TepuQ Hitung (count by touching): the counting row, the
// photo copies to touch, and the shared stage furniture (back button, replay
// button, milestone celebration — src/play-kit/stage.js). The stage is the
// #hitungStage container. src/styles/hitung.css targets this DOM exactly, so
// the element/class names here are the stylesheet contract.

import { buildStage, clearStage } from '../play-kit/stage.js';
import { getPlaceholder, revokeObjectURLs } from '../utils.js';

let stage = null;
let objectUrl = null; // object URL of the round's photo (custom images only)

export function initHitungRenderer(container, { onBackToMenu, onReplay } = {}) {
  const handle = buildStage(container, { onBackToMenu, onReplay });
  stage = container;
  return {
    ...handle,
    renderRound,
    countTile,
    flashSlot,
  };
}

export function clearHitungStage() {
  revokeRoundPhoto();
  clearStage(stage);
  stage = null;
}

// A fresh round: `count` copies of one photo below a counting row of `count`
// empty numbered slots. The copies pop in one after another (--pop-delay) and
// lean a little (--tilt), so they look like things to grab.
export function renderRound(obj, count) {
  const play = stage?.querySelector('.pk-play');
  if (!play || !obj) return;
  revokeRoundPhoto();
  play.innerHTML = '';

  const row = document.createElement('div');
  row.className = 'hitung-row';
  row.dataset.count = String(count);
  for (let i = 0; i < count; i += 1) {
    const slot = document.createElement('div');
    slot.className = 'hitung-slot';
    slot.dataset.index = String(i);
    const img = document.createElement('img');
    img.className = 'hitung-slot__img';
    img.alt = '';
    img.draggable = false;
    setPhotoSource(img, obj);
    const badge = document.createElement('span');
    badge.className = 'hitung-slot__badge';
    badge.textContent = String(i + 1);
    slot.append(img, badge);
    row.appendChild(slot);
  }

  const area = document.createElement('div');
  area.className = 'hitung-area';
  area.dataset.count = String(count);
  for (let i = 0; i < count; i += 1) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'hitung-tile';
    tile.dataset.index = String(i);
    tile.setAttribute('aria-label', obj.name || '');
    tile.style.setProperty('--tilt', `${i % 2 === 0 ? 3 : -3}deg`);
    tile.style.setProperty('--pop-delay', `${i * 90}ms`);
    const img = document.createElement('img');
    img.className = 'hitung-tile__img';
    img.alt = '';
    img.draggable = false;
    setPhotoSource(img, obj);
    tile.appendChild(img);
    area.appendChild(tile);
  }

  play.append(row, area);
}

// A copy was counted: it pops away where it was (`tileIndex`) and lands in the
// `slotIndex`-th slot of the counting row.
export function countTile(tileIndex, slotIndex) {
  const tile = stage?.querySelector(`.hitung-tile[data-index="${tileIndex}"]`);
  if (tile) {
    tile.classList.add('hitung-tile--counted');
    tile.disabled = true;
  }
  stage?.querySelector(`.hitung-slot[data-index="${slotIndex}"]`)?.classList.add('hitung-slot--filled');
}

// One number of the counting row flashes (the numbers flash in order when a
// round is complete).
export function flashSlot(slotIndex) {
  const slot = stage?.querySelector(`.hitung-slot[data-index="${slotIndex}"]`);
  if (!slot) return;
  slot.classList.remove('hitung-slot--flash');
  // Restart the animation even when the same slot flashes twice in a row.
  void slot.offsetWidth;
  slot.classList.add('hitung-slot--flash');
}

// Photo source, the same rule as TepuQ Cari's cards: a custom imageBlob wins
// (one temporary object URL per round, revoked with the round), otherwise the
// stored imageUrl. A missing or broken image falls back to the placeholder.
function setPhotoSource(img, obj) {
  let src = null;
  if (obj.imageBlob) {
    if (!objectUrl) objectUrl = URL.createObjectURL(obj.imageBlob);
    src = objectUrl;
  } else if (obj.imageUrl) {
    src = obj.imageUrl;
  }
  if (!src) {
    img.src = getPlaceholder(obj);
    return;
  }
  let fellBack = false;
  img.onerror = () => {
    if (fellBack) return;
    fellBack = true;
    img.onerror = null;
    img.src = getPlaceholder(obj);
  };
  img.src = src;
}

function revokeRoundPhoto() {
  if (!objectUrl) return;
  revokeObjectURLs([objectUrl]);
  objectUrl = null;
}
