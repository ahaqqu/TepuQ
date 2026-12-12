// DOM rendering for TepuQ Musik (xylophone echo): the five rainbow bars, the
// little note that bounces above the bar being played, and the shared stage
// furniture (back button, replay button, milestone celebration —
// src/play-kit/stage.js). The stage is the #musikStage container.
// src/styles/musik.css targets this DOM exactly, so the element/class names
// here are the stylesheet contract.

import { buildStage, clearStage } from '../play-kit/stage.js';
import { BARS } from './game-state.js';

let stage = null;

//   onBarTouch(barId, event)  a bar was touched. Reported on pointer-DOWN:
//                             an instrument must sound the instant it is
//                             touched, like TepuQ Balon's balloons.
export function initMusikRenderer(container, { onBackToMenu, onReplay, onBarTouch } = {}) {
  const handle = buildStage(container, { onBackToMenu, onReplay });
  stage = container;

  const board = document.createElement('div');
  board.className = 'musik-board';

  const note = document.createElement('div');
  note.className = 'musik-note';
  note.setAttribute('aria-hidden', 'true');
  note.textContent = '♪';

  const bars = document.createElement('div');
  bars.className = 'musik-bars';
  BARS.forEach((bar, index) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'musik-bar';
    el.dataset.bar = bar.id;
    el.style.setProperty('--bar', bar.color);
    el.style.setProperty('--bar-index', String(index));
    const label = document.createElement('span');
    label.className = 'musik-bar__label';
    label.textContent = bar.id;
    el.appendChild(label);
    el.addEventListener('pointerdown', (event) => onBarTouch?.(bar.id, event));
    bars.appendChild(el);
  });

  board.append(note, bars);
  handle.play.appendChild(board);

  return {
    ...handle,
    lightBar,
    hintBar,
    clearHints,
  };
}

export function clearMusikStage() {
  clearStage(stage);
  stage = null;
}

// Light a bar while it sounds; the little note bounces above it.
export function lightBar(barId, on) {
  const bar = barElement(barId);
  if (!bar) return;
  bar.classList.toggle('musik-bar--lit', Boolean(on));
  const note = stage.querySelector('.musik-note');
  if (!note) return;
  if (on) {
    note.style.setProperty('--bar-index', bar.style.getPropertyValue('--bar-index'));
    note.classList.add('musik-note--on');
  } else if (!stage.querySelector('.musik-bar--lit')) {
    // Hide the note only when no bar is lit any more.
    note.classList.remove('musik-note--on');
  }
}

// Make a bar glow until it is touched (the hint after a wrong bar).
export function hintBar(barId, on) {
  barElement(barId)?.classList.toggle('musik-bar--hint', Boolean(on));
}

export function clearHints() {
  stage?.querySelectorAll('.musik-bar--hint').forEach((el) => el.classList.remove('musik-bar--hint'));
}

function barElement(barId) {
  return stage ? stage.querySelector(`.musik-bar[data-bar="${barId}"]`) : null;
}
