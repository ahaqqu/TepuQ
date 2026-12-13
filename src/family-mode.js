// Family mode: the public app never shows cloud sync. A family enters through
// the unlisted /keluarga URL once; the flag is remembered so the installed PWA
// (whose manifest start_url is "/") keeps family mode on that device, and every
// later visit to "/" is canonicalised back to /keluarga.
//
// This is a visibility switch, not a security boundary: the sync API still
// requires the family credentials.

const STORAGE_KEY = 'tepuq_family';
export const FAMILY_PATH = '/keluarga';

// localStorage can be unavailable (private mode). Family mode simply stays
// off rather than breaking the app.
function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// "/keluarga", "/keluarga/" and "" are answered; other paths are not.
export function isFamilyPath(pathname) {
  return (pathname || '').replace(/\/+$/, '') === FAMILY_PATH;
}

export function isFamilyMode() {
  const store = storage();
  return !!store && store.getItem(STORAGE_KEY) === '1';
}

export function initFamilyMode() {
  const onFamilyPath = isFamilyPath(location.pathname);
  const store = storage();
  if (onFamilyPath && store) {
    try { store.setItem(STORAGE_KEY, '1'); } catch { /* private mode */ }
  }
  const family = onFamilyPath || isFamilyMode();
  if (document.body) document.body.classList.toggle('family', family);
  return family;
}

// Where the Game Picker lives for this device.
export function familyPickerPath() {
  return isFamilyMode() ? FAMILY_PATH : '/';
}
