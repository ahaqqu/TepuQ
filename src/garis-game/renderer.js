// DOM rendering for TariQ Garis (slide a car along a road): the scene with
// the road, the rainbow trail, the house and the car; the two tools (crayon
// and sponge); the scribble pad; and the shared stage furniture (back button,
// milestone celebration — src/play-kit/stage.js). The stage is the
// #garisStage container. src/styles/garis.css targets this DOM exactly, so
// the element/class names here are the stylesheet contract.
//
// The scene is one inline SVG whose viewBox is the play area in pixels, so a
// finger's position and the road's points share one coordinate system.

import { buildStage, clearStage } from '../play-kit/stage.js';
import { fitRoad, drivenRoad } from './game-state.js';
import { roadPath, pointOnRoad } from './path.js';
import { createScribblePad } from './scribble.js';

let stage = null;
let scene = null;
let svg = null;
let trail = null;
let trailD = '';   // the path the trail is painted on (it changes when a circle is taken the other way)
let house = null;
let car = null;
let ghost = null;
let toolBtn = null;
let spongeBtn = null;
let scribble = null;

// A top-view car, drawn facing right around its middle: 44 x 30 units. The
// shapes sit in an inner group so a CSS animation can move the whole car
// without touching the group that places it.
const CAR_SVG = `
  <rect class="ga-car__tyre" x="-15" y="-15" width="9" height="5" rx="2"/>
  <rect class="ga-car__tyre" x="7" y="-15" width="9" height="5" rx="2"/>
  <rect class="ga-car__tyre" x="-15" y="10" width="9" height="5" rx="2"/>
  <rect class="ga-car__tyre" x="7" y="10" width="9" height="5" rx="2"/>
  <rect class="ga-car__body" x="-22" y="-13" width="44" height="26" rx="9"/>
  <rect class="ga-car__glass" x="-18" y="-9" width="8" height="18" rx="3"/>
  <rect class="ga-car__glass" x="-4" y="-10" width="12" height="20" rx="4"/>
  <circle class="ga-car__light" cx="21" cy="-7" r="2.4"/>
  <circle class="ga-car__light" cx="21" cy="7" r="2.4"/>
`;
// A little house, drawn upright around its middle: 68 wide, 60 tall (the
// same inner-group trick as the car).
const HOUSE_SVG = `
  <path class="ga-house__roof" d="M-34 0 L0 -32 L34 0 Z"/>
  <rect class="ga-house__wall" x="-26" y="-2" width="52" height="30" rx="3"/>
  <rect class="ga-house__window" x="6" y="6" width="12" height="11" rx="2"/>
  <rect class="ga-house__window" x="-18" y="6" width="12" height="11" rx="2"/>
  <rect class="ga-house__door" x="-5" y="10" width="10" height="18" rx="3"/>
`;
// The car is this share of the road's width long; the house this share wide.
const CAR_SCALE = 56;
const HOUSE_SCALE = 48;

export function initGarisRenderer(container, { onBackToMenu, onTogglePad, onWipe } = {}) {
  const handle = buildStage(container, { onBackToMenu });
  stage = container;

  scene = document.createElement('div');
  scene.className = 'ga-scene';
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ga-svg');
  scene.appendChild(svg);
  handle.play.appendChild(scene);

  const pad = document.createElement('canvas');
  pad.className = 'ga-pad hidden';
  pad.setAttribute('aria-label', 'Coret-coret');
  handle.play.appendChild(pad);
  scribble = createScribblePad(pad);

  // The crayon swaps the road for the scribble pad; the sponge (only on the
  // pad) wipes it. Both sit top-right, where the other games keep the speaker.
  toolBtn = makeTool('ga-tool--crayon', '🖍️', 'Coret-coret', onTogglePad);
  spongeBtn = makeTool('ga-tool--sponge', '🧽', 'Hapus coretan', onWipe);
  spongeBtn.classList.add('hidden');

  return {
    ...handle,
    renderRoad,
    draw,
    drawGhost,
    demo,
    hint,
    arrive,
    setScribble,
    wipe: () => scribble?.wipe(),
  };
}

export function clearGarisStage() {
  scribble?.destroy();
  scribble = null;
  clearStage(stage);
  stage = null;
  scene = null;
  svg = null;
  trail = null;
  trailD = '';
  house = null;
  car = null;
  ghost = null;
  toolBtn = null;
  spongeBtn = null;
}

