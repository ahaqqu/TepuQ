// Top-level Game Picker: shows the installed games, ordered easy -> difficult
// (TepuQ Bebas, TepuQ Balon, TepuQ Target, TepuQ Tubuh, TepuQ Cari, TepuQ
// Suara, TepuQ Hitung, TepuQ Musik, TariQ Garis, TariQ Bentuk, TariQ Taruh,
// TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Tembak — see the comment on
// .mode-buttons in index.html)
// and routes the player into the chosen game. TepuQ Bebas and TepuQ Target are
// the two play modes of TepuQ Gambar (mode-manager.js); they sit directly on
// this menu, so there is no second menu level. TepuQ Tembak is a standalone
// page at /tembak/ (Three.js). Every game except Tembak also has its own URL
// (/tepuq/cari …) — router.js keeps the address bar in step so a refresh or a
// shared link lands back in the game. The buttons never shrink below
// PICKER_MIN_BUTTON: when they cannot all fit at that size, the button grid
// scrolls instead (ADR 0014). See ADR 0002, ADR 0011, ADR 0013 and ADR 0014.

import { pushGameRoute, pushPickerRoute, routeFromPath, setPageTitle } from './router.js';
import { familyPickerPath } from './family-mode.js';
import { initGame, destroyGame } from './gambar-game/mode-manager.js';
import { bindGameInput, unbindGameInput } from './gambar-game/input.js';
import { initKata, destroyKata } from './kata-game/index.js';
import { initCari, destroyCari } from './cari-game/index.js';
import { initPasang, destroyPasang } from './pasang-game/index.js';
import { initBalon, destroyBalon } from './balon-game/index.js';
import { initHitung, destroyHitung } from './hitung-game/index.js';
import { initMusik, destroyMusik } from './musik-game/index.js';
import { initTaruh, destroyTaruh } from './taruh-game/index.js';
import { initTubuh, destroyTubuh } from './tubuh-game/index.js';
import { initSuara, destroySuara } from './suara-game/index.js';
import { unlockSuaraAudio } from './suara-game/audio.js';
import { initGaris, destroyGaris } from './garis-game/index.js';
import { initBentuk, destroyBentuk } from './bentuk-game/index.js';
import { loadKataData, loadCariSettings, loadPasangSettings, loadBalonSettings, loadHitungSettings, loadMusikSettings, loadTaruhSettings, loadTubuhSettings, loadSuaraSettings, loadGarisSettings, loadBentukSettings } from './db.js';
import { playSfx, unlockSpeechForGameplay } from './speech.js';
import { unlockToneAudio } from './play-kit/tones.js';
import { fitPickerButtonSize, PICKER_MIN_BUTTON } from './game-picker-layout.js';

