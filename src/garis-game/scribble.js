// Free drawing for TariQ Garis: a finger paints a rainbow line on a canvas
// and the sponge wipes it. There is nothing to get wrong: every finger that
// touches the pad draws its own line, so a palm resting on the screen only
// adds a mark.

// The line's thickness as a share of the screen's shorter side.
const LINE_VMIN = 3.6;
const RAINBOW_PX = 600; // px of line for the colour to go round once

export function createScribblePad(canvas) {
  const ctx = canvas.getContext('2d');
  const strokes = new Map(); // pointerId -> { x, y } where that finger was last
  let drawn = 0;             // px drawn, for the colour

  // The canvas fills its box; it is sized in device pixels so the line is
  // crisp. Sizing a canvas clears it, which is fine on a screen turn.
  function fit() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokes.clear();
  }

  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onDown(e) {
    // Same guard as the drag engine: only the left mouse button counts.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    strokes.set(e.pointerId, point(e));
  }

  function onMove(e) {
    const last = strokes.get(e.pointerId);
    if (!last) return;
    const p = point(e);
    const dist = Math.hypot(p.x - last.x, p.y - last.y);
    if (dist < 1) return;
    const vmin = Math.min(window.innerWidth, window.innerHeight);
    ctx.strokeStyle = `hsl(${(drawn / RAINBOW_PX) * 360} 95% 55%)`;
    ctx.lineWidth = (vmin * LINE_VMIN) / 100;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    drawn += dist;
    strokes.set(e.pointerId, p);
  }

  function onUp(e) {
    strokes.delete(e.pointerId);
  }

  canvas.addEventListener('pointerdown', onDown);
  // Moves and lifts are followed on window, so a finger that slides off the
  // pad or is lifted past its edge still ends its line.
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', fit);

  return {
    // Show the pad, sized afresh (the screen may have turned meanwhile).
    show() {
      canvas.classList.remove('hidden');
      fit();
    },
    hide() {
      canvas.classList.add('hidden');
      strokes.clear();
    },
    // The sponge: everything gone at once.
    wipe() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      strokes.clear();
      drawn = 0;
    },
    destroy() {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', fit);
    },
  };
}
