// DOM rendering for TepuQ Balon (balloon pop): the sky where photo balloons
// float up and the milestone celebration, all built inside the #balonStage
// container. There is no menu button on purpose: the game plays in kiosk mode
// (src/kiosk-mode.js), so it is left through the long-press corner and the
// Escape key, exactly like TepuQ Bebas.
// A balloon pops the moment a finger reaches it: on touch-down, when a finger
// slides onto it, and when it rises under a resting finger.
// src/styles/balon.css targets this DOM exactly, so the element/class names
// here are the stylesheet contract.

import { getPlaceholder } from '../utils.js';

let stage = null;
let sky = null;
let celebration = null;
let milestoneLine = null;
let onBalloonTapCb = null;
let onBalloonEscapedCb = null;
let objectUrls = []; // blob object URLs created for balloon photos, revoked on clear

// A balloon pops the moment a finger reaches it — the child never has to tap
// precisely. Three cases, all reported through onBalloonTap:
// - a touch-down on a balloon;
// - a finger already on the screen slides onto a balloon;
// - a finger rests still and a balloon rises into it: balloons move under a
//   stationary finger, which fires no pointer event, so while a pointer is
//   down every frame looks at where the pointers are.
const activePointers = new Map(); // pointerId -> { x, y }
let watchFrameId = null;          // the running per-frame look, or null

// Balloons enter one after another (--balon-delay in balon.css): the first is
// up already, the next ones follow so the sky never starts empty.
const SPAWN_DELAY_STEP_MS = 1400;
// Horizontal spawn window (% of the sky width). The balloon's own CSS pulls
// the lane back (min() against 100% - --balon-size), so even the widest
// breakpoint size never hangs off the right edge.
const X_MIN_PCT = 4;
const X_MAX_PCT = 74;

export function initBalonRenderer(container, { onBalloonTap, onBalloonEscaped } = {}) {
  onBalloonTapCb = onBalloonTap;
  onBalloonEscapedCb = onBalloonEscaped;
  stage = container;
  clearBalonStage();

  // The sky: balloons drift up through this layer.
  sky = document.createElement('div');
  sky.className = 'balon-sky';
  stage.appendChild(sky);

  // Touches are tracked on the sky and followed on window, so a finger lifted
  // past the stage edge is still let go of. Nothing here preventDefaults().
  sky.addEventListener('pointerdown', onSkyPointerDown);
  window.addEventListener('pointermove', onTrackedPointerMove);
  window.addEventListener('pointerup', onTrackedPointerEnd);
  window.addEventListener('pointercancel', onTrackedPointerEnd);

  // Milestone celebration overlay (hidden between celebrations).
  celebration = document.createElement('div');
  celebration.className = 'balon-celebration hidden';
  celebration.innerHTML = `
    <div class="balon-celebration__emoji">🎉</div>
    <div class="balon-celebration__text"><span class="balon-celebration__line">Kamu hebat!</span></div>
  `;
  milestoneLine = celebration.querySelector('.balon-celebration__line');
  stage.appendChild(celebration);
}

export function clearBalonStage() {
  stopPointerTracking();
  window.removeEventListener('pointermove', onTrackedPointerMove);
  window.removeEventListener('pointerup', onTrackedPointerEnd);
  window.removeEventListener('pointercancel', onTrackedPointerEnd);
  revokeUrls(objectUrls);
  objectUrls = [];
  if (stage) {
    stage.innerHTML = '';
    stage.removeAttribute('data-phase');
    stage.removeAttribute('data-pops');
  }
  sky = null;
  celebration = null;
  milestoneLine = null;
}

// Spawn one balloon into the sky. `index` staggers the first wave's rise so
// the balloons do not all start in a row.
export function spawnBalloonElement(obj, balloon, { riseMs, index = 0 } = {}) {
  if (!stage || !sky) return null;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'balon';
  el.dataset.balloonId = String(balloon.id);
  el.dataset.objectId = obj.id;
  el.setAttribute('aria-label', obj.name || '');
  // Rise timing: the parent's speed, plus a stagger for the first wave and a
  // random lane. A negative sway delay desynchronises the gentle swinging.
  el.style.setProperty('--balon-x', `${X_MIN_PCT + Math.random() * (X_MAX_PCT - X_MIN_PCT)}%`);
  el.style.setProperty('--balon-rise', `${riseMs}ms`);
  el.style.setProperty('--balon-delay', `${index * SPAWN_DELAY_STEP_MS}ms`);
  el.style.setProperty('--balon-sway-delay', `${-Math.round(Math.random() * 3000)}ms`);

  // The float wrapper carries the sway and the pop burst, so neither touches
  // the rise transform on the button itself.
  const float = document.createElement('span');
  float.className = 'balon__float';
  const body = document.createElement('span');
  body.className = 'balon__body';
  const img = document.createElement('img');
  img.className = 'balon__photo';
  img.alt = '';
  img.draggable = false;
  setPhotoSource(img, obj);
  body.appendChild(img);
  float.appendChild(body);
  el.appendChild(float);

  // Keyboard and assistive clicks (detail 0) still pop the balloon they are
  // fired on. A real finger or mouse is handled on pointer-DOWN, so its click
  // (detail 1) must not pop a second time.
  el.addEventListener('click', (event) => {
    if (event.detail === 0) onBalloonTapCb?.(balloon.id, el, event);
  });
  // The rise animation ending means the balloon drifted past the top edge —
  // no penalty, the game loop quietly spawns a replacement.
  el.addEventListener('animationend', (event) => {
    if (event.animationName === 'balon-rise') {
      onBalloonEscapedCb?.(balloon.id, el);
    } else if (event.animationName === 'balon-pop') {
      el.remove();
    }
  });
  sky.appendChild(el);
  return el;
}

// Pop animation: the balloon bursts (the burst plays on the float wrapper);
// the animationend handler removes the balloon when it ends.
export function popBalloonElement(id) {
  const el = balloonElement(id);
  if (el) el.classList.add('balon--pop');
}

// Quiet removal for an escaped balloon (it is already above the screen).
export function removeBalloonElement(id) {
  balloonElement(id)?.remove();
}

// Clear every balloon from the sky (used when the milestone takes over).
export function clearBalloons() {
  if (!sky) return;
  sky.querySelectorAll('.balon').forEach((el) => el.remove());
}

export function balloonCount() {
  return sky ? sky.querySelectorAll('.balon').length : 0;
}

export function setPhase(phase, pops = 0) {
  if (!stage) return;
  stage.dataset.phase = phase;
  stage.dataset.pops = String(pops);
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

// No playable photos: swap the sky for a short hint with an admin link. The
// long-press corner is the way back to the Game Picker (index.js).
export function showEmptyState() {
  if (!stage) return;
  clearBalloons();
  hideMilestone();
  sky?.classList.add('hidden');
  const empty = document.createElement('div');
  empty.className = 'balon-empty';
  empty.innerHTML = `
    <h2>Belum ada foto untuk balon</h2>
    <p>Nyalakan minimal 1 objek lewat mode admin.</p>
    <a href="?mode=admin">Buka Admin</a>
  `;
  stage.appendChild(empty);
}

// ---- Touch anywhere pops ----------------------------------------------------

// A finger (or the pressed mouse button) lands on the sky: remember it and pop
// whatever is under it right away.
function onSkyPointerDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  popAt(e.clientX, e.clientY, e);
  startPointerWatch();
}

// A finger that is already down moves: pop whatever it slides onto.
function onTrackedPointerMove(e) {
  if (!activePointers.has(e.pointerId)) return;
  // A mouse pointer only pops while its button is held, never by hovering.
  if (e.pointerType === 'mouse' && e.buttons === 0) {
    onTrackedPointerEnd(e);
    return;
  }
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  popAt(e.clientX, e.clientY, e);
}

function onTrackedPointerEnd(e) {
  activePointers.delete(e.pointerId);
  if (activePointers.size === 0) stopPointerTracking();
}

// While a pointer is down, look every frame: balloons rise under a finger
// that rests still, and that fires no pointer event of its own.
function startPointerWatch() {
  if (watchFrameId != null) return;
  const look = () => {
    watchFrameId = null;
    if (activePointers.size === 0) return;
    activePointers.forEach((pos) => popAt(pos.x, pos.y, null));
    if (activePointers.size > 0) watchFrameId = requestAnimationFrame(look);
  };
  watchFrameId = requestAnimationFrame(look);
}

function stopPointerTracking() {
  activePointers.clear();
  if (watchFrameId == null) return;
  cancelAnimationFrame(watchFrameId);
  watchFrameId = null;
}

// Pop the balloon under a point of the screen. A popped balloon already lets
// touches pass through it (.balon--pop), so it is never hit twice. The id is
// stored on the element as text, so it goes back to the game state as the
// number it compares ids with.
function popAt(x, y, event) {
  const el = document.elementFromPoint(x, y);
  const balloon = el?.closest?.('.balon');
  if (!balloon || !sky?.contains(balloon)) return;
  onBalloonTapCb?.(Number(balloon.dataset.balloonId), balloon, event);
}

function balloonElement(id) {
  if (!sky) return null;
  return sky.querySelector(`.balon[data-balloon-id="${id}"]`);
}

function revokeUrls(urls) {
  urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch {} });
}

// Photo source, the same rule as TepuQ Cari's cards: a custom imageBlob wins
// (temporary object URL, revoked when the stage is cleared), otherwise the
// stored imageUrl. A missing or broken image falls back to the placeholder.
function setPhotoSource(img, obj) {
  let src = null;
  if (obj.imageBlob) {
    src = URL.createObjectURL(obj.imageBlob);
    objectUrls.push(src);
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
