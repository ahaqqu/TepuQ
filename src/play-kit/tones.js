// Synthesised tones for the play-kit games (TepuQ Hitung's counting notes,
// TepuQ Musik's xylophone). WebAudio oscillators, so no sound files are
// needed. Audio must never break a game: every entry point swallows errors and
// simply stays silent when WebAudio is missing or still locked.

let audioCtx = null;

// Create the AudioContext on first use and resume it when the browser has it
// suspended. Browsers only start audio after a user gesture, so games call
// this when they start (from the picker's tap) and again on the first touch.
// Returns the context, or null when WebAudio is unavailable.
export function unlockToneAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

// Ring one note. `delay` is in seconds from now, `volume` 0..1.
export function playNote(freq, { duration = 0.45, delay = 0, volume = 0.35 } = {}) {
  const ac = unlockToneAudio();
  if (!ac || !(freq > 0)) return;
  try {
    const t = ac.currentTime + Math.max(0, delay);
    // A soft xylophone-like ring: the sine plus a quiet third harmonic, each
    // with a quick attack and a smooth decay.
    const partials = [[1, volume], [3, volume * 0.18]];
    partials.forEach(([multiplier, peak]) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * multiplier;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    });
  } catch {
    // Audio is never allowed to break the game.
  }
}
