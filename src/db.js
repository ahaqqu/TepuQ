import { DB_NAME, DB_VERSION, DEFAULT_SETTINGS, STARTER_OBJECTS } from './config.js';
import {
  KATA_DB_STORES,
  KATA_DEFAULT_SETTINGS,
  KATA_DEFAULT_PROGRESS,
} from './config.js';
import { CARI_DB_STORES, CARI_DEFAULT_SETTINGS, PASANG_DB_STORES, PASANG_DEFAULT_SETTINGS } from './config.js';
import { BALON_DB_STORES, BALON_DEFAULT_SETTINGS } from './config.js';
import { HITUNG_DB_STORES, HITUNG_DEFAULT_SETTINGS, MUSIK_DB_STORES, MUSIK_DEFAULT_SETTINGS } from './config.js';
import { TARUH_DB_STORES, TARUH_DEFAULT_SETTINGS, TUBUH_DB_STORES, TUBUH_DEFAULT_SETTINGS } from './config.js';
import { SUARA_DB_STORES, SUARA_DEFAULT_SETTINGS, GARIS_DB_STORES, GARIS_DEFAULT_SETTINGS } from './config.js';
import { BENTUK_DB_STORES, BENTUK_DEFAULT_SETTINGS } from './config.js';

let db = null;

// Versioned URL for a bundled starter image. The query string busts the
// browser HTTP cache when the bundled assets change (see config.js DB_VERSION).
// Root-absolute, so starter photos resolve identically from every game URL
// (/tepuq/bebas …) and not only from "/" — see src/router.js.
export function starterImageUrl(s) {
  return s.image ? `/${s.image}?v=${DB_VERSION}` : null;
}

export async function initDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onupgradeneeded = async (e) => {
      const d = e.target.result;
      const tx = e.target.transaction;
      if (!d.objectStoreNames.contains('objects')) {
        d.createObjectStore('objects', { keyPath: 'id' });
      }
      if (!d.objectStoreNames.contains('settings')) {
        d.createObjectStore('settings', { keyPath: 'key' });
      }
      if (!d.objectStoreNames.contains('meta')) {
        d.createObjectStore('meta', { keyPath: 'key' });
      }
      // TepuQ Kata stores (added in DB_VERSION 5). Since v7 there is no
      // kata_words store anymore — Kata reads its words from `objects`.
      // See ADR 0003.
      if (d.objectStoreNames.contains('kata_words')) {
        d.deleteObjectStore('kata_words');
      }
      if (!d.objectStoreNames.contains(KATA_DB_STORES.settings)) {
        d.createObjectStore(KATA_DB_STORES.settings, { keyPath: 'key' });
      }
      if (!d.objectStoreNames.contains(KATA_DB_STORES.progress)) {
        d.createObjectStore(KATA_DB_STORES.progress, { keyPath: 'key' });
      }
      // TepuQ Cari settings store (added in DB_VERSION 9). See ADR 0008.
      if (!d.objectStoreNames.contains(CARI_DB_STORES.settings)) {
        d.createObjectStore(CARI_DB_STORES.settings, { keyPath: 'key' });
      }
      // TariQ Pasang settings store (added in DB_VERSION 10). See ADR 0009.
      if (!d.objectStoreNames.contains(PASANG_DB_STORES.settings)) {
        d.createObjectStore(PASANG_DB_STORES.settings, { keyPath: 'key' });
      }
      // TepuQ Balon settings store (added in DB_VERSION 11). See ADR 0012.
      if (!d.objectStoreNames.contains(BALON_DB_STORES.settings)) {
        d.createObjectStore(BALON_DB_STORES.settings, { keyPath: 'key' });
      }
      // TepuQ Hitung settings store (added in DB_VERSION 12). See ADR 0015.
      if (!d.objectStoreNames.contains(HITUNG_DB_STORES.settings)) {
        d.createObjectStore(HITUNG_DB_STORES.settings, { keyPath: 'key' });
      }
      // TepuQ Musik settings store (added in DB_VERSION 12). See ADR 0016.
      if (!d.objectStoreNames.contains(MUSIK_DB_STORES.settings)) {
        d.createObjectStore(MUSIK_DB_STORES.settings, { keyPath: 'key' });
      }
      // TariQ Taruh settings store (added in DB_VERSION 13). See ADR 0019.
      if (!d.objectStoreNames.contains(TARUH_DB_STORES.settings)) {
        d.createObjectStore(TARUH_DB_STORES.settings, { keyPath: 'key' });
      }
      // TepuQ Tubuh settings store (added in DB_VERSION 13). See ADR 0020.
      if (!d.objectStoreNames.contains(TUBUH_DB_STORES.settings)) {
        d.createObjectStore(TUBUH_DB_STORES.settings, { keyPath: 'key' });
      }
      // TepuQ Suara settings store (added in DB_VERSION 14). See ADR 0021.
      if (!d.objectStoreNames.contains(SUARA_DB_STORES.settings)) {
        d.createObjectStore(SUARA_DB_STORES.settings, { keyPath: 'key' });
      }
      // TariQ Garis settings store (added in DB_VERSION 14). See ADR 0022.
      if (!d.objectStoreNames.contains(GARIS_DB_STORES.settings)) {
        d.createObjectStore(GARIS_DB_STORES.settings, { keyPath: 'key' });
      }
      // TariQ Bentuk settings store (added in DB_VERSION 15). See ADR 0023.
      if (!d.objectStoreNames.contains(BENTUK_DB_STORES.settings)) {
        d.createObjectStore(BENTUK_DB_STORES.settings, { keyPath: 'key' });
      }
      // v7 migration: existing objects gain the Kata toggle (true unless the
      // name is multi-word and therefore not spellable).
      await addKataEnabledToExistingObjects(tx);
      // Refresh starter image URLs once per version bump. This keeps bundled
      // asset paths in sync without racing against runtime user edits.
      await refreshStarterImageUrlsInTransaction(tx);
    };

  });
}

