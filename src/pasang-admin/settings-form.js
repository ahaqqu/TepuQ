// TariQ Pasang admin settings form: how many pieces each photo is cut into (pieces)
// and how often the big celebration fires (celebrateEvery: after this many finished
// puzzles). Same save/reset/toast behaviour as the Cari form.

import { PASANG_DEFAULT_SETTINGS } from '../config.js';
import { putPasangSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindPasangSettingsForm(settings, onChange) {
  const form = document.getElementById('pasangSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSavePasangSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putPasangSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TariQ Pasang disimpan');
  };

  document.getElementById('btnResetPasangSettings').onclick = async () => {
    const fresh = { ...PASANG_DEFAULT_SETTINGS, _source: 'default' };
    await putPasangSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TariQ Pasang direset');
  };
}

export function refreshPasangSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const pieces = document.getElementById('setPasangPieces');
  if (pieces) pieces.value = String(clampPieces(s.pieces));
  const every = document.getElementById('setPasangCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    pieces: clampPieces(document.getElementById('setPasangPieces')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setPasangCelebrateEvery')?.value),
  };
}

// The piece count snaps to the nearest of 2, 4 or 6 (a tie goes to the lower value),
// whatever the form contains.
function clampPieces(n) {
  const v = Number.isFinite(Number(n)) && n !== '' && n != null ? Number(n) : PASANG_DEFAULT_SETTINGS.pieces;
  if (Math.abs(v - 2) <= Math.abs(v - 4) && Math.abs(v - 2) <= Math.abs(v - 6)) return 2;
  if (Math.abs(v - 4) <= Math.abs(v - 6)) return 4;
  return 6;
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : PASANG_DEFAULT_SETTINGS.celebrateEvery));
}