let currentGame = null; // 'gambar' | 'cari' | 'pasang' | 'kata' | 'lari' | 'balon' | 'hitung' | 'musik' | 'taruh' | 'tubuh' | 'suara' | 'garis' | 'bentuk' | null
let currentRoute = null; // the URL route of the running game: 'bebas' … 'garis' | 'bentuk' | null
let gambarInputCleanup = null;
// The parent's settings, kept so the menu knows which TepuQ Gambar modes are on.
let pickerSettings = null;
// The app state, kept so deep links and browser back can (re)launch a game.
let pickerAppState = null;
// Lari is lazy-loaded (Three.js) so the shell's first paint stays light.
let destroyLariFn = null;
// Side padding a scrolling button grid keeps, so the pulsing buttons are not
// clipped at the edge of the box.
const SCROLL_SIDE_PAD = 4;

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
  const btnHitung = document.getElementById('btnGameHitung');
  const btnMusik = document.getElementById('btnGameMusik');
  const btnTaruh = document.getElementById('btnGameTaruh');
  const btnTubuh = document.getElementById('btnGameTubuh');
  const btnSuara = document.getElementById('btnGameSuara');
  const btnGaris = document.getElementById('btnGameGaris');
  const btnBentuk = document.getElementById('btnGameBentuk');
  pickerSettings = appState.settings;
  pickerAppState = appState;

  btnBebas.onclick = () => startGambar(appState, 'bebas');
  btnTarget.onclick = () => startGambar(appState, 'target');
  if (btnCari) btnCari.onclick = () => startCari(appState);
  if (btnPasang) btnPasang.onclick = () => startPasang(appState);
  btnKata.onclick = () => startKata(appState);
  if (btnLari) btnLari.onclick = () => startLari();
  if (btnBalon) btnBalon.onclick = () => startBalon(appState);
  if (btnHitung) btnHitung.onclick = () => startHitung(appState);
  if (btnMusik) btnMusik.onclick = () => startMusik();
  if (btnTaruh) btnTaruh.onclick = () => startTaruh(appState);
  if (btnTubuh) btnTubuh.onclick = () => startTubuh(appState);
  if (btnSuara) btnSuara.onclick = () => startSuara(appState);
  if (btnGaris) btnGaris.onclick = () => startGaris();
  if (btnBentuk) btnBentuk.onclick = () => startBentuk();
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
    backToMenu();
  });
  window.addEventListener('tepuq:cari-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });
  window.addEventListener('tepuq:pasang-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TepuQ Balon's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:balon-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TepuQ Hitung's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:hitung-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TepuQ Musik's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:musik-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TariQ Taruh's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:taruh-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TepuQ Tubuh's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:tubuh-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TepuQ Suara's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:suara-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TariQ Garis's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:garis-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TariQ Bentuk's in-game back button dispatches this event (same pattern as
  // TepuQ Cari's).
  window.addEventListener('tepuq:bentuk-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TepuQ Lari's "‹ Pilih Game" buttons dispatch this event (same pattern as Kata).
  window.addEventListener('tepuq:lari-back-to-menu', () => {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    backToMenu();
  });

  // TepuQ Bebas / TepuQ Target share one "back" event from inside TepuQ Gambar.
  // The game plays the sound itself, before the mode is torn down.
  window.addEventListener('tepuq:gambar-back-to-menu', () => {
    if (currentGame !== 'gambar') return;
    backToMenu();
  });

  // Browser back/forward: the URL decides what is on screen, so the child can
  // leave a game with the system back gesture and return to it with forward.
  window.addEventListener('popstate', () => {
    const game = routeFromPath(location.pathname);
    if (game === currentRoute) return;
    showGamePicker();
    if (game) launchRoute(game);
  });

  // The buttons are sized to the screen, so they follow every turn of the phone.
  window.addEventListener('resize', fitPickerButtons);
}

// Leave a game for the Game Picker. The address bar goes back to "/" too, so a
// refresh shows the menu instead of restarting the game the child just left.
function backToMenu() {
  pushPickerRoute(familyPickerPath());
  showGamePicker();
}

export function showGamePicker() {
  setPageTitle(null);
  destroyCurrentGame();
  const picker = document.getElementById('gamePicker');
  const kataStage = document.getElementById('kataStage');
  const cariStage = document.getElementById('cariStage');
  const pasangStage = document.getElementById('pasangStage');
  const balonStage = document.getElementById('balonStage');
  const lariStage = document.getElementById('lariStage');
  const hitungStage = document.getElementById('hitungStage');
  const musikStage = document.getElementById('musikStage');
  const taruhStage = document.getElementById('taruhStage');
  const tubuhStage = document.getElementById('tubuhStage');
  const suaraStage = document.getElementById('suaraStage');
  const garisStage = document.getElementById('garisStage');
  const bentukStage = document.getElementById('bentukStage');
  if (picker) picker.classList.remove('hidden');
  if (kataStage) kataStage.classList.add('hidden');
  if (cariStage) cariStage.classList.add('hidden');
  if (pasangStage) pasangStage.classList.add('hidden');
  if (balonStage) balonStage.classList.add('hidden');
  if (lariStage) lariStage.classList.add('hidden');
  if (hitungStage) hitungStage.classList.add('hidden');
  if (musikStage) musikStage.classList.add('hidden');
  if (taruhStage) taruhStage.classList.add('hidden');
  if (tubuhStage) tubuhStage.classList.add('hidden');
  if (suaraStage) suaraStage.classList.add('hidden');
  if (garisStage) garisStage.classList.add('hidden');
  if (bentukStage) bentukStage.classList.add('hidden');
  currentGame = null;
  currentRoute = null;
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
    minSize: PICKER_MIN_BUTTON,
  });
  // Nothing fits at all (for example while the phone's keyboard is open):
  // keep the last size instead of writing an invalid one.
  if (fit.size < 1) return;
  picker.style.setProperty('--pick', `${fit.size}px`);
  // Narrow the button box to exactly one row, so flex-wrap breaks where the
  // maths assumed it would. A scrolling box gets a little side padding so the
  // pulsing buttons are not clipped at its edge.
  const sidePad = fit.overflows ? SCROLL_SIDE_PAD * 2 : 0;
  buttons.style.maxWidth = `${fit.perRow * fit.size + (fit.perRow - 1) * columnGap + sidePad}px`;
  // More buttons than fit at the minimum size (fifteen buttons on a 320x360
  // screen): the grid keeps that size and scrolls inside the room it has,
  // instead of shrinking below a small finger's reach.
  buttons.style.maxHeight = fit.overflows ? `${Math.floor(availHeight)}px` : '';
  buttons.classList.toggle('mode-buttons--scroll', Boolean(fit.overflows));
}

