import { renderObjectList } from './object-list.js';
import { selectObject, addNewObject, initEditor } from './editor.js';
import { exportZip, importZip } from './import-export.js';
import { initSyncUI, refreshSyncUI } from './sync.js';
import { showToast } from '../utils.js';
import { getMeta, putMeta } from '../db.js';
import { renderGambarAdminTab } from '../gambar-admin/index.js';
import { renderKataAdminTab } from '../kata-admin/index.js';
import { renderCariAdminTab } from '../cari-admin/index.js';
import { renderPasangAdminTab } from '../pasang-admin/index.js';
import { renderBalonAdminTab } from '../balon-admin/index.js';
import { renderHitungAdminTab } from '../hitung-admin/index.js';
import { renderMusikAdminTab } from '../musik-admin/index.js';
import { renderTaruhAdminTab } from '../taruh-admin/index.js';
import { renderTubuhAdminTab } from '../tubuh-admin/index.js';
import { renderSuaraAdminTab } from '../suara-admin/index.js';
import { renderGarisAdminTab } from '../garis-admin/index.js';
import { renderBentukAdminTab } from '../bentuk-admin/index.js';
import { isFamilyMode } from '../family-mode.js';

function renderAdminBuildInfo() {
  const footer = document.getElementById('adminFooter');
  if (!footer || typeof __TEPUQ_BUILD_TIME__ === 'undefined') return;
  const d = new Date(__TEPUQ_BUILD_TIME__);
  const fmt = d.toLocaleString('id-ID', {
    day: '2-digit', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
  footer.textContent += ` · Versi ${fmt}`;
}

// Shared admin shell: the main admin page lives here. It manages the one
// shared word/photo library (object list + editor + sync + ZIP) and wires the
// per-game tabs — "Pengaturan Game" (src/gambar-admin/), "Pengaturan Kata"
// (src/kata-admin/), "Pengaturan TepuQ Cari" (src/cari-admin/),
// "Pengaturan TariQ Pasang" (src/pasang-admin/), "Pengaturan TepuQ Balon"
// (src/balon-admin/), "Pengaturan TepuQ Hitung" (src/hitung-admin/),
// "Pengaturan TepuQ Musik" (src/musik-admin/), "Pengaturan TariQ Taruh"
// (src/taruh-admin/), "Pengaturan TepuQ Tubuh" (src/tubuh-admin/),
// "Pengaturan TepuQ Suara" (src/suara-admin/), "Pengaturan TariQ Garis"
// (src/garis-admin/) and "Pengaturan TariQ Bentuk" (src/bentuk-admin/) — into
// the editor panel.
export async function renderAdmin(objects, settings) {
  renderObjectList(objects, (id) => selectObject(id, objects));
  // Cloud sync is a family-only feature: the public admin has no Sinkron tab
  // and never calls /api/me.
  if (!isFamilyMode()) {
    document.querySelector('.panel-left .tab[data-tab="sync"]')?.remove();
  }
  bindAdminTabs();
  bindEditorTabs();
  initEditor(objects, () => settings, () => renderObjectList(objects, (id) => selectObject(id, objects)));
  bindImportExport(objects, () => settings);
  renderGambarAdminTab(settings, (newSettings) => {
    settings = newSettings;
  });
  if (isFamilyMode()) {
    initSyncUI();
    await refreshSyncUI();
  }
  await renderBackupReminder();
  renderAdminBuildInfo();
  // Kata admin tab: settings only (words are the shared object library).
  await renderKataAdminTab();
  // TepuQ Cari admin tab: settings only (it plays with the shared active objects).
  await renderCariAdminTab();
  // TariQ Pasang admin tab: settings only (it plays with the shared active objects).
  await renderPasangAdminTab();
  // TepuQ Balon admin tab: settings only (it plays with the shared active objects).
  await renderBalonAdminTab();
  // TepuQ Hitung admin tab: settings only (it counts the shared active objects).
  await renderHitungAdminTab();
  // TepuQ Musik admin tab: settings only (its bars are built in).
  await renderMusikAdminTab();
  // TariQ Taruh admin tab: settings only (it plays with the shared active objects).
  await renderTaruhAdminTab();
  // TepuQ Tubuh admin tab: settings only (its body parts are built in).
  await renderTubuhAdminTab();
  // TepuQ Suara admin tab: settings only (its photo and sound pack is built in).
  await renderSuaraAdminTab();
  // TariQ Garis admin tab: settings only (its roads are built in).
  await renderGarisAdminTab();
  // TariQ Bentuk admin tab: settings only (its shapes are built in).
  await renderBentukAdminTab();
}

export function reRenderAdmin() {
  const event = new CustomEvent('tepuq:refresh-admin');
  window.dispatchEvent(event);
}

function bindAdminTabs() {
  document.querySelectorAll('.panel-left .tab').forEach((t) => {
    t.addEventListener('click', () => {
      document.querySelectorAll('.panel-left .tab').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      document.getElementById('tabObjects').classList.toggle('hidden', t.dataset.tab !== 'objects');
      document.getElementById('tabSync').classList.toggle('hidden', t.dataset.tab !== 'sync');
      if (t.dataset.tab === 'sync') {
        refreshSyncUI();
      }
    });
  });
}

// Editor panel tabs: shared object editor, Gambar game settings, Kata settings,
// TepuQ Cari settings, TariQ Pasang settings, TepuQ Balon settings,
// TepuQ Hitung settings, TepuQ Musik settings, TariQ Taruh settings,
// TepuQ Tubuh settings, TepuQ Suara settings, TariQ Garis settings,
// TariQ Bentuk settings.
function bindEditorTabs() {
  document.querySelectorAll('#editorTabs .tab').forEach((t) => {
    t.addEventListener('click', () => {
      document.querySelectorAll('#editorTabs .tab').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      document.getElementById('editorTabEditor').classList.toggle('hidden', t.dataset.editortab !== 'editor');
      document.getElementById('editorTabSettings').classList.toggle('hidden', t.dataset.editortab !== 'settings');
      document.getElementById('editorTabKataSettings').classList.toggle('hidden', t.dataset.editortab !== 'kata-settings');
      document.getElementById('editorTabCariSettings').classList.toggle('hidden', t.dataset.editortab !== 'cari-settings');
      document.getElementById('editorTabPasangSettings').classList.toggle('hidden', t.dataset.editortab !== 'pasang-settings');
      document.getElementById('editorTabBalonSettings').classList.toggle('hidden', t.dataset.editortab !== 'balon-settings');
      document.getElementById('editorTabHitungSettings').classList.toggle('hidden', t.dataset.editortab !== 'hitung-settings');
      document.getElementById('editorTabMusikSettings').classList.toggle('hidden', t.dataset.editortab !== 'musik-settings');
      document.getElementById('editorTabTaruhSettings').classList.toggle('hidden', t.dataset.editortab !== 'taruh-settings');
      document.getElementById('editorTabTubuhSettings').classList.toggle('hidden', t.dataset.editortab !== 'tubuh-settings');
      document.getElementById('editorTabSuaraSettings').classList.toggle('hidden', t.dataset.editortab !== 'suara-settings');
      document.getElementById('editorTabGarisSettings').classList.toggle('hidden', t.dataset.editortab !== 'garis-settings');
      document.getElementById('editorTabBentukSettings').classList.toggle('hidden', t.dataset.editortab !== 'bentuk-settings');
    });
  });
}

function bindImportExport(objects, settingsOrGetter) {
  const getSettings = () => typeof settingsOrGetter === 'function' ? settingsOrGetter() : settingsOrGetter;
  document.getElementById('btnExport').onclick = () => exportZip(objects, getSettings());
  document.getElementById('btnImport').onclick = () => document.getElementById('importFile').click();
  document.getElementById('importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      await importZip(file);
      showToast('Import berhasil. Muat ulang halaman.');
      await updateLastExportReminder();
    } catch (err) {
      console.error(err);
      showToast('Import gagal: ' + err.message, true);
    }
    e.target.value = '';
  });

  document.getElementById('btnExport').addEventListener('click', async () => {
    await updateLastExportReminder();
  });
}

async function renderBackupReminder() {
  const meta = await getMeta();
  const lastExport = meta.lastExport || 0;
  const daysSince = lastExport ? (Date.now() - lastExport) / (1000 * 60 * 60 * 24) : Infinity;
  const banner = document.getElementById('backupReminder');
  if (!banner) return;
  banner.className = 'backup-reminder' + (daysSince > 7 ? ' urgent' : '');
  banner.innerHTML = `
    <span>📦 Data tersimpan hanya di browser ini.</span>
    <span>Klik <strong>Export ZIP</strong> untuk backup agar tidak hilang.</span>
  `;
}

async function updateLastExportReminder() {
  const meta = await getMeta();
  await putMeta({ ...meta, lastExport: Date.now() });
  await renderBackupReminder();
}
