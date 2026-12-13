// TariQ Garis-specific admin tab: "Pengaturan TariQ Garis". TariQ Garis has no
// content of its own to switch on: its roads and car are built in, so this tab
// only renders the TariQ Garis settings form. The shared admin shell
// (src/admin/index.js) wires it into the editor panel next to the other
// per-game settings tabs.

import { loadGarisSettings } from '../db.js';
import { bindGarisSettingsForm, refreshGarisSettingsForm } from './settings-form.js';

export async function renderGarisAdminTab() {
  const settings = await loadGarisSettings();
  bindGarisSettingsForm(settings, (newSettings) => {
    refreshGarisSettingsForm(newSettings);
  });
  refreshGarisSettingsForm(settings);
}
