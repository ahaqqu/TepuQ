// TepuQ Balon-specific admin tab: "Pengaturan TepuQ Balon". TepuQ Balon has no
// content of its own (it plays with the photos switched on for TepuQ Gambar
// through the "Aktif" toggle in the shared object editor), so this tab only
// renders the TepuQ Balon settings form. The shared admin shell
// (src/admin/index.js) wires it into the editor panel next to the other
// per-game settings tabs.

import { loadBalonSettings } from '../db.js';
import { bindBalonSettingsForm, refreshBalonSettingsForm } from './settings-form.js';

export async function renderBalonAdminTab() {
  const settings = await loadBalonSettings();
  bindBalonSettingsForm(settings, (newSettings) => {
    refreshBalonSettingsForm(newSettings);
  });
  refreshBalonSettingsForm(settings);
}
