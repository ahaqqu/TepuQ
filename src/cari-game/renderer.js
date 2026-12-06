// DOM rendering for TepuQ Cari (listen-and-find): back button, "listen
// again" prompt, the photo card board, and the milestone celebration, all
// built inside the #cariStage container. src/styles/cari.css targets this DOM
// exactly, so the element/class names here are the stylesheet contract.

import { gridFor, fitTileSize } from './game-state.js';
import { createCariSelectionTracker } from './selection.js';
import { getPlaceholder } from '../utils.js';

// Toddler-safe selection (see ./selection.js): photos are chosen where a
// finger LIFTS, and only when that finger is the only one on the screen.
const selection = createCariSelectionTracker();

let stage = null;
let backBtn = null;
let topArea = null;
let promptBtn = null;
let boardArea = null;
let board = null;
let celebration = null;
let milestoneLine = null;
let onCardTapCb = null;
let onReplayCb = null;
let onBackToMenuCb = null;
let objectUrls = []; // blob object URLs created for card photos, revoked on clear

// Stagger the cards' entrance animation by 80ms each (--cari-delay in cari.css).
const CARD_DELAY_STEP_MS = 80;

export function initCariRenderer(container, { onCardTap, onReplay, onBackToMenu } = {}) {
  onCardTapCb = onCardTap;
  onReplayCb = onReplay;
  onBackToMenuCb = onBackToMenu;
  stage = container;
  clearCariStage();
  selection.reset();

  // Selection listens for presses anywhere on the stage (a finger may start
  // on empty space and slide onto a photo) and decides on release. pointerup
  // is also tracked on window so a finger lifted past the stage edge still
  // resolves. Native clicks keep working: nothing here preventDefaults.
  stage.addEventListener('pointerdown', onStagePointerDown);
  window.addEventListener('pointerup', onStagePointerUp);
  window.addEventListener('pointercancel', onStagePointerCancel);

  // Back-to-menu button (top-left, toddler-safe minimum size).
  backBtn = document.createElement('button');
  backBtn.className = 'cari-back-btn';
  backBtn.textContent = '‹ Menu';
  backBtn.addEventListener('click', () => onBackToMenuCb?.());
  stage.appendChild(backBtn);

  // Prompt row: the speaker button replays the target word on tap.
  topArea = document.createElement('div');
  topArea.className = 'cari-top';
  promptBtn = document.createElement('button');
  promptBtn.type = 'button';
  promptBtn.className = 'cari-prompt';
  promptBtn.setAttribute('aria-label', 'Dengar lagi');
  const icon = document.createElement('span');
  icon.className = 'cari-prompt-icon';
  icon.textContent = '🔊';
  promptBtn.appendChild(icon);
  promptBtn.addEventListener('click', () => onReplayCb?.());
  topArea.appendChild(promptBtn);
  stage.appendChild(topArea);

  // Board area: the photo cards the toddler chooses from.
  boardArea = document.createElement('div');
  boardArea.className = 'cari-board-area';
  board = document.createElement('div');
  board.className = 'cari-board';
  boardArea.appendChild(board);
  stage.appendChild(boardArea);

  // Milestone celebration overlay (hidden between celebrations).
  celebration = document.createElement('div');
  celebration.className = 'cari-celebration hidden';
  celebration.innerHTML = `
    <div class="cari-celebration__emoji">🎉</div>
    <div class="cari-celebration__text"><span class="cari-celebration__line">Kamu hebat!</span></div>
  `;
  milestoneLine = celebration.querySelector('.cari-celebration__line');
  stage.appendChild(celebration);
}

export function clearCariStage() {
  unbindSelection();
  revokeUrls(objectUrls);
  objectUrls = [];
  if (stage) {
    stage.innerHTML = '';
    stage.removeAttribute('data-phase');
    stage.removeAttribute('data-successes');
  }
  backBtn = null;
  topArea = null;
  promptBtn = null;
  boardArea = null;
  board = null;
  celebration = null;
  milestoneLine = null;
}

