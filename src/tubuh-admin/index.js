// TepuQ Tubuh-specific admin tab: "Pengaturan TepuQ Tubuh". TepuQ Tubuh has no
// content of its own (its body parts are built in and there is nothing to
// switch on in the shared object editor), so this tab only renders the
// TepuQ Tubuh settings form. The shared admin shell (src/admin/index.js) wires
// it into the editor panel next to the other per-game settings tabs.

import { loadTubuhSettings } from '../db.js';
import { bindTubuhSettingsForm, refreshTubuhSettingsForm } from './settings-form.js';

export async function renderTubuhAdminTab() {
  const settings = await loadTubuhSettings();
  bindTubuhSettingsForm(settings, (newSettings) => {
    refreshTubuhSettingsForm(newSettings);
  });
  refreshTubuhSettingsForm(settings);
}
