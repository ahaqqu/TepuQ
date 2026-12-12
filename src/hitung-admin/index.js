// TepuQ Hitung-specific admin tab: "Pengaturan TepuQ Hitung". TepuQ Hitung has
// no content of its own (it counts copies of the photos switched on for TepuQ
// Gambar through the "Aktif" toggle in the shared object editor), so this tab
// only renders the TepuQ Hitung settings form. The shared admin shell
// (src/admin/index.js) wires it into the editor panel next to the other
// per-game settings tabs.

import { loadHitungSettings } from '../db.js';
import { bindHitungSettingsForm, refreshHitungSettingsForm } from './settings-form.js';

export async function renderHitungAdminTab() {
  const settings = await loadHitungSettings();
  bindHitungSettingsForm(settings, (newSettings) => {
    refreshHitungSettingsForm(newSettings);
  });
  refreshHitungSettingsForm(settings);
}