async function fetchAssetBlob(path) {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    const blob = await res.blob();
    // iOS Safari is strict about Blob MIME type for object URLs.
    // Make sure starter JPGs are stored with the correct image/jpeg type.
    if (path.endsWith('.jpg') && (!blob.type || blob.type === 'image/jpg' || blob.type === '')) {
      return new Blob([blob], { type: 'image/jpeg' });
    }
    return blob;
  } catch {
    return null;
  }
}

export async function seedDefaults() {
  // Seed objects immediately so the UI can bootstrap without waiting for assets.
  const tx = db.transaction(['objects', 'settings', 'meta'], 'readwrite');
  const objStore = tx.objectStore('objects');
  STARTER_OBJECTS.forEach((s, i) => {
    const id = 'obj_' + String(i + 1).padStart(3, '0');
    objStore.put({
      id,
      name: s.name,
      ttsText: s.name,
      color: s.color,
      animation: 'random',
      imageUrl: starterImageUrl(s),
      imageBlob: null,
      imageSource: 'starter',
      audioBlob: null,
      useRecording: false,
      audioType: 'tts',
      active: true,
      kataEnabled: s.kataEnabled !== false,
      order: i,
      keyBindings: [],
      source: s.source || 'starter',
    });
  });
  tx.objectStore('settings').put({ key: 'settings', ...DEFAULT_SETTINGS, _source: 'default' });
  tx.objectStore('meta').put({ key: 'meta', version: '3.0', lastModified: Date.now() });
  // Default image blobs are loaded in the background so first paint stays fast.
  // imageBlob is left null here and fetched asynchronously by loadStarterAssets.
  await txComplete(tx);

  // Starter images are served as normal HTTP URLs from /assets/starter/.
  // We only store the URL, not a Blob, so the browser can cache them and
  // so iOS Safari does not struggle with Blob MIME types.
  return;
}

// v7 migration: every existing object gains the Kata enable toggle. Single-word
// names become spellable in TepuQ Kata; multi-word names ("Sikat Gigi") stay
// disabled because they cannot be spelled as one word. Only objects missing the
// toggle are touched, so user choices survive later upgrades.
function addKataEnabledToExistingObjects(tx) {
  return new Promise((resolve, reject) => {
    const store = tx.objectStore('objects');
    const getAllReq = store.getAll();
    getAllReq.onsuccess = () => {
      const objects = getAllReq.result || [];
      objects.forEach((o) => {
        if (typeof o.kataEnabled !== 'boolean') {
          store.put({
            ...o,
            kataEnabled: !String(o.name || '').trim().includes(' '),
          });
        }
      });
      resolve();
    };
    getAllReq.onerror = () => reject(getAllReq.error);
  });
}