async function startGambar(appState, mode) {
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  currentGame = 'gambar';
  currentRoute = mode;
  pushGameRoute(mode);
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
  currentRoute = 'kata';
  pushGameRoute('kata');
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
  currentRoute = 'cari';
  pushGameRoute('cari');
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
  currentRoute = 'pasang';
  pushGameRoute('pasang');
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
  currentRoute = 'lari';
  pushGameRoute('lari');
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
  currentRoute = 'balon';
  pushGameRoute('balon');
  const settings = await loadBalonSettings();
  // TepuQ Balon reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initBalon(appState.objects, settings, appState.settings);
}

async function startHitung(appState) {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech and audio inside a user gesture, so warm both up
  // before the first await (the counting notes are WebAudio too).
  unlockSpeechForGameplay();
  unlockToneAudio();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const hitungStage = document.getElementById('hitungStage');
  if (hitungStage) hitungStage.classList.remove('hidden');
  currentGame = 'hitung';
  currentRoute = 'hitung';
  pushGameRoute('hitung');
  const settings = await loadHitungSettings();
  // TepuQ Hitung reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initHitung(appState.objects, settings, appState.settings);
}

async function startMusik() {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech and audio inside a user gesture, so warm both up
  // before the first await.
  unlockSpeechForGameplay();
  unlockToneAudio();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const musikStage = document.getElementById('musikStage');
  if (musikStage) musikStage.classList.remove('hidden');
  currentGame = 'musik';
  currentRoute = 'musik';
  pushGameRoute('musik');
  const settings = await loadMusikSettings();
  // TepuQ Musik reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initMusik(settings, pickerAppState.settings);
}

async function startTaruh(appState) {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech inside a user gesture, so warm it up before the
  // first await (the same call TepuQ Gambar makes when a mode starts).
  unlockSpeechForGameplay();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const taruhStage = document.getElementById('taruhStage');
  if (taruhStage) taruhStage.classList.remove('hidden');
  currentGame = 'taruh';
  currentRoute = 'taruh';
  pushGameRoute('taruh');
  const settings = await loadTaruhSettings();
  // TariQ Taruh reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initTaruh(appState.objects, settings, appState.settings);
}

