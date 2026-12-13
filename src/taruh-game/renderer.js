// DOM rendering for TariQ Taruh (put it where you are told): the room with its
// furniture (the drop places), the photo to drag, and the shared stage
// furniture (back button, replay button, milestone celebration —
// src/play-kit/stage.js). The stage is the #taruhStage container.
// src/styles/taruh.css targets this DOM exactly, so the element/class names
// here are the stylesheet contract.

import { buildStage, clearStage } from '../play-kit/stage.js';
import { getPlaceholder, revokeObjectURLs } from '../utils.js';

const HIT_PAD = 3; // px — a photo may land this far outside a place and still count

let stage = null;
let play = null;
const objectUrls = new Map(); // object id → object URL of its custom image

// The furniture of each place, drawn with plain elements (no image files).
// `<i>` elements are positioned by the stylesheet.
const FURNITURE = {
  atas: '<i class="taruh-table__top"></i><i class="taruh-table__leg taruh-table__leg--l"></i><i class="taruh-table__leg taruh-table__leg--r"></i>',
  dalam: '<i class="taruh-box__back"></i><i class="taruh-box__front"></i>',
  bawah: '<i class="taruh-chair__back"></i><i class="taruh-chair__seat"></i><i class="taruh-chair__leg taruh-chair__leg--l"></i><i class="taruh-chair__leg taruh-chair__leg--r"></i>',
};

// Where the second photo of a place lands, as a share of the place's width
// and height (the first one lands on the place's .taruh-spot).
const SECOND_OFFSET = {
  atas: { x: -0.4, y: 0 },
  dalam: { x: 0.2, y: -0.08 },
  bawah: { x: -0.2, y: -0.02 },
};

export function initTaruhRenderer(container, { onBackToMenu, onReplay } = {}) {
  const handle = buildStage(container, { onBackToMenu, onReplay });
  stage = container;
  play = container.querySelector('.pk-play');
  return {
    ...handle,
    play,
    renderRoom,
    createTile,
    moveTileHome,
    placeAt,
    placeTile,
    returnTile,
    hint,
    dance,
  };
}

export function clearTaruhStage() {
  revokeObjectUrls();
  clearStage(stage);
  stage = null;
  play = null;
}

// A fresh room: the furniture of `placeIds` (in TariQ Pasang's fixed order)
// above the shelf where each photo waits. Photos of the last room are removed.
export function renderRoom(placeIds) {
  if (!play) return;
  revokeObjectUrls();
  play.querySelectorAll('.taruh-tile').forEach((el) => el.remove());

  const old = play.querySelector('.taruh-room');
  if (old) old.remove();
  play.querySelector('.taruh-shelf')?.remove();

  const room = document.createElement('div');
  room.className = 'taruh-room';
  ['atas', 'dalam', 'bawah'].forEach((id) => {
    if (!placeIds.includes(id)) return;
    const place = document.createElement('div');
    place.className = `taruh-place taruh-place--${id}`;
    place.dataset.place = id;
    place.innerHTML = `<i class="taruh-glow"></i><div class="taruh-furniture">${FURNITURE[id]}</div><i class="taruh-spot"></i>`;
    room.appendChild(place);
  });

  const shelf = document.createElement('div');
  shelf.className = 'taruh-shelf';

  play.append(room, shelf);
}

// The photo to move now: a tile waiting on the shelf. It is positioned with
// left/top (play-area px), which is what the shared drag engine expects.
export function createTile(obj) {
  if (!play || !obj) return null;
  const tile = document.createElement('div');
  tile.className = 'taruh-tile';
  tile.dataset.objectId = String(obj.id);
  tile.dataset.letter = 'taruh'; // the drag engine's tile key (unused here)
  tile.dataset.tileIndex = '0';
  tile.setAttribute('role', 'img');
  tile.setAttribute('aria-label', obj.name || '');
  const img = document.createElement('img');
  img.className = 'taruh-tile__img';
  img.alt = '';
  img.draggable = false;
  setPhotoSource(img, obj);
  tile.appendChild(img);
  play.appendChild(tile);
  moveTileHome(tile);
  return tile;
}

