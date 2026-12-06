// TariQ Pasang-specific admin tab: "Pengaturan TariQ Pasang". TariQ Pasang has no
// content of its own (it plays with the photos switched on for TepuQ Gambar through the
// "Aktif" toggle in the shared object editor), so this tab only renders the
// TariQ Pasang settings form (pieces: how many pieces each photo is cut into;
// celebrateEvery: the big celebration after this many finished puzzles). The shared
// admin shell (src/admin/index.js) wires it into the editor panel next to
// "Pengaturan Game", "Pengaturan Kata" and "Pengaturan TepuQ Cari".

import { loadPasangSettings } from '../db.js';
import { bindPasangSettingsForm, refreshPasangSettingsForm } from './settings-form.js';

export async function renderPasangAdminTab() {
  const settings = await loadPasangSettings();
  bindPasangSettingsForm(settings, (newSettings) => {
    refreshPasangSettingsForm(newSettings);
  });
  refreshPasangSettingsForm(settings);
}
