// TepuQ Musik admin settings form: how long the tune the child echoes (2-4
// notes) and how often the milestone celebration fires. TTS rate/pitch/volume
// are NOT here — they're shared via Gambar's speech settings. Same
// save/reset/toast behaviour as the Balon form.

import { MUSIK_DEFAULT_SETTINGS } from '../config.js';
import { putMusikSettings } from '../db.js';
import { showToast } from '../utils.js';

export function bindMusikSettingsForm(settings, onChange) {
  const form = document.getElementById('musikSettingsForm');
  if (!form) return;
  setFormValues(settings);

  document.getElementById('btnSaveMusikSettings').onclick = async () => {
    const newSettings = readFormValues();
    newSettings._source = 'user';
    await putMusikSettings(newSettings);
    onChange(newSettings);
    showToast('Pengaturan TepuQ Musik disimpan');
  };

  document.getElementById('btnResetMusikSettings').onclick = async () => {
    const fresh = { ...MUSIK_DEFAULT_SETTINGS, _source: 'default' };
    await putMusikSettings(fresh);
    setFormValues(fresh);
    onChange(fresh);
    showToast('Pengaturan TepuQ Musik direset');
  };
}

export function refreshMusikSettingsForm(settings) {
  setFormValues(settings);
}

function setFormValues(s) {
  const notes = document.getElementById('setMusikMaxNotes');
  if (notes) notes.value = String(clampMaxNotes(s.maxNotes));
  const every = document.getElementById('setMusikCelebrateEvery');
  if (every) every.value = clampCelebrateEvery(s.celebrateEvery);
}

function readFormValues() {
  return {
    maxNotes: clampMaxNotes(document.getElementById('setMusikMaxNotes')?.value),
    celebrateEvery: clampCelebrateEvery(document.getElementById('setMusikCelebrateEvery')?.value),
  };
}

// The tune length stays 2, 3 or 4 — whichever the form value is nearest to;
// indexOf picks the first minimum, so a tie resolves to the lower note count
// and anything invalid falls back to the default.
function clampMaxNotes(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || n === '' || n == null) return MUSIK_DEFAULT_SETTINGS.maxNotes;
  const dist = [Math.abs(num - 2), Math.abs(num - 3), Math.abs(num - 4)];
  return 2 + dist.indexOf(Math.min(...dist));
}

// The celebration interval stays between 2 and 10, whatever the form contains.
function clampCelebrateEvery(n) {
  return Math.min(10, Math.max(2, Number.isFinite(Number(n)) && n !== '' && n != null ? Math.round(Number(n)) : MUSIK_DEFAULT_SETTINGS.celebrateEvery));
}
