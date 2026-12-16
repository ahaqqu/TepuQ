// TariQ Bentuk-specific admin tab: "Pengaturan TariQ Bentuk". TariQ Bentuk has
// no content of its own to switch on: its shapes are built in, so this tab
// only renders the TariQ Bentuk settings form. The shared admin shell
// (src/admin/index.js) wires it into the editor panel next to the other
// per-game settings tabs.

import { loadBentukSettings } from '../db.js';
import { bindBentukSettingsForm, refreshBentukSettingsForm } from './settings-form.js';

export async function renderBentukAdminTab() {
  const settings = await loadBentukSettings();
  bindBentukSettingsForm(settings, (newSettings) => {
    refreshBentukSettingsForm(newSettings);
  });
  refreshBentukSettingsForm(settings);
}
