// TepuQ Cari admin settings form: photos per round and how often the milestone
// celebration fires. TTS rate/pitch/volume are NOT here — they're shared via
// Gambar's speech settings. Same save/reset/toast behaviour as the Kata form.

import { CARI_DEFAULT_SETTINGS } from '../config.js';
import { putCariSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindCariSettingsForm(settings, onChange) {
  const form = document.getElementById('cariSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveCariSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putCariSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TepuQ Cari disimpan');
  };

  document.getElementById('btnResetCariSettings').onclick = async () => {
    const fresh = { ...CARI_DEFAULT_SETTINGS, _source: 'default' };
    await putCariSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TepuQ Cari direset');
  };
}

export function refreshCariSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const choices = document.getElementById('setCariChoices');
  if (choices) choices.value = String(clampChoices(s.choices));
  const every = document.getElementById('setCariCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    choices: clampChoices(document.getElementById('setCariChoices')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setCariCelebrateEvery')?.value),
  };
}

// Photos per round stay between 2 and 4, whatever the form contains.
function clampChoices(n) {
  return Math.min(4, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : CARI_DEFAULT_SETTINGS.choices));
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : CARI_DEFAULT_SETTINGS.celebrateEvery));
}
