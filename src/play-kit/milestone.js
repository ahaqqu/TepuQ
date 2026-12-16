// The milestone celebration shared by the play-kit games (TepuQ Hitung,
// TepuQ Musik). It mirrors TepuQ Balon's (src/balon-game/index.js) exactly:
// confetti now and in two waves, a personalised "Kamu hebat!" overlay, the
// voice at a fixed moment, the victory fanfare once the voice ends, and the
// game resumes when the pause is over. Every step is scheduled with the game's
// own timers (src/play-kit/timers.js), so destroying the game cancels the rest.

import { fetchCurrentUser } from '../sync-client.js';
import { fireConfetti } from '../confetti.js';
import { speak, playVictoryChime } from '../speech.js';

export const MILESTONE_SPEAK_MS = 1600;   // the congratulation starts this far into the milestone
export const MILESTONE_PAUSE_MS = 10000;  // the milestone lasts this long, the same as the other games'

//   timers          the game's createTimers() instance
//   speechSettings  the shared speech settings (rate/pitch/volume)
//   point           { x, y } for the first confetti burst (omit for the centre)
//   showMilestone   shows the overlay (built with an optional starting text)
//   setMilestoneText  changes the overlay's line
//   onDone          called when the pause is over
export function celebrateMilestone({
  timers, speechSettings = {}, point = null, showMilestone, setMilestoneText, onDone,
}) {
  showMilestone('Kamu hebat!');
  try { fireConfetti(point?.x ?? null, point?.y ?? null); } catch {}
  // Two full-screen follow-up waves.
  [700, 1400].forEach((ms) => {
    timers.later(ms, () => { try { fireConfetti(); } catch {} });
  });

  // Personalise the text once /api/me answers (a network error never breaks
  // the celebration).
  let user = null;
  fetchCurrentUser()
    .then((name) => {
      if (timers.destroyed) return;
      user = name;
      setMilestoneText(user ? `Kamu hebat, ${user}!` : 'Kamu hebat!');
    })
    .catch(() => {});

  // The voice congratulates at a FIXED moment so it always lands inside the
  // pause (with the name only if /api/me answered by then); the fanfare plays
  // once the voice ends.
  timers.later(MILESTONE_SPEAK_MS, () => {
    const text = user ? `Kamu hebat, ${user}!` : 'Kamu hebat!';
    speak(text, speechSettings, () => {
      // stopSpeech() in a game's destroy fires onend: never cheer over the menu.
      if (timers.destroyed) return;
      try { playVictoryChime(); } catch {}
    });
  });
  timers.later(MILESTONE_PAUSE_MS, onDone);
}
