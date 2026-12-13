// DOM rendering for TepuQ Tubuh (find a body part): the mascot, whose body
// parts are the touch targets, and the shared stage furniture (back button,
// replay button, milestone celebration — src/play-kit/stage.js). The stage is
// the #tubuhStage container. src/styles/tubuh.css targets this DOM exactly, so
// the element/class names here are the stylesheet contract.
//
// The mascot is one inline SVG (no image files). Every part is a <g> that
// carries data-part, holds its shapes and an invisible, larger .tb-hit shape
// around them: the hit shape is what a small finger has to reach. Neighbouring
// hit shapes overlap a little, so a lift is resolved to the part whose hit
// shape centre is nearest (partAt).

import { buildStage, clearStage } from '../play-kit/stage.js';

let stage = null;

export function initTubuhRenderer(container, { onBackToMenu, onReplay } = {}) {
  const handle = buildStage(container, { onBackToMenu, onReplay });
  stage = container;
  container.querySelector('.pk-play').innerHTML = MASCOT_SVG;
  return {
    ...handle,
    partAt,
    react,
    hint,
  };
}

export function clearTubuhStage() {
  clearStage(stage);
  stage = null;
}

// The part a lift at (x, y) — viewport coordinates — lands on, or null for
// empty space. Of all the parts whose hit shape covers the point, the one
// whose hit shape centre is nearest wins.
export function partAt(x, y) {
  if (!stage || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  let best = null;
  for (const el of document.elementsFromPoint(x, y)) {
    if (!el.classList?.contains('tb-hit')) continue;
    const r = el.getBoundingClientRect();
    const d = (r.left + r.width / 2 - x) ** 2 + (r.top + r.height / 2 - y) ** 2;
    if (!best || d < best.d) best = { d, part: el.closest('[data-part]')?.dataset.part };
  }
  return best?.part ?? null;
}

// A part reacts to being touched: its animation plays once, also for both
// halves of a paired part (mata, telinga, tangan, kaki, lutut, pipi).
export function react(partId) {
  stage?.querySelectorAll(`.tb-part[data-part="${partId}"]`).forEach((el) => {
    el.classList.remove('tb-react');
    void el.getBoundingClientRect(); // restart the animation when it plays again straight away
    el.classList.add('tb-react');
  });
}

// The asked part pulses (the hint). `partId` null switches every pulse off.
export function hint(partId, on) {
  stage?.querySelectorAll('.tb-part').forEach((el) => {
    el.classList.toggle('tb-hint', Boolean(on) && el.dataset.part === partId);
  });
}

// The mascot, 240 x 440 units: narrow and tall like a phone held upright, so
// it fills the screen. A round brown bear-like creature: hair tuft, round
// ears, a big head, arms with paws, a belly patch, legs with feet. Paired
// parts are two groups with the same data-part.
const MASCOT_SVG = `
<svg class="tubuh-figure" viewBox="0 0 240 440" aria-hidden="true" focusable="false">
  <g class="tb-part" data-part="rambut">
    <ellipse class="tb-hair" cx="99" cy="34" rx="15" ry="19"/>
    <ellipse class="tb-hair" cx="120" cy="22" rx="18" ry="22"/>
    <ellipse class="tb-hair" cx="141" cy="34" rx="15" ry="19"/>
    <ellipse class="tb-hit" cx="120" cy="30" rx="34" ry="28"/>
  </g>
  <g class="tb-part" data-part="telinga">
    <ellipse class="tb-fur" cx="50" cy="58" rx="27" ry="34"/>
    <ellipse class="tb-pink" cx="50" cy="58" rx="14" ry="17"/>
    <circle class="tb-hit" cx="50" cy="58" r="36"/>
  </g>
  <g class="tb-part" data-part="telinga">
    <ellipse class="tb-fur" cx="190" cy="58" rx="27" ry="34"/>
    <ellipse class="tb-pink" cx="190" cy="58" rx="14" ry="17"/>
    <circle class="tb-hit" cx="190" cy="58" r="36"/>
  </g>
  <rect class="tb-fur" x="69" y="230" width="102" height="114" rx="40"/>
  <g class="tb-part" data-part="kaki">
    <rect class="tb-fur" x="88" y="318" width="27" height="80" rx="14"/>
    <ellipse class="tb-paw" cx="99" cy="404" rx="29" ry="22"/>
    <ellipse class="tb-hit" cx="96" cy="404" rx="40" ry="30"/>
  </g>
  <g class="tb-part" data-part="kaki">
    <rect class="tb-fur" x="125" y="318" width="27" height="80" rx="14"/>
    <ellipse class="tb-paw" cx="141" cy="404" rx="29" ry="22"/>
    <ellipse class="tb-hit" cx="144" cy="404" rx="40" ry="30"/>
  </g>
  <g class="tb-part" data-part="lutut">
    <ellipse class="tb-fur-dark" cx="102" cy="362" rx="9" ry="11"/>
    <circle class="tb-hit" cx="102" cy="362" r="28"/>
  </g>
  <g class="tb-part" data-part="lutut">
    <ellipse class="tb-fur-dark" cx="138" cy="362" rx="9" ry="11"/>
    <circle class="tb-hit" cx="138" cy="362" r="28"/>
  </g>
  <g class="tb-part" data-part="perut">
    <ellipse class="tb-belly" cx="120" cy="292" rx="43" ry="42"/>
    <circle class="tb-hit" cx="120" cy="292" r="44"/>
  </g>
  <g class="tb-part" data-part="tangan">
    <path class="tb-arm" d="M80 256 L50 314"/>
    <ellipse class="tb-fur" cx="48" cy="318" rx="20" ry="25"/>
    <ellipse class="tb-paw" cx="46" cy="322" rx="10" ry="13"/>
    <circle class="tb-hit" cx="46" cy="320" r="38"/>
  </g>
  <g class="tb-part" data-part="tangan">
    <path class="tb-arm" d="M160 256 L190 314"/>
    <ellipse class="tb-fur" cx="192" cy="318" rx="20" ry="25"/>
    <ellipse class="tb-paw" cx="194" cy="322" rx="10" ry="13"/>
    <circle class="tb-hit" cx="194" cy="320" r="38"/>
  </g>
  <ellipse class="tb-fur" cx="120" cy="130" rx="83" ry="104"/>
  <ellipse class="tb-belly" cx="120" cy="172" rx="40" ry="42"/>
  <g class="tb-part" data-part="pipi">
    <ellipse class="tb-cheek" cx="70" cy="168" rx="14" ry="13"/>
    <circle class="tb-hit" cx="68" cy="172" r="27"/>
  </g>
  <g class="tb-part" data-part="pipi">
    <ellipse class="tb-cheek" cx="170" cy="168" rx="14" ry="13"/>
    <circle class="tb-hit" cx="172" cy="172" r="27"/>
  </g>
  <g class="tb-part" data-part="mulut">
    <path class="tb-mouth" d="M99 182 Q120 212 141 182"/>
    <ellipse class="tb-hit" cx="120" cy="198" rx="34" ry="24"/>
  </g>
  <g class="tb-part" data-part="hidung">
    <ellipse class="tb-nose" cx="120" cy="158" rx="17" ry="15"/>
    <ellipse class="tb-shine tb-shine--soft" cx="114" cy="153" rx="4" ry="3"/>
    <ellipse class="tb-hit" cx="120" cy="152" rx="28" ry="32"/>
  </g>
  <g class="tb-part" data-part="mata">
    <ellipse class="tb-white" cx="86" cy="112" rx="19" ry="27"/>
    <ellipse class="tb-pupil" cx="88" cy="116" rx="9" ry="11"/>
    <ellipse class="tb-shine" cx="91" cy="111" rx="3" ry="4"/>
    <ellipse class="tb-hit" cx="86" cy="112" rx="29" ry="33"/>
  </g>
  <g class="tb-part" data-part="mata">
    <ellipse class="tb-white" cx="154" cy="112" rx="19" ry="27"/>
    <ellipse class="tb-pupil" cx="152" cy="116" rx="9" ry="11"/>
    <ellipse class="tb-shine" cx="155" cy="111" rx="3" ry="4"/>
    <ellipse class="tb-hit" cx="154" cy="112" rx="29" ry="33"/>
  </g>
</svg>
`;