function refreshStarterImageUrlsInTransaction(tx) {
  return new Promise((resolve, reject) => {
    const store = tx.objectStore('objects');
    const getAllReq = store.getAll();
    getAllReq.onsuccess = () => {
      const objects = getAllReq.result || [];
      STARTER_OBJECTS.forEach((s, i) => {
        const id = 'obj_' + String(i + 1).padStart(3, '0');
        const existing = objects.find((o) => o.id === id);
        if (!existing) return;
        // Only refresh the URL if the user has not replaced it with a custom photo.
        if (existing.imageSource === 'custom') return;
        if (existing.imageUrl !== starterImageUrl(s)) {
          store.put({
            ...existing,
            imageUrl: starterImageUrl(s),
            imageSource: 'starter',
          });
        }
      });
      resolve();
    };
    getAllReq.onerror = () => reject(getAllReq.error);
  });
}

// Starter image URLs must always carry the current DB_VERSION query string:
// when bundled assets change, the new version forces the browser to fetch the
// updated file instead of serving a stale cached image (Brave/Android cache
// aggressively). Normalizing on every load — not only on DB upgrade — keeps
// stored and in-memory URLs in sync the moment the new build runs.
async function normalizeStarterImageUrls(objs) {
  const starterById = Object.fromEntries(
    STARTER_OBJECTS.map((s, i) => ['obj_' + String(i + 1).padStart(3, '0'), s])
  );
  const changed = [];
  for (const o of objs) {
    const s = starterById[o.id];
    if (!s || !o.imageUrl) continue;
    // Older databases stored the bare relative path ("assets/starter/…");
    // accept both spellings so every load migrates them to the absolute form.
    const bare = o.imageUrl.split('?')[0];
    const starter = s.image || '';
    if (bare !== starter && bare !== `/${starter}`) continue;
    const expected = starterImageUrl(s);
    if (o.imageUrl !== expected) {
      o.imageUrl = expected;
      changed.push(o);
    }
  }
  for (const o of changed) await putObject(o);
  return objs;
}

export async function loadData() {
  let [objs, sets] = await Promise.all([getAllObjects(), getSettings()]);
  if (objs.length === 0) {
    await seedDefaults();
    return loadData();
  }
  objs = await normalizeStarterImageUrls(objs);
  await reconcileObjectSources(objs);
  const settings = await reconcileSettings(sets);
  return { objects: objs, settings };
}

// A starter object that is still byte-for-byte identical to its bundled
// definition counts as untouched. Any deviation (name, photo, audio, keys,
// color, ...) means the parent customized it, so it must sync and export.
export function isStarterObjectUntouched(o, s) {
  return (
    o.name === s.name &&
    o.ttsText === s.name &&
    o.color === s.color &&
    o.imageUrl === starterImageUrl(s) &&
    o.imageBlob == null &&
    o.imageSource === 'starter' &&
    o.audioBlob == null &&
    o.useRecording === false &&
    (o.keyBindings || []).length === 0 &&
    o.active === true &&
    o.kataEnabled === (s.kataEnabled !== false)
  );
}

// Mark previously edited starter objects as custom so they are included in
// cloud push and ZIP export. Runs on every load; already-custom objects are
// skipped, so it only writes once per customized object.
export async function reconcileObjectSources(objs) {
  const starterById = Object.fromEntries(
    STARTER_OBJECTS.map((s, i) => ['obj_' + String(i + 1).padStart(3, '0'), s])
  );
  for (const o of objs) {
    const s = starterById[o.id];
    if (!s || o.source === 'custom') continue;
    if (!isStarterObjectUntouched(o, s)) {
      await putObject({ ...o, source: 'custom' });
      o.source = 'custom';
    }
  }
}

async function reconcileSettings(stored) {
  // If the user has never customized settings, keep them on the latest defaults.
  // Once the user saves settings explicitly, we respect their choices and stop overwriting.
  if (stored._source !== 'user') {
    const fresh = { ...DEFAULT_SETTINGS, _source: 'default' };
    await putSettings(fresh);
    return fresh;
  }
  return { ...DEFAULT_SETTINGS, ...stored };
}

function txComplete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function resetDatabase() {
  return new Promise((resolve, reject) => {
    if (db) {
      db.close();
      db = null;
    }
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Database reset blocked by another tab'));
  });
}

export function getAllObjects() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['objects'], 'readonly');
    const store = tx.objectStore('objects');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export function getSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['settings'], 'readonly');
    const req = tx.objectStore('settings').get('settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putObject(obj) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['objects'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore('objects').put(obj);
  });
}