// Lay the current road out on screen and draw the whole scene: the road, the
// house at its end and the car where the game says it is.
export function renderRoad(state) {
  if (!stage || !svg) return;
  const play = stage.querySelector('.pk-play').getBoundingClientRect();
  fitRoad(state, {
    x: play.left,
    y: play.top,
    width: play.width,
    height: play.height,
    top: toolBtn.getBoundingClientRect().bottom,
  });
  const { road, width } = state;
  const points = road.points;
  const start = points[0];
  const end = points[points.length - 1];
  // The house stands a little past the end of the road, in the direction the
  // road arrives from.
  const out = unit(end[0] - points[points.length - 2][0], end[1] - points[points.length - 2][1]);
  const d = roadPath(road);
  svg.setAttribute('viewBox', `0 0 ${play.width} ${play.height}`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="ga-rainbow" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${play.width}" y2="${play.height}">
        <stop offset="0" stop-color="#ff5a5f"/>
        <stop offset="0.2" stop-color="#ff9f1c"/>
        <stop offset="0.4" stop-color="#ffe066"/>
        <stop offset="0.6" stop-color="#7ed957"/>
        <stop offset="0.8" stop-color="#4cc9f0"/>
        <stop offset="1" stop-color="#b388eb"/>
      </linearGradient>
    </defs>
    <path class="ga-road" d="${d}"/>
    <path class="ga-line" d="${d}"/>
    <path class="ga-trail" d="${d}"/>
    <g class="ga-house" transform="translate(${end[0] + out.x * width * 0.25} ${end[1] + out.y * width * 0.25}) scale(${width / HOUSE_SCALE})"><g class="ga-house__all">${HOUSE_SVG}</g></g>
    <g class="ga-ghost"><g class="ga-car__all">${CAR_SVG}</g></g>
    <g class="ga-car" transform="translate(${start[0]} ${start[1]}) scale(${width / CAR_SCALE})"><g class="ga-car__all">${CAR_SVG}</g></g>
  `;
  svg.querySelector('.ga-road').style.strokeWidth = width;
  const line = svg.querySelector('.ga-line');
  line.style.strokeWidth = width * 0.05;
  line.style.strokeDasharray = `${width * 0.03} ${width * 0.2}`;
  trail = svg.querySelector('.ga-trail');
  trailD = d;
  trail.style.strokeWidth = width * 0.55;
  house = svg.querySelector('.ga-house');
  car = svg.querySelector('.ga-car');
  ghost = svg.querySelector('.ga-ghost');
  hint(state.hint);
  draw(state);
}

// Put the car, and the trail it has painted so far, where the game says.
export function draw(state) {
  if (!trail || !car) return;
  const road = drivenRoad(state);
  if (road.closed && trailD !== roadPath(road)) {
    trailD = roadPath(road);
    trail.setAttribute('d', trailD);
  }
  trail.style.strokeDasharray = `${state.progress} ${road.length + 20}`;
  place(car, road, state.progress, state.width / CAR_SCALE);
}

// The ghost car, `along` pixels down the road, painting a faint trail.
export function drawGhost(state, along) {
  if (!ghost) return;
  draw(state);
  const road = drivenRoad(state);
  trail.style.strokeDasharray = `${along} ${road.length + 20}`;
  place(ghost, road, along, state.width / CAR_SCALE);
}

// A demo is running: the ghost car shows and the trail it paints is faint.
export function demo(on) {
  scene?.classList.toggle('ga-scene--demo', Boolean(on));
}

// The hint: the car pulses.
export function hint(on) {
  car?.classList.toggle('ga-car--hint', Boolean(on));
}

// The car is home: the windows light up until the next road is drawn.
export function arrive() {
  house?.classList.add('ga-house--lit');
}

// Swap the road for the scribble pad and back. The pad is sized each time it
// shows (a canvas starts out 300 x 150 whatever its box on screen).
export function setScribble(on) {
  if (!stage) return;
  if (on) scribble?.show();
  else scribble?.hide();
  scene.classList.toggle('hidden', on);
  spongeBtn.classList.toggle('hidden', !on);
  toolBtn.textContent = on ? '🚗' : '🖍️';
  toolBtn.setAttribute('aria-label', on ? 'Antar mobil' : 'Coret-coret');
}

function place(el, road, along, scale) {
  const p = pointOnRoad(road, along);
  el.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.angle}) scale(${scale})`);
}

function unit(x, y) {
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

function makeTool(className, text, label, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  // The same look and place as the play kit's speaker button.
  btn.className = `pk-replay ga-tool ${className}`;
  btn.textContent = text;
  btn.setAttribute('aria-label', label);
  btn.addEventListener('click', () => onClick?.());
  stage.appendChild(btn);
  return btn;
}
