// TepuQ Cari-specific admin tab: "Pengaturan TepuQ Cari". TepuQ Cari has no content of
// its own (it plays with the photos switched on for TepuQ Gambar through the
// "Aktif" toggle in the shared object editor), so this tab only renders the
// TepuQ Cari settings form. The shared admin shell (src/admin/index.js) wires it
// into the editor panel next to "Pengaturan Game" and "Pengaturan Kata".

import { loadCariSettings } from '../db.js';
import { bindCariSettingsForm, refreshCariSettingsForm } from './settings-form.js';

export async function renderCariAdminTab() {
  const settings = await loadCariSettings();
  bindCariSettingsForm(settings, (newSettings) => {
    refreshCariSettingsForm(newSettings);
  });
  refreshCariSettingsForm(settings);
}
