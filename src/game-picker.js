// Top-level Game Picker: shows the installed games (TepuQ Bebas, TepuQ Target,
// TepuQ Cari, TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Balon, TepuQ Tembak)
// and routes the player into the chosen game. TepuQ Bebas and TepuQ Target are
// the two play modes of TepuQ Gambar (mode-manager.js); they sit directly on
// this menu, so there is no second menu level. TepuQ Tembak is a standalone
// page at /tembak/ (Three.js). See ADR 0002 and ADR 0011.

import { initGame, destroyGame } from './gambar-game/mode-manager.js';
import { bindGameInput, unbindGameInput } from './gambar-game/input.js';
import { initKata, destroyKata } from './kata-game/index.js';
import { initCari, destroyCari } from './cari-game/index.js';
import { initPasang, destroyPasang } from './pasang-game/index.js';
import { initBalon, destroyBalon } from './balon-game/index.js';
import { loadKataData, loadCariSettings, loadPasangSettings, loadBalonSettings } from './db.js';
import { playSfx, unlockSpeechForGameplay } from './speech.js';
import { fitPickerButtonSize } from './game-picker-layout.js';

let currentGame = null; // 'gambar' | 'cari' | 'pasang' | 'kata' | 'lari' | 'balon' | null
let gambarInputCleanup = null;
// The parent's settings, kept so the menu knows which TepuQ Gambar modes are on.
let pickerSettings = null;
// Lari is lazy-loaded (Three.js) so the shell's first paint stays light.
let destroyLariFn = null;

export function initGamePicker(appState) {
  const picker = document.getElementById('gamePicker');
  const btnBebas = document.getElementById('btnGameBebas');
  const btnTarget = document.getElementById('btnGameTarget');
  const btnKata = document.getElementById('btnGameKata');
  const btnLari = document.getElementById('btnGameLari');
  const btnTembak = document.getElementById('btnGameTembak');
  if (!picker || !btnBebas || !btnTarget || !btnKata) return;
  const btnCari = document.getElementById('btnGameCari');
  const btnPasang = document.getElementById('btnGamePasang');
  const btnBalon = document.getElementById('btnGameBalon');
  pickerSettings = appState.settings;

  btnBebas.onclick = () => startGambar(appState, 'bebas');
  btnTarget.onclick = () => startGambar(appState, 'target');
  if (btnCari) btnCari.onclick = () => startCari(appState);
  if (btnPasang) btnPasang.onclick = () => startPasang(appState);
  btnKata.onclick = () => startKata(appState);
  if (btnLari) btnLari.onclick = () => startLari();
  if (btnBalon) btnBalon.onclick = () => startBalon(appState);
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

  // TepuQ Balon's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:balon-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    showGamePicker();
  });

  // TepuQ Lari's "‹ Pilih Game" buttons dispatch this event (same pattern as Kata).
  window.addEventListener('tepuq:lari-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    showGamePicker();
  });

  // TepuQ Bebas / TepuQ Target share one "back" event from inside TepuQ Gambar.
  // The game plays the sound itself, before the mode is torn down.
  window.addEventListener('tepuq:gambar-back-to-menu', () => {
    if (currentGame !== 'gambar') return;
    showGamePicker();
  });

  // The buttons are sized to the screen, so they follow every turn of the phone.
  window.addEventListener('resize', fitPickerButtons);
}

export function showGamePicker() {
  destroyCurrentGame();
  const picker = document.getElementById('gamePicker');
  const kataStage = document.getElementById('kataStage');
  const cariStage = document.getElementById('cariStage');
  const pasangStage = document.getElementById('pasangStage');
  const balonStage = document.getElementById('balonStage');
  const lariStage = document.getElementById('lariStage');
  if (picker) picker.classList.remove('hidden');
  if (kataStage) kataStage.classList.add('hidden');
  if (cariStage) cariStage.classList.add('hidden');
  if (pasangStage) pasangStage.classList.add('hidden');
  if (balonStage) balonStage.classList.add('hidden');
  if (lariStage) lariStage.classList.add('hidden');
  currentGame = null;
  applyEnabledModes();
  fitPickerButtons();
}

