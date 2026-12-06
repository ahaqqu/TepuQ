// TepuQ Balon admin settings form: balloons on screen, rise speed and how
// often the milestone celebration fires. TTS rate/pitch/volume are NOT here —
// they're shared via Gambar's speech settings. Same save/reset/toast behaviour
// as the Cari form.

import { BALON_DEFAULT_SETTINGS } from '../config.js';
import { putBalonSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindBalonSettingsForm(settings, onChange) {
  const form = document.getElementById('balonSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveBalonSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putBalonSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TepuQ Balon disimpan');
  };

  document.getElementById('btnResetBalonSettings').onclick = async () => {
    const fresh = { ...BALON_DEFAULT_SETTINGS, _source: 'default' };
    await putBalonSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TepuQ Balon direset');
  };
}

export function refreshBalonSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const count = document.getElementById('setBalonCount');
  if (count) count.value = String(clampBalloonCount(s.balloons));
  const speed = document.getElementById('setBalonSpeed');
  if (speed) speed.value = s.speed === 'slow' ? 'slow' : 'normal';
  const every = document.getElementById('setBalonCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    balloons: clampBalloonCount(document.getElementById('setBalonCount')?.value),
    speed: document.getElementById('setBalonSpeed')?.value === 'slow' ? 'slow' : 'normal',
    celebrateEvery: clampCelebrateEvery(document.getElementById('setBalonCelebrateEvery')?.value),
  };
}

// Balloons on screen stay between 1 and 5, whatever the form contains.
function clampBalloonCount(n) {
  return Math.min(5, Math.max(1, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : BALON_DEFAULT_SETTINGS.balloons));
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : BALON_DEFAULT_SETTINGS.celebrateEvery));
}
