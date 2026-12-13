// TepuQ Suara admin settings form: how often the milestone celebration fires.
// TTS rate/pitch/volume are NOT here — they're shared via Gambar's speech
// settings. Same save/reset/toast behaviour as the Musik form.

import { SUARA_DEFAULT_SETTINGS } from '../config.js';
import { putSuaraSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindSuaraSettingsForm(settings, onChange) {
  const form = document.getElementById('suaraSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveSuaraSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putSuaraSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TepuQ Suara disimpan');
  };

  document.getElementById('btnResetSuaraSettings').onclick = async () => {
    const fresh = { ...SUARA_DEFAULT_SETTINGS, _source: 'default' };
    await putSuaraSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TepuQ Suara direset');
  };
}

export function refreshSuaraSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const every = document.getElementById('setSuaraCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    celebrateEvery: clampCelebrateEvery(document.getElementById('setSuaraCelebrateEvery')?.value),
  };
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : SUARA_DEFAULT_SETTINGS.celebrateEvery));
}
