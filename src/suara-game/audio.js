// TepuQ Suara's sounds and photos: the built-in pack under
// public/assets/suara/ (CC0, see docs/assets-sources.md). Each sound is one
// short mono MP3, played through its own HTMLAudioElement so a clip can be
// replayed at once. Audio must never break the game: a clip that cannot play
// is simply silent, and the game loop keeps time from the pack's `ms`.

import { DB_VERSION } from '../config.js';
import { SOUND_PACK } from './game-state.js';

const clips = new Map(); // pack id -> HTMLAudioElement

// Root-absolute (the game also runs on /tepuq/suara) and versioned like the
// starter photos, so a changed clip is never served stale from the cache.
export function suaraAsset(id, ext) {
  return `/assets/suara/${id}.${ext}?v=${DB_VERSION}`;
}

function clip(id) {
  let el = clips.get(id);
  if (!el) {
    el = new Audio(suaraAsset(id, 'mp3'));
    el.preload = 'auto';
    el.volume = 0.9;
    clips.set(id, el);
  }
  return el;
}

// iOS only lets an audio element start inside a user gesture, the first time
// for each element. The Game Picker calls this from its tap (before the first
// await): every clip plays muted for a moment, which also loads them all.
export function unlockSuaraAudio() {
  for (const { id } of SOUND_PACK) {
    const el = clip(id);
    el.muted = true;
    el.play()
      .catch(() => {})
      .finally(() => {
        // Still muted: the round has not taken this clip over.
        if (!el.muted) return;
        el.pause();
        el.currentTime = 0;
        el.muted = false;
      });
  }
}

// Play a clip from its start. Any other clip keeps playing: the loop only
// ever wants one at a time because it keeps time itself.
export function playClip(id) {
  const el = clip(id);
  el.muted = false;
  el.currentTime = 0;
  el.play().catch(() => {});
}

// Stop every clip (leaving the game).
export function stopClips() {
  clips.forEach((el) => {
    el.muted = false;
    el.pause();
  });
}
