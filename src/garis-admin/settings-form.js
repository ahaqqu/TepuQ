// TariQ Garis admin settings form: how wide the road is drawn and how often
// the milestone celebration fires. TTS rate/pitch/volume are NOT here —
// they're shared via Gambar's speech settings. Same save/reset/toast
// behaviour as the Tubuh form.

import { GARIS_DEFAULT_SETTINGS } from '../config.js';
import { putGarisSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindGarisSettingsForm(settings, onChange) {
  const form = document.getElementById('garisSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveGarisSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putGarisSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TariQ Garis disimpan');
  };

  document.getElementById('btnResetGarisSettings').onclick = async () => {
    const fresh = { ...GARIS_DEFAULT_SETTINGS, _source: 'default' };
    await putGarisSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TariQ Garis direset');
  };
}

export function refreshGarisSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const width = document.getElementById('setGarisWidth');
  if (width) width.value = String(clampWidth(s.width));
  const every = document.getElementById('setGarisCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    width: clampWidth(document.getElementById('setGarisWidth')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setGarisCelebrateEvery')?.value),
  };
}

// The road width is 'lebar' or 'sedang'; anything else falls back to the default.
function clampWidth(value) {
  return value === 'sedang' ? 'sedang' : GARIS_DEFAULT_SETTINGS.width;
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : GARIS_DEFAULT_SETTINGS.celebrateEvery));
}
