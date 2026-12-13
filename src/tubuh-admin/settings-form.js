// TepuQ Tubuh admin settings form: how many body parts the child is asked for
// at most (5, 8 or 10) and how often the milestone celebration fires. TTS
// rate/pitch/volume are NOT here — they're shared via Gambar's speech settings.
// Same save/reset/toast behaviour as the Musik form.

import { TUBUH_DEFAULT_SETTINGS } from '../config.js';
import { putTubuhSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindTubuhSettingsForm(settings, onChange) {
  const form = document.getElementById('tubuhSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveTubuhSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putTubuhSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TepuQ Tubuh disimpan');
  };

  document.getElementById('btnResetTubuhSettings').onclick = async () => {
    const fresh = { ...TUBUH_DEFAULT_SETTINGS, _source: 'default' };
    await putTubuhSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TepuQ Tubuh direset');
  };
}

export function refreshTubuhSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const parts = document.getElementById('setTubuhParts');
  if (parts) parts.value = String(clampParts(s.parts));
  const every = document.getElementById('setTubuhCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    parts: clampParts(document.getElementById('setTubuhParts')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setTubuhCelebrateEvery')?.value),
  };
}

// The body-part count stays 5, 8 or 10 — whichever the form value is nearest
// to; indexOf picks the first minimum, so a tie resolves to the lower count
// and anything invalid falls back to the default.
function clampParts(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || n === '' || n == null) return TUBUH_DEFAULT_SETTINGS.parts;
  const dist = [Math.abs(num - 5), Math.abs(num - 8), Math.abs(num - 10)];
  return [5, 8, 10][dist.indexOf(Math.min(...dist))];
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : TUBUH_DEFAULT_SETTINGS.celebrateEvery));
}