// The tile's waiting place: the middle of the shelf, standing on it.
export function moveTileHome(tile) {
  const home = tileHome();
  if (!home) return;
  const size = tileSize(tile);
  tile.style.left = `${home.x - size.w / 2}px`;
  tile.style.top = `${home.y - size.h}px`;
}

// A point (viewport coordinates) → the place under it, or null. The whole
// furniture column counts, so a small finger only has to reach the right
// piece of furniture.
export function placeAt(point) {
  if (!play || !point) return null;
  for (const el of play.querySelectorAll('.taruh-place')) {
    const r = el.getBoundingClientRect();
    if (point.x >= r.left - HIT_PAD && point.x <= r.right + HIT_PAD
      && point.y >= r.top - HIT_PAD && point.y <= r.bottom + HIT_PAD) {
      return el.dataset.place;
    }
  }
  return null;
}

// The photo sits right: move it onto its place. The second photo of a place
// lands beside the first.
export function placeTile(tile, placeId, slot = 0) {
  const placeEl = play?.querySelector(`.taruh-place[data-place="${placeId}"]`);
  if (!tile || !placeEl) return;
  const playRect = play.getBoundingClientRect();
  const spotRect = placeEl.querySelector('.taruh-spot')?.getBoundingClientRect();
  if (!spotRect) return;
  const placeRect = placeEl.getBoundingClientRect();
  const off = slot > 0 ? (SECOND_OFFSET[placeId] || { x: 0, y: 0 }) : { x: 0, y: 0 };
  const size = tileSize(tile);
  tile.dataset.place = placeId;
  tile.dataset.slot = String(slot);
  tile.style.left = `${spotRect.left - playRect.left + off.x * placeRect.width - size.w / 2}px`;
  tile.style.top = `${spotRect.top - playRect.top + off.y * placeRect.height - size.h / 2}px`;
  tile.style.transform = '';
  tile.style.zIndex = '';
  tile.classList.add('taruh-tile--placed');
}

// A drop that did not count: glide the photo back to the shelf. The glide
// itself lives in the --returning class; the caller removes it when it is over.
export function returnTile(tile) {
  if (!tile) return;
  const home = tileHome();
  if (!home) return;
  const size = tileSize(tile);
  tile.classList.add('taruh-tile--returning');
  // Set the new left/top one frame later so the transition class is in
  // effect when the move starts (same pattern as TariQ Pasang).
  requestAnimationFrame(() => {
    tile.style.left = `${home.x - size.w / 2}px`;
    tile.style.top = `${home.y - size.h}px`;
  });
}

// Pulse a place (the hint), or stop pulsing every place.
export function hint(placeId, on) {
  play?.querySelectorAll('.taruh-place').forEach((el) => {
    el.classList.toggle('taruh-place--hint', Boolean(on) && el.dataset.place === placeId);
  });
}

// The room is tidy: everything on it hops.
export function dance(on) {
  play?.querySelector('.taruh-room')?.classList.toggle('taruh-room--dance', Boolean(on));
}

// The middle of the shelf, where a waiting photo rests on it (its bottom
// middle), in viewport coordinates.
function tileHome() {
  const shelf = play?.querySelector('.taruh-shelf');
  if (!play || !shelf) return null;
  const playRect = play.getBoundingClientRect();
  const shelfRect = shelf.getBoundingClientRect();
  return {
    x: playRect.left + playRect.width / 2,
    y: shelfRect.top,
  };
}

// The tile's layout size. offsetWidth/Height ignore transforms, so the pop-in
// animation and the placed photo's smaller scale never shift its centre.
function tileSize(tile) {
  return { w: tile.offsetWidth, h: tile.offsetHeight };
}

// Photo source, the same rule as TepuQ Hitung's copies: a custom imageBlob
// wins (one object URL per object, revoked with the room), otherwise the
// stored imageUrl. A missing or broken image falls back to the placeholder.
function setPhotoSource(img, obj) {
  let src = null;
  if (obj.imageBlob) {
    if (!objectUrls.has(obj.id)) objectUrls.set(obj.id, URL.createObjectURL(obj.imageBlob));
    src = objectUrls.get(obj.id);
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

function revokeObjectUrls() {
  if (objectUrls.size === 0) return;
  revokeObjectURLs([...objectUrls.values()]);
  objectUrls.clear();
}
