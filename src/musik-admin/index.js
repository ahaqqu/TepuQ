// TepuQ Musik-specific admin tab: "Pengaturan TepuQ Musik". TepuQ Musik has no
// content of its own (its five xylophone bars are built in and there is nothing
// to switch on in the shared object editor), so this tab only renders the
// TepuQ Musik settings form. The shared admin shell (src/admin/index.js) wires
// it into the editor panel next to the other per-game settings tabs.

import { loadMusikSettings } from '../db.js';
import { bindMusikSettingsForm, refreshMusikSettingsForm } from './settings-form.js';

export async function renderMusikAdminTab() {
  const settings = await loadMusikSettings();
  bindMusikSettingsForm(settings, (newSettings) => {
    refreshMusikSettingsForm(newSettings);
  });
  refreshMusikSettingsForm(settings);
}