export function putSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['settings'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore('settings').put({ key: 'settings', ...s });
  });
}

export function deleteObject(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['objects'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore('objects').delete(id);
  });
}

export function putMeta(meta) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['meta'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore('meta').put({ key: 'meta', ...meta });
  });
}

export function getMeta() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['meta'], 'readonly');
    const req = tx.objectStore('meta').get('meta');
    req.onsuccess = () => resolve(req.result || {});
    req.onerror = () => reject(req.error);
  });
}

// ---- TepuQ Kata data access -----------------------------------------------
// Kata owns two stores (kata_settings, kata_progress) inside the shared
// tepuq_db. Its word list is NOT a separate store anymore: since v7 Kata reads
// the shared `objects` store and projects it into the shape the Kata game
// expects via loadKataWordsFromObjects(). See ADR 0003 / plan-shared-word-library.

// Project the shared object library into Kata word records. This is the single
// adapter seam: the Kata game and admin keep their word-record shape while the
// underlying data is Gambar's object store. Objects with a multi-word name are
// excluded (not spellable), even if their toggle was somehow set.
export async function loadKataWordsFromObjects() {
  const objects = await getAllObjects();
  return objects
    .filter((o) => o.kataEnabled && !String(o.name || '').trim().includes(' '))
    .map((o) => ({
      id: o.id,
      word: String(o.name || '').toLowerCase(),
      display: o.name,
      enabled: !!o.kataEnabled,
      imageUrl: o.imageUrl || null,
      imageBlob: o.imageBlob || null,
      audioBlob: o.audioBlob || null,
      useRecording: !!o.useRecording,
      audioType: o.audioType || 'tts',
      category: 'default',
      order: o.order,
      source: o.source,
    }));
}

export function getKataSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([KATA_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(KATA_DB_STORES.settings).get('kata_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putKataSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([KATA_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(KATA_DB_STORES.settings).put({ key: 'kata_settings', ...s });
  });
}

export function getKataProgress() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([KATA_DB_STORES.progress], 'readonly');
    const req = tx.objectStore(KATA_DB_STORES.progress).get('kata_progress');
    req.onsuccess = () => resolve(req.result || { ...KATA_DEFAULT_PROGRESS });
    req.onerror = () => reject(req.error);
  });
}

export function putKataProgress(p) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([KATA_DB_STORES.progress], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(KATA_DB_STORES.progress).put({ key: 'kata_progress', ...p });
  });
}

// Load all Kata data for the game/admin. Words come from the shared object
// library (seeded by Gambar's seedDefaults), settings/progress from their own
// stores. Mirrors loadData().
export async function loadKataData() {
  let [words, settings, progress] = await Promise.all([
    loadKataWordsFromObjects(),
    getKataSettings(),
    getKataProgress(),
  ]);
  const reconciled = await reconcileKataSettings(settings);
  return { words, settings: reconciled, progress };
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves Kata settings explicitly, keep them on the defaults.
async function reconcileKataSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...KATA_DEFAULT_SETTINGS, _source: 'default' };
    await putKataSettings(fresh);
    return fresh;
  }
  return { ...KATA_DEFAULT_SETTINGS, ...stored };
}

// ---- TepuQ Cari data access ---------------------------------------------
// TepuQ Cari owns one store (cari_settings) inside the shared tepuq_db. Its photo
// pool is NOT a separate store: it plays with the shared `objects` store.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getCariSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([CARI_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(CARI_DB_STORES.settings).get('cari_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putCariSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([CARI_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(CARI_DB_STORES.settings).put({ key: 'cari_settings', ...s });
  });
}

// Load TepuQ Cari settings for the game/admin, mirroring loadKataData().
export async function loadCariSettings() {
  return reconcileCariSettings(await getCariSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TepuQ Cari settings explicitly, keep them on the defaults.
async function reconcileCariSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...CARI_DEFAULT_SETTINGS, _source: 'default' };
    await putCariSettings(fresh);
    return fresh;
  }
  return { ...CARI_DEFAULT_SETTINGS, ...stored };
}

// ---- TariQ Pasang data access -------------------------------------------
// TariQ Pasang owns one store (pasang_settings) inside the shared tepuq_db. Its
// photo pool is NOT a separate store: it plays with the shared `objects` store.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getPasangSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([PASANG_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(PASANG_DB_STORES.settings).get('pasang_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putPasangSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([PASANG_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(PASANG_DB_STORES.settings).put({ key: 'pasang_settings', ...s });
  });
}