async function startTubuh(appState) {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech and audio inside a user gesture, so warm both up
  // before the first await (the part motifs are WebAudio too).
  unlockSpeechForGameplay();
  unlockToneAudio();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const tubuhStage = document.getElementById('tubuhStage');
  if (tubuhStage) tubuhStage.classList.remove('hidden');
  currentGame = 'tubuh';
  currentRoute = 'tubuh';
  pushGameRoute('tubuh');
  const settings = await loadTubuhSettings();
  // TepuQ Tubuh reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initTubuh(settings, appState.settings);
}

async function startSuara(appState) {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech and audio elements inside a user gesture, so warm
  // both up before the first await (the sounds are mp3 clips).
  unlockSpeechForGameplay();
  unlockSuaraAudio();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const suaraStage = document.getElementById('suaraStage');
  if (suaraStage) suaraStage.classList.remove('hidden');
  currentGame = 'suara';
  currentRoute = 'suara';
  pushGameRoute('suara');
  const settings = await loadSuaraSettings();
  // TepuQ Suara reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initSuara(settings, appState.settings);
}

async function startGaris() {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech and audio inside a user gesture, so warm both up
  // before the first await (the arrival horn is WebAudio too).
  unlockSpeechForGameplay();
  unlockToneAudio();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const garisStage = document.getElementById('garisStage');
  if (garisStage) garisStage.classList.remove('hidden');
  currentGame = 'garis';
  currentRoute = 'garis';
  pushGameRoute('garis');
  const settings = await loadGarisSettings();
  // TariQ Garis reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initGaris(settings, pickerAppState.settings);
}

async function startBentuk() {
  playSfx('assets/sfx/select-game.mp3');
  // iOS only unlocks speech inside a user gesture, so warm it up before the
  // first await (Bentuk has no tone audio of its own).
  unlockSpeechForGameplay();
  const picker = document.getElementById('gamePicker');
  if (picker) picker.classList.add('hidden');
  const bentukStage = document.getElementById('bentukStage');
  if (bentukStage) bentukStage.classList.remove('hidden');
  currentGame = 'bentuk';
  currentRoute = 'bentuk';
  pushGameRoute('bentuk');
  const settings = await loadBentukSettings();
  // TariQ Bentuk reuses Gambar's shared speech settings for TTS rate/pitch/volume.
  await initBentuk(settings, pickerAppState.settings);
}

// Start the game a URL points at ("/tepuq/cari" → 'cari'). Used by the deep
// link on first load (main.js) and by browser back/forward (popstate). A deep
// link to a TepuQ Gambar mode the parent switched off lands on the picker.
export async function launchRoute(game) {
  const state = pickerAppState;
  if (!state) return;
  if (game === 'bebas' || game === 'target') {
    const enabled = pickerSettings?.enabledModes || ['bebas', 'target'];
    if (!enabled.includes(game)) {
      history.replaceState({}, '', familyPickerPath());
      return;
    }
    await startGambar(state, game);
    return;
  }
  if (game === 'cari') return startCari(state);
  if (game === 'pasang') return startPasang(state);
  if (game === 'kata') return startKata(state);
  if (game === 'lari') return startLari();
  if (game === 'balon') return startBalon(state);
  if (game === 'hitung') return startHitung(state);
  if (game === 'musik') return startMusik();
  if (game === 'taruh') return startTaruh(state);
  if (game === 'tubuh') return startTubuh(state);
  if (game === 'suara') return startSuara(state);
  if (game === 'garis') return startGaris();
  if (game === 'bentuk') return startBentuk();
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
  if (currentGame === 'hitung') {
    destroyHitung();
  }
  if (currentGame === 'musik') {
    destroyMusik();
  }
  if (currentGame === 'taruh') {
    destroyTaruh();
  }
  if (currentGame === 'tubuh') {
    destroyTubuh();
  }
  if (currentGame === 'suara') {
    destroySuara();
  }
  if (currentGame === 'garis') {
    destroyGaris();
  }
  if (currentGame === 'bentuk') {
    destroyBentuk();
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