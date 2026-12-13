// DOM rendering for TepuQ Suara (listen and match a sound): the board of
// three photos and the shared stage furniture (back button, replay button,
// milestone celebration — src/play-kit/stage.js). The stage is the
// #suaraStage container. src/styles/suara.css targets this DOM exactly, so
// the element/class names here are the stylesheet contract.

import { buildStage, clearStage } from '../play-kit/stage.js';
import { gridFor, fitTileSize } from '../cari-game/game-state.js';
import { board } from './game-state.js';
import { suaraAsset } from './audio.js';

let stage = null;
let area = null;
let boardEl = null;
let replayBtn = null;

// Stagger the cards' entrance animation by 80ms each (--su-delay in suara.css).
const CARD_DELAY_STEP_MS = 80;
const MAX_TILE = 300;      // px — bigger screens get air, not giant photos
const GAP_VMIN = 2.5;      // space between two photos, as a share of the short side

export function initSuaraRenderer(container, { onBackToMenu, onReplay } = {}) {
  const handle = buildStage(container, { onBackToMenu, onReplay });
  stage = container;
  replayBtn = container.querySelector('.pk-replay');
  area = document.createElement('div');
  area.className = 'su-board-area';
  boardEl = document.createElement('div');
  boardEl.className = 'su-board';
  area.appendChild(boardEl);
  handle.play.appendChild(area);
  return {
    ...handle,
    renderRound,
    layout,
    react,
    hint,
    setSoundPlaying,
  };
}

export function clearSuaraStage() {
  clearStage(stage);
  stage = null;
  area = null;
  boardEl = null;
  replayBtn = null;
}

// Render one round: one photo card per board id. The size is worked out only
// once the board is in the document (layout).
export function renderRound(state) {
  if (!stage || !boardEl) return;
  removeCards();
  board(state).forEach((sound, index) => boardEl.appendChild(createCard(sound, index)));
  requestAnimationFrame(() => layout(state));
}

// The photo size in real pixels (also called on rotate): the same board maths
// as TepuQ Cari — one row in landscape, a column of three in portrait — so
// the three photos fill the room below the buttons.
export function layout(state) {
  if (!stage || !area || !state?.cardIds?.length) return;
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const gap = Math.round((vmin * GAP_VMIN) / 100);
  const { cols, rows } = gridFor(state.cardIds.length, window.innerHeight > window.innerWidth);
  const rect = area.getBoundingClientRect();
  const tile = Math.min(
    MAX_TILE,
    fitTileSize({ width: rect.width, height: rect.height }, cols, rows, gap),
  );
  stage.style.setProperty('--su-tile', `${tile}px`);
  stage.style.setProperty('--su-gap', `${gap}px`);
  stage.style.setProperty('--su-cols', String(cols));
}

// A photo reacts to being tapped: the asked one answers (a hop), another one
// is named (a wiggle).
export function react(card, answered) {
  if (!card) return;
  card.classList.remove('su-card--answer', 'su-card--named');
  void card.getBoundingClientRect(); // restart the animation when it plays again straight away
  card.classList.add(answered ? 'su-card--answer' : 'su-card--named');
}

// The hint: the asked photo pulses. `soundId` null switches every pulse off.
export function hint(soundId) {
  boardEl?.querySelectorAll('.su-card').forEach((el) => {
    el.classList.toggle('su-card--hint', Boolean(soundId) && el.dataset.sound === soundId);
  });
}

// The speaker icon bounces while the asked sound plays.
export function setSoundPlaying(on) {
  replayBtn?.classList.toggle('su-speaking', on);
}

function removeCards() {
  if (!boardEl) return;
  boardEl.innerHTML = '';
}

function createCard(sound, index) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'su-card';
  card.dataset.sound = sound.id;
  card.setAttribute('aria-label', sound.name);
  card.style.setProperty('--su-delay', `${index * CARD_DELAY_STEP_MS}ms`);
  const img = document.createElement('img');
  img.className = 'su-photo';
  img.alt = '';
  img.draggable = false;
  img.src = suaraAsset(sound.id, 'webp');
  card.appendChild(img);
  return card;
}
