// TepuQ Hitung admin settings form: how high a round counts (3 or 5) and how
// often the milestone celebration fires. TTS rate/pitch/volume are NOT here —
// they're shared via Gambar's speech settings. Same save/reset/toast behaviour
// as the Balon form.

import { HITUNG_DEFAULT_SETTINGS } from '../config.js';
import { putHitungSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindHitungSettingsForm(settings, onChange) {
  const form = document.getElementById('hitungSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveHitungSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putHitungSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TepuQ Hitung disimpan');
  };

  document.getElementById('btnResetHitungSettings').onclick = async () => {
    const fresh = { ...HITUNG_DEFAULT_SETTINGS, _source: 'default' };
    await putHitungSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TepuQ Hitung direset');
  };
}

export function refreshHitungSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const count = document.getElementById('setHitungCountUpTo');
  if (count) count.value = String(clampCountUpTo(s.countUpTo));
  const every = document.getElementById('setHitungCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    countUpTo: clampCountUpTo(document.getElementById('setHitungCountUpTo')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setHitungCelebrateEvery')?.value),
  };
}

// The biggest number a round counts to stays 3 or 5 — whichever the form value
// is nearer to; a tie or anything invalid falls back to the default.
function clampCountUpTo(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || n === '' || n == null) return HITUNG_DEFAULT_SETTINGS.countUpTo;
  const dist3 = Math.abs(num - 3);
  const dist5 = Math.abs(num - 5);
  if (dist3 === dist5) return HITUNG_DEFAULT_SETTINGS.countUpTo;
  return dist3 < dist5 ? 3 : 5;
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : HITUNG_DEFAULT_SETTINGS.celebrateEvery));
}