// TepuQ Bebas and TepuQ Target are buttons on this menu, but they are the two
// play modes of TepuQ Gambar and the parent can switch one of them off. A mode
// that is switched off has no button, as long as the other one stays on.
function applyEnabledModes() {
  const enabled = pickerSettings?.enabledModes || ['bebas', 'target'];
  const single = enabled.length === 1;
  const btnBebas = document.getElementById('btnGameBebas');
  const btnTarget = document.getElementById('btnGameTarget');
  if (btnBebas) btnBebas.classList.toggle('hidden', single && !enabled.includes('bebas'));
  if (btnTarget) btnTarget.classList.toggle('hidden', single && !enabled.includes('target'));
}

// Size the picker buttons to the screen. The maths is pure
// (game-picker-layout.js); here the free room is measured in the DOM: the width
// of the picker, and the height between the title and the login box, above the
// footer links at the bottom.
function fitPickerButtons() {
  const picker = document.getElementById('gamePicker');
  const buttons = picker ? picker.querySelector('.mode-buttons') : null;
  const title = picker ? picker.querySelector('h1') : null;
  if (!picker || !buttons || !title) return;
  if (picker.classList.contains('hidden')) return;
  const visible = [...buttons.querySelectorAll('.mode-btn')].filter((b) => !b.classList.contains('hidden'));
  if (visible.length === 0) return;

  const pickerStyle = getComputedStyle(picker);
  const buttonsStyle = getComputedStyle(buttons);
  const buttonStyle = getComputedStyle(visible[0]);
  const box = picker.getBoundingClientRect();
  const pad = (name) => parseFloat(pickerStyle[name]) || 0;
  const availWidth = picker.clientWidth - pad('paddingLeft') - pad('paddingRight');

  // The footer links sit at the bottom of the picker; nothing may cover them.
  let footerTop = box.bottom - pad('paddingBottom');
  picker.querySelectorAll('.build-info, .admin-link').forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.height > 0) footerTop = Math.min(footerTop, rect.top);
  });
  const sync = document.getElementById('mainSync');
  const pickerGap = parseFloat(pickerStyle.rowGap) || 0;
  const availHeight = footerTop - (box.top + pad('paddingTop')) - 8 - title.offsetHeight
    - (sync ? sync.offsetHeight : 0) - 2 * pickerGap;

  const columnGap = parseFloat(buttonsStyle.columnGap) || 0;
  const fit = fitPickerButtonSize({
    count: visible.length,
    availWidth,
    availHeight,
    columnGap,
    rowGap: parseFloat(buttonsStyle.rowGap) || 0,
    rowExtra: parseFloat(buttonStyle.marginBottom) || 0,
    maxSize: 0.34 * Math.min(window.innerWidth, window.innerHeight),
  });
  // Nothing fits at all (for example while the phone's keyboard is open):
  // keep the last size instead of writing an invalid one.
  if (fit.size < 1) return;
  picker.style.setProperty('--pick', `${fit.size}px`);
  // Narrow the button box to exactly one row, so flex-wrap breaks where the
  // maths assumed it would.
  buttons.style.maxWidth = `${fit.perRow * fit.size + (fit.perRow - 1) * columnGap}px`;
}

async function startGambar(appState, mode) {
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  currentGame = 'gambar';
  // Gambar owns its own input binding; the mode's start plays the pick sound.
  gambarInputCleanup = bindGameInput();
  await initGame(appState, mode);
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

async function startBalon(appState) {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech inside a user gesture, so warm it up before the
  // first await (the same call TepuQ Gambar makes when a mode starts).
  unlockSpeechForGameplay();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const balonStage = document.getElementById('balonStage');
  if (balonStage) balonStage.classList.remove('hidden');
  currentGame = 'balon';
  const settings = await loadBalonSettings();
  // TepuQ Balon reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initBalon(appState.objects, settings, appState.settings);
}

function destroyCurrentGame() {
  if (currentGame === 'cari') {
    destroyCari();
  }
  if (currentGame === 'pasang') {
    destroyPasang();
  }
  if (currentGame === 'balon') {
    destroyBalon();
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

export function getCurrentGame() {
  return currentGame;
}