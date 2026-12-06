// DOM rendering for TepuQ Balon (balloon pop): back button, the sky where
// photo balloons float up, and the milestone celebration, all built inside
// the #balonStage container. src/styles/balon.css targets this DOM exactly,
// so the element/class names here are the stylesheet contract.

import { getPlaceholder } from '../utils.js';

let stage = null;
let backBtn = null;
let sky = null;
let celebration = null;
let milestoneLine = null;
let onBalloonTapCb = null;
let onBalloonEscapedCb = null;
let onBackToMenuCb = null;
let objectUrls = []; // blob object URLs created for balloon photos, revoked on clear

// Balloons enter one after another (--balon-delay in balon.css): the first is
// up already, the next ones follow so the sky never starts empty.
const SPAWN_DELAY_STEP_MS = 1400;
// Horizontal spawn window (% of the sky width). The balloon's own CSS pulls
// the lane back (min() against 100% - --balon-size), so even the widest
// breakpoint size never hangs off the right edge.
const X_MIN_PCT = 4;
const X_MAX_PCT = 74;

export function initBalonRenderer(container, { onBalloonTap, onBalloonEscaped, onBackToMenu } = {}) {
  onBalloonTapCb = onBalloonTap;
  onBalloonEscapedCb = onBalloonEscaped;
  onBackToMenuCb = onBackToMenu;
  stage = container;
  clearBalonStage();

  // Back-to-menu button (top-left, same look as the other games').
  backBtn = document.createElement('button');
  backBtn.className = 'balon-back-btn';
  backBtn.textContent = '‹ Menu';
  backBtn.addEventListener('click', () => onBackToMenuCb?.());
  stage.appendChild(backBtn);

  // The sky: balloons drift up through this layer.
  sky = document.createElement('div');
  sky.className = 'balon-sky';
  stage.appendChild(sky);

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
  revokeUrls(objectUrls);
  objectUrls = [];
  if (stage) {
    stage.innerHTML = '';
    stage.removeAttribute('data-phase');
    stage.removeAttribute('data-pops');
  }
  backBtn = null;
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

  el.addEventListener('click', (event) => onBalloonTapCb?.(balloon.id, el, event));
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

// No playable photos: swap the sky for a short hint with an admin link.
// The back button stays so the parent can leave.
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
