// Top-level Game Picker: shows the installed games (TepuQ Gambar, TepuQ Cari,
// TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Tembak) and routes the player
// into the chosen game. This is the first menu level; TepuQ Gambar then shows
// its existing Bebas/Target sub-picker (mode-manager.js). TepuQ Tembak is a
// standalone page at /tembak/ (Three.js). See ADR 0002.

import { initGame, destroyGame } from './gambar-game/mode-manager.js';
import { bindGameInput, unbindGameInput } from './gambar-game/input.js';
import { initKata, destroyKata } from './kata-game/index.js';
import { initCari, destroyCari } from './cari-game/index.js';
import { initPasang, destroyPasang } from './pasang-game/index.js';
import { loadKataData, loadCariSettings, loadPasangSettings } from './db.js';
import { playSfx, unlockSpeechForGameplay } from './speech.js';

let currentGame = null; // 'gambar' | 'cari' | 'pasang' | 'kata' | 'lari' | null
let gambarInputCleanup = null;
// Lari is lazy-loaded (Three.js) so the shell's first paint stays light.
let destroyLariFn = null;

export function initGamePicker(appState) {
  const picker = document.getElementById('gamePicker');
  const btnGambar = document.getElementById('btnGameGambar');
  const btnKata = document.getElementById('btnGameKata');
  const btnLari = document.getElementById('btnGameLari');
  const btnTembak = document.getElementById('btnGameTembak');
  if (!picker || !btnGambar || !btnKata) return;
  const btnCari = document.getElementById('btnGameCari');
  const btnPasang = document.getElementById('btnGamePasang');

  btnGambar.onclick = () => startGambar(appState);
  if (btnCari) btnCari.onclick = () => startCari(appState);
  if (btnPasang) btnPasang.onclick = () => startPasang(appState);
  btnKata.onclick = () => startKata(appState);
  if (btnLari) btnLari.onclick = () => startLari();
  // Tembak is a real link (native mobile tap); only play the pick sound.
  if (btnTembak) {
    btnTembak.addEventListener('click', () => {
      playSfx('assets/sfx/select-game.mp3');
    });
  }

  // Kata's, TepuQ Cari's and TariQ Pasang's in-game back buttons dispatch
  // these events to avoid a circular import.
  window.addEventListener('tepuq:kata-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    showGamePicker();
  });
  window.addEventListener('tepuq:cari-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    showGamePicker();
  });
  window.addEventListener('tepuq:pasang-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    showGamePicker();
  });

  // TepuQ Lari's "‹ Pilih Game" buttons dispatch this event (same pattern as Kata).
  window.addEventListener('tepuq:lari-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    showGamePicker();
  });
}

export function showGamePicker() {
  destroyCurrentGame();
  const picker = document.getElementById('gamePicker');
  const modePicker = document.getElementById('modePicker');
  const kataStage = document.getElementById('kataStage');
  const cariStage = document.getElementById('cariStage');
  const pasangStage = document.getElementById('pasangStage');
  const lariStage = document.getElementById('lariStage');
  if (picker) picker.classList.remove('hidden');
  if (modePicker) modePicker.classList.add('hidden');
  if (kataStage) kataStage.classList.add('hidden');
  if (cariStage) cariStage.classList.add('hidden');
  if (pasangStage) pasangStage.classList.add('hidden');
  if (lariStage) lariStage.classList.add('hidden');
  currentGame = null;
}

async function startGambar(appState) {
  playSfx('assets/sfx/select-game.mp3');
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  currentGame = 'gambar';
  // Gambar owns its own input binding and mode picker.
  gambarInputCleanup = bindGameInput();
  await initGame(appState);
}

async function startKata(appState) {
  playSfx('assets/sfx/select-game.mp3');
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const kataStage = document.getElementById('kataStage');
  if (kataStage) kataStage.classList.remove('hidden');
  currentGame = 'kata';
  const { words, settings } = await loadKataData();
  // Kata reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initKata(words, settings, appState.settings);
}

async function startCari(appState) {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech inside a user gesture, so warm it up before the
  // first await (the same call TepuQ Gambar makes when a mode starts).
  unlockSpeechForGameplay();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const cariStage = document.getElementById('cariStage');
  if (cariStage) cariStage.classList.remove('hidden');
  currentGame = 'cari';
  const settings = await loadCariSettings();
  // TepuQ Cari reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initCari(appState.objects, settings, appState.settings);
}

async function startPasang(appState) {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech inside a user gesture, so warm it up before the
  // first await (the same call TepuQ Gambar makes when a mode starts).
  unlockSpeechForGameplay();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const pasangStage = document.getElementById('pasangStage');
  if (pasangStage) pasangStage.classList.remove('hidden');
  currentGame = 'pasang';
  const settings = await loadPasangSettings();
  // TariQ Pasang reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initPasang(appState.objects, settings, appState.settings);
}

async function startLari() {
  playSfx('assets/sfx/select-game.mp3');
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const lariStage = document.getElementById('lariStage');
  if (lariStage) lariStage.classList.remove('hidden');
  currentGame = 'lari';
  // Lazy-load so Three.js only downloads when the child picks the runner.
  const lari = await import('./lari-game/index.js');
  destroyLariFn = lari.destroyLari;
  lari.initLari();
}

function destroyCurrentGame() {
  if (currentGame === 'cari') {
    destroyCari();
  }
  if (currentGame === 'pasang') {
    destroyPasang();
  }
  if (currentGame === 'kata') {
    destroyKata();
  }
  if (currentGame === 'lari' && destroyLariFn) {
    destroyLariFn();
    destroyLariFn = null;
  }
  if (currentGame === 'gambar') {
    unbindGameInput();
    destroyGame();
    gambarInputCleanup = null;
  }
}

// Exposed so a "back to games" gesture can return here from inside a game.
export function backToGamePicker() {
  playSfx('assets/sfx/back-menu.mp3', 0.7);
  showGamePicker();
}

export function getCurrentGame() {
  return currentGame;
}