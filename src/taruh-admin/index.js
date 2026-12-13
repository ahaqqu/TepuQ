// TariQ Taruh-specific admin tab: "Pengaturan TariQ Taruh". TariQ Taruh has no
// content of its own (it plays with the photos switched on for TepuQ Gambar
// through the "Aktif" toggle in the shared object editor), so this tab only
// renders the TariQ Taruh settings form. The shared admin shell
// (src/admin/index.js) wires it into the editor panel next to the other
// per-game settings tabs.

import { loadTaruhSettings } from '../db.js';
import { bindTaruhSettingsForm, refreshTaruhSettingsForm } from './settings-form.js';

export async function renderTaruhAdminTab() {
  const settings = await loadTaruhSettings();
  bindTaruhSettingsForm(settings, (newSettings) => {
    refreshTaruhSettingsForm(newSettings);
  });
  refreshTaruhSettingsForm(settings);
}