// Render one round: size the grid, then append one photo card per board id.
export function renderRound(state) {
  if (!stage || !board) return;
  removeCards();
  const { cols, rows } = gridFor(state.cardIds.length, isPortrait());
  board.style.setProperty('--cari-cols', String(cols));
  board.style.setProperty('--cari-rows', String(rows));
  state.cardIds.forEach((id, index) => {
    const obj = state.pool.find((o) => o.id === id);
    if (obj) board.appendChild(createCard(obj, index));
  });
  // Measure only after the board is actually laid out.
  requestAnimationFrame(() => layoutBoard(state));
}

// Compute the tile size in real pixels (also called on rotate, so turning the
// phone re-lays the grid out).
export function layoutBoard(state) {
  if (!stage || !boardArea || !state?.cardIds?.length) return;
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const gap = Math.round(vmin * 0.025);
  const rect = boardArea.getBoundingClientRect();
  const { cols, rows } = gridFor(state.cardIds.length, isPortrait());
  const tile = fitTileSize({ width: rect.width, height: rect.height }, cols, rows, gap);
  stage.style.setProperty('--cari-tile', `${tile}px`);
  stage.style.setProperty('--cari-gap', `${gap}px`);
  board.style.setProperty('--cari-cols', String(cols));
  board.style.setProperty('--cari-rows', String(rows));
}

export function isPortrait() {
  return window.innerHeight > window.innerWidth;
}

export function markCorrect(card) {
  card.classList.add('cari-card--correct');
  board?.classList.add('cari-board--done');
}

export function markWrong(card) {
  card.classList.add('cari-card--wrong');
}

export function setPhase(phase, successes = 0) {
  if (!stage) return;
  stage.dataset.phase = phase;
  stage.dataset.successes = String(successes);
}

export function setPromptActive(active) {
  promptBtn?.classList.toggle('cari-prompt--speaking', active);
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

// No playable photos: swap the board for a short hint with an admin link.
// The back button stays so the parent can leave.
export function showEmptyState() {
  if (!stage) return;
  removeCards();
  hideMilestone();
  topArea?.classList.add('hidden');
  boardArea?.classList.add('hidden');
  const empty = document.createElement('div');
  empty.className = 'cari-empty';
  empty.innerHTML = `
    <h2>Belum ada foto untuk dicari</h2>
    <p>Nyalakan minimal 2 objek lewat mode admin.</p>
    <a href="?mode=admin">Buka Admin</a>
  `;
  stage.appendChild(empty);
}

// Remove the current round's cards and free their blob object URLs.
function removeCards() {
  if (!board) return;
  revokeUrls(objectUrls);
  objectUrls = [];
  board.innerHTML = '';
  board.classList.remove('cari-board--done');
}

function revokeUrls(urls) {
  urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch {} });
}

function createCard(obj, index) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'cari-card';
  card.dataset.objectId = obj.id;
  card.setAttribute('aria-label', obj.name || '');
  card.style.setProperty('--cari-delay', `${index * CARD_DELAY_STEP_MS}ms`);
  const img = document.createElement('img');
  img.className = 'cari-photo';
  img.alt = '';
  img.draggable = false;
  setPhotoSource(img, obj);
  card.appendChild(img);
  return card;
}

// ---- Release-based selection (toddler-safe) --------------------------------
// Toddlers touch with several fingers at once and their fingers slide, so a
// photo is never chosen on touch-down or on click: the tracker (selection.js)
// decides on pointerup, where the finger lifted, and only when that finger
// was the only one on the screen.

function onStagePointerDown(e) {
  // Same guard as the drag engine: only the left mouse button counts.
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  selection.down(e.pointerId);
}

function onStagePointerUp(e) {
  if (!selection.up(e.pointerId)) return;
  // Where the finger LIFTED decides, so a finger that slid onto a photo from
  // empty space still finds it.
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const card = el?.closest?.('.cari-card');
  if (card) onCardTapCb?.(card.dataset.objectId, card, e);
}

function onStagePointerCancel(e) {
  selection.cancel(e.pointerId);
}

function unbindSelection() {
  stage?.removeEventListener('pointerdown', onStagePointerDown);
  window.removeEventListener('pointerup', onStagePointerUp);
  window.removeEventListener('pointercancel', onStagePointerCancel);
  selection.reset();
}


// Photo source, the same rule as TepuQ Gambar's cards: a custom imageBlob wins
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
