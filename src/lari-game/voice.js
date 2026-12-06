// Everything TepuQ Lari says or shouts, in Indonesian, plus the choice of
// text-to-speech voice. Pure: no DOM, no Three.js, so it is unit tested
// directly (tests/unit/lari-voice.test.js). game.js only picks from here.

// Indonesian is always requested explicitly. On iOS Safari that is what makes
// the browser pick an Indonesian voice; elsewhere the default voice reads the
// Indonesian text when no Indonesian voice is installed (same rule as
// src/speech.js).
export const LARI_LANG = 'id-ID';

// The comic word shown over the bunny when it hits an obstacle.
export const HIT_WORDS = {
  puddle: ['BYUR!', 'CIPRAT!', 'ADUH!'],
  block: ['GUBRAK!', 'PLAK!', 'ADUH!'],
  balloon: ['DOR!', 'WIII!', 'ADUH!'],
  cart: ['DUAAR!', 'BRUK!', 'ADUH!'],
};

// What each obstacle is called when the game talks about it.
export const OBSTACLE_NAMES = {
  puddle: 'genangan air',
  block: 'balok mainan',
  balloon: 'balon',
  cart: 'gerobak',
};

// The sentences that may be said after a hit (the game picks one at random).
export function hitSentences(obstacleType) {
  const name = OBSTACLE_NAMES[obstacleType];
  return [
    name ? `Awas, ada ${name}!` : 'Awas, ada halangan!',
    name ? `Aduh! Kena ${name}!` : 'Aduh! Kena sesuatu!',
    'Yuk, lompat atau ganti jalur!',
  ];
}

// The cheer every 10 items picked up.
export const CHEER_WORDS = ['HORE!', 'HEBAT!', 'WOW!', 'KEREN!', 'LUAR BIASA!', 'MANTAP!'];

export function cheerLine(itemCount) {
  return `${Math.floor(itemCount)} benda! Ayo lanjut!`;
}

export function cheerSentences(itemCount) {
  const n = Math.floor(itemCount);
  return [
    `Hore! ${n} benda!`,
    'Wow! Kamu hebat!',
    'Luar biasa! Ayo lanjut!',
    `Hebat! Kamu dapat ${n} benda!`,
  ];
}

// The device's first Indonesian voice, or null when it has none.
export function pickIndonesianVoice(voices) {
  return (voices || []).find((v) => /^id([-_]|$)/i.test(v.lang || '')) || null;
}

// Build the utterance for one Lari sentence. `Utterance` is
// window.SpeechSynthesisUtterance, passed in so this stays testable.
export function buildUtterance(text, voices, Utterance) {
  const u = new Utterance(text);
  u.lang = LARI_LANG;
  const voice = pickIndonesianVoice(voices);
  if (voice) u.voice = voice;
  u.rate = 0.85;
  u.pitch = 1.3;
  u.volume = 1;
  return u;
}