// Load TariQ Pasang settings for the game/admin, mirroring loadCariSettings().
export async function loadPasangSettings() {
  return reconcilePasangSettings(await getPasangSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TariQ Pasang settings explicitly, keep them on the defaults.
async function reconcilePasangSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...PASANG_DEFAULT_SETTINGS, _source: 'default' };
    await putPasangSettings(fresh);
    return fresh;
  }
  return { ...PASANG_DEFAULT_SETTINGS, ...stored };
}

// ---- TepuQ Balon data access ---------------------------------------------
// TepuQ Balon owns one store (balon_settings) inside the shared tepuq_db. Its
// photo pool is NOT a separate store: it plays with the shared `objects` store.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getBalonSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([BALON_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(BALON_DB_STORES.settings).get('balon_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putBalonSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([BALON_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(BALON_DB_STORES.settings).put({ key: 'balon_settings', ...s });
  });
}

// Load TepuQ Balon settings for the game/admin, mirroring loadCariSettings().
export async function loadBalonSettings() {
  return reconcileBalonSettings(await getBalonSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TepuQ Balon settings explicitly, keep them on the defaults.
async function reconcileBalonSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...BALON_DEFAULT_SETTINGS, _source: 'default' };
    await putBalonSettings(fresh);
    return fresh;
  }
  return { ...BALON_DEFAULT_SETTINGS, ...stored };
}

// ---- TepuQ Hitung data access --------------------------------------------
// TepuQ Hitung owns one store (hitung_settings) inside the shared tepuq_db. It
// counts copies of the objects switched on for TepuQ Gambar (`active`), so its
// content pool is NOT a separate store: it reads the shared `objects` store.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getHitungSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([HITUNG_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(HITUNG_DB_STORES.settings).get('hitung_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putHitungSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([HITUNG_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(HITUNG_DB_STORES.settings).put({ key: 'hitung_settings', ...s });
  });
}

// Load TepuQ Hitung settings for the game/admin, mirroring loadBalonSettings().
export async function loadHitungSettings() {
  return reconcileHitungSettings(await getHitungSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TepuQ Hitung settings explicitly, keep them on the defaults.
async function reconcileHitungSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...HITUNG_DEFAULT_SETTINGS, _source: 'default' };
    await putHitungSettings(fresh);
    return fresh;
  }
  return { ...HITUNG_DEFAULT_SETTINGS, ...stored };
}

// ---- TepuQ Musik data access ---------------------------------------------
// TepuQ Musik owns one store (musik_settings) inside the shared tepuq_db. It
// needs NO content store at all: its five xylophone bars are built in.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getMusikSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([MUSIK_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(MUSIK_DB_STORES.settings).get('musik_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putMusikSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([MUSIK_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(MUSIK_DB_STORES.settings).put({ key: 'musik_settings', ...s });
  });
}

// Load TepuQ Musik settings for the game/admin, mirroring loadBalonSettings().
export async function loadMusikSettings() {
  return reconcileMusikSettings(await getMusikSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TepuQ Musik settings explicitly, keep them on the defaults.
async function reconcileMusikSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...MUSIK_DEFAULT_SETTINGS, _source: 'default' };
    await putMusikSettings(fresh);
    return fresh;
  }
  return { ...MUSIK_DEFAULT_SETTINGS, ...stored };
}

// ---- TariQ Taruh data access ---------------------------------------------
// TariQ Taruh owns one store (taruh_settings) inside the shared tepuq_db. It
// plays with the objects switched on for TepuQ Gambar (`active`), so its
// content pool is NOT a separate store: it reads the shared `objects` store.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getTaruhSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TARUH_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(TARUH_DB_STORES.settings).get('taruh_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putTaruhSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TARUH_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(TARUH_DB_STORES.settings).put({ key: 'taruh_settings', ...s });
  });
}

// Load TariQ Taruh settings for the game/admin, mirroring loadBalonSettings().
export async function loadTaruhSettings() {
  return reconcileTaruhSettings(await getTaruhSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TariQ Taruh settings explicitly, keep them on the defaults.
async function reconcileTaruhSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...TARUH_DEFAULT_SETTINGS, _source: 'default' };
    await putTaruhSettings(fresh);
    return fresh;
  }
  return { ...TARUH_DEFAULT_SETTINGS, ...stored };
}

