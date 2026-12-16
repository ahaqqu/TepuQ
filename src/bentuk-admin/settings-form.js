// TariQ Bentuk admin settings form: how many shapes a board plays and how
// often the milestone celebration fires. TTS rate/pitch/volume are NOT here —
// they're shared via Gambar's speech settings. Same save/reset/toast
// behaviour as the Garis form.

import { BENTUK_DEFAULT_SETTINGS } from '../config.js';
import { putBentukSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindBentukSettingsForm(settings, onChange) {
  const form = document.getElementById('bentukSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveBentukSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putBentukSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TariQ Bentuk disimpan');
  };

  document.getElementById('btnResetBentukSettings').onclick = async () => {
    const fresh = { ...BENTUK_DEFAULT_SETTINGS, _source: 'default' };
    await putBentukSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TariQ Bentuk direset');
  };
}

export function refreshBentukSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const shapes = document.getElementById('setBentukShapes');
  if (shapes) shapes.value = String(clampShapes(s.shapes));
  const every = document.getElementById('setBentukCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    shapes: clampShapes(document.getElementById('setBentukShapes')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setBentukCelebrateEvery')?.value),
  };
}

// A board plays 2 or 3 shapes; anything else falls back to the default.
function clampShapes(value) {
  return Number(value) === 2 ? 2 : BENTUK_DEFAULT_SETTINGS.shapes;
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : BENTUK_DEFAULT_SETTINGS.celebrateEvery));
}
