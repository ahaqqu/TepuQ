import { beforeEach, describe, expect, it } from 'vitest';
import {
  FAMILY_PATH,
  familyPickerPath,
  initFamilyMode,
  isFamilyMode,
  isFamilyPath,
} from '@/family-mode.js';

// happy-dom in this setup has no localStorage; family mode is exactly the
// feature that uses it, so give the test a real in-memory implementation.
const memory = new Map();
Object.defineProperty(window, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
    clear: () => memory.clear(),
  },
});

// The public app hides cloud sync. A family turns it on by opening the
// unlisted /keluarga URL once; the flag then survives reloads and installs.
describe('family mode', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.body.classList.remove('family');
    history.replaceState({}, '', '/');
  });

  it('recognizes the family picker path, with or without a trailing slash', () => {
    expect(isFamilyPath('/keluarga')).toBe(true);
    expect(isFamilyPath('/keluarga/')).toBe(true);
    expect(isFamilyPath('/keluarga//')).toBe(true);
    expect(isFamilyPath('/')).toBe(false);
    expect(isFamilyPath('/keluarga-2')).toBe(false);
    expect(isFamilyPath('/tepuq/keluarga')).toBe(false);
  });

  it('stays off on the public app', () => {
    expect(isFamilyMode()).toBe(false);
    expect(initFamilyMode()).toBe(false);
    expect(document.body.classList.contains('family')).toBe(false);
    expect(familyPickerPath()).toBe('/');
  });

  it('turns on at /keluarga, marks the page and remembers the device', () => {
    history.replaceState({}, '', FAMILY_PATH);

    expect(initFamilyMode()).toBe(true);
    expect(document.body.classList.contains('family')).toBe(true);
    expect(isFamilyMode()).toBe(true);
    expect(familyPickerPath()).toBe(FAMILY_PATH);
  });
});