// ---- TepuQ Tubuh data access ---------------------------------------------
// TepuQ Tubuh owns one store (tubuh_settings) inside the shared tepuq_db. It
// needs NO content store at all: its body parts are built in.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getTubuhSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TUBUH_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(TUBUH_DB_STORES.settings).get('tubuh_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putTubuhSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TUBUH_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(TUBUH_DB_STORES.settings).put({ key: 'tubuh_settings', ...s });
  });
}

// Load TepuQ Tubuh settings for the game/admin, mirroring loadBalonSettings().
export async function loadTubuhSettings() {
  return reconcileTubuhSettings(await getTubuhSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TepuQ Tubuh settings explicitly, keep them on the defaults.
async function reconcileTubuhSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...TUBUH_DEFAULT_SETTINGS, _source: 'default' };
    await putTubuhSettings(fresh);
    return fresh;
  }
  return { ...TUBUH_DEFAULT_SETTINGS, ...stored };
}

// ---- TepuQ Suara data access ---------------------------------------------
// TepuQ Suara owns one store (suara_settings) inside the shared tepuq_db. Its
// nine photos and nine sounds are built in (public/assets/suara/), so there is
// no content store. Settings stay per-Device like Kata's (not part of the sync
// payload).

export function getSuaraSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SUARA_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(SUARA_DB_STORES.settings).get('suara_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putSuaraSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SUARA_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(SUARA_DB_STORES.settings).put({ key: 'suara_settings', ...s });
  });
}

// Load TepuQ Suara settings for the game/admin, mirroring loadBalonSettings().
export async function loadSuaraSettings() {
  return reconcileSuaraSettings(await getSuaraSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TepuQ Suara settings explicitly, keep them on the defaults.
async function reconcileSuaraSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...SUARA_DEFAULT_SETTINGS, _source: 'default' };
    await putSuaraSettings(fresh);
    return fresh;
  }
  return { ...SUARA_DEFAULT_SETTINGS, ...stored };
}

// ---- TariQ Garis data access ---------------------------------------------
// TariQ Garis owns one store (garis_settings) inside the shared tepuq_db. It
// needs NO content store at all: its roads are built in.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getGarisSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([GARIS_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(GARIS_DB_STORES.settings).get('garis_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putGarisSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([GARIS_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(GARIS_DB_STORES.settings).put({ key: 'garis_settings', ...s });
  });
}

// Load TariQ Garis settings for the game/admin, mirroring loadBalonSettings().
export async function loadGarisSettings() {
  return reconcileGarisSettings(await getGarisSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TariQ Garis settings explicitly, keep them on the defaults.
async function reconcileGarisSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...GARIS_DEFAULT_SETTINGS, _source: 'default' };
    await putGarisSettings(fresh);
    return fresh;
  }
  return { ...GARIS_DEFAULT_SETTINGS, ...stored };
}

// ---- TariQ Bentuk data access ---------------------------------------------
// TariQ Bentuk owns one store (bentuk_settings) inside the shared tepuq_db. It
// needs NO content store at all: its shapes are built in.
// Settings stay per-Device like Kata's (not part of the sync payload).

export function getBentukSettings() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([BENTUK_DB_STORES.settings], 'readonly');
    const req = tx.objectStore(BENTUK_DB_STORES.settings).get('bentuk_settings');
    req.onsuccess = () => {
      const s = req.result || {};
      delete s.key;
      resolve(s);
    };
    req.onerror = () => reject(req.error);
  });
}

export function putBentukSettings(s) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([BENTUK_DB_STORES.settings], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(BENTUK_DB_STORES.settings).put({ key: 'bentuk_settings', ...s });
  });
}

// Load TariQ Bentuk settings for the game/admin, mirroring loadBalonSettings().
export async function loadBentukSettings() {
  return reconcileBentukSettings(await getBentukSettings());
}

// Same default-vs-user reconciliation pattern as Gambar's reconcileSettings:
// until the parent saves TariQ Bentuk settings explicitly, keep them on the defaults.
async function reconcileBentukSettings(stored) {
  if (stored._source !== 'user') {
    const fresh = { ...BENTUK_DEFAULT_SETTINGS, _source: 'default' };
    await putBentukSettings(fresh);
    return fresh;
  }
  return { ...BENTUK_DEFAULT_SETTINGS, ...stored };
}
