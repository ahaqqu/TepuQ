// TariQ Taruh admin settings form: how many places the child puts things at
// (2 or 3) and how often the milestone celebration fires. TTS rate/pitch/volume
// are NOT here — they're shared via Gambar's speech settings. Same
// save/reset/toast behaviour as the Hitung form.

import { TARUH_DEFAULT_SETTINGS } from '../config.js';
import { putTaruhSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindTaruhSettingsForm(settings, onChange) {
  const form = document.getElementById('taruhSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveTaruhSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putTaruhSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TariQ Taruh disimpan');
  };

  document.getElementById('btnResetTaruhSettings').onclick = async () => {
    const fresh = { ...TARUH_DEFAULT_SETTINGS, _source: 'default' };
    await putTaruhSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TariQ Taruh direset');
  };
}

export function refreshTaruhSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const places = document.getElementById('setTaruhPlaces');
  if (places) places.value = String(clampPlaces(s.places));
  const every = document.getElementById('setTaruhCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    places: clampPlaces(document.getElementById('setTaruhPlaces')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setTaruhCelebrateEvery')?.value),
  };
}

// The place count stays 2 or 3 — whichever the form value is nearer to; a tie
// or anything invalid falls back to the default.
function clampPlaces(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || n === '' || n == null) return TARUH_DEFAULT_SETTINGS.places;
  const dist2 = Math.abs(num - 2);
  const dist3 = Math.abs(num - 3);
  if (dist2 === dist3) return TARUH_DEFAULT_SETTINGS.places;
  return dist2 < dist3 ? 2 : 3;
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : TARUH_DEFAULT_SETTINGS.celebrateEvery));
}
