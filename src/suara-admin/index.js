// TepuQ Suara-specific admin tab: "Pengaturan TepuQ Suara". TepuQ Suara has no
// content of its own to switch on: its photo and sound pack is built in
// (public/assets/suara/), so this tab only renders the TepuQ Suara settings
// form. The shared admin shell (src/admin/index.js) wires it into the editor
// panel next to the other per-game settings tabs.

import { loadSuaraSettings } from '../db.js';
import { bindSuaraSettingsForm, refreshSuaraSettingsForm } from './settings-form.js';

export async function renderSuaraAdminTab() {
  const settings = await loadSuaraSettings();
  bindSuaraSettingsForm(settings, (newSettings) => {
    refreshSuaraSettingsForm(newSettings);
  });
  refreshSuaraSettingsForm(settings);
}
