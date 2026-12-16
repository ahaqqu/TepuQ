import { describe, it, expect, beforeEach } from 'vitest';
import {
  GAME_ROUTES,
  routeFromPath,
  pushGameRoute,
  pushPickerRoute,
  normalizeLoadedPath,
  setPageTitle,
} from '@/router.js';

// Every game has its own URL (/tepuq/cari …) so a shared link or a refresh
// lands the child straight back in that game. The router maps pathnames to
// games and keeps the address bar in step with the Game Picker's flows.
describe('game URL routes', () => {
  // Drive the router to a path without adding a history entry.
  function goto(path) {
    history.replaceState({}, '', path);
  }

  // Count real pushState calls to prove a "no-op" really is one.
  function countPushes() {
    const real = history.pushState.bind(history);
    let pushes = 0;
    history.pushState = (...args) => {
      pushes += 1;
      return real(...args);
    };
    return { total: () => pushes, stop: () => { history.pushState = real; } };
  }

  beforeEach(() => {
    goto('/');
  });

  it('gives every game its own /tepuq/<game> URL', () => {
    expect(GAME_ROUTES).toEqual({
      bebas: '/tepuq/bebas',
      target: '/tepuq/target',
      cari: '/tepuq/cari',
      pasang: '/tepuq/pasang',
      kata: '/tepuq/kata',
      lari: '/tepuq/lari',
      balon: '/tepuq/balon',
      hitung: '/tepuq/hitung',
      musik: '/tepuq/musik',
      taruh: '/tepuq/taruh',
      tubuh: '/tepuq/tubuh',
      suara: '/tepuq/suara',
      garis: '/tepuq/garis',
      bentuk: '/tepuq/bentuk',
    });
  });

  it('recognizes a game URL and tolerates a trailing slash', () => {
    expect(routeFromPath('/tepuq/cari')).toBe('cari');
    expect(routeFromPath('/tepuq/cari/')).toBe('cari');
    expect(routeFromPath('/tepuq/bebas')).toBe('bebas');
    expect(routeFromPath('/tepuq/balon')).toBe('balon');
    expect(routeFromPath('/tepuq/hitung')).toBe('hitung');
    expect(routeFromPath('/tepuq/musik/')).toBe('musik');
    expect(routeFromPath('/tepuq/taruh')).toBe('taruh');
    expect(routeFromPath('/tepuq/tubuh/')).toBe('tubuh');
    expect(routeFromPath('/tepuq/suara')).toBe('suara');
    expect(routeFromPath('/tepuq/garis/')).toBe('garis');
    expect(routeFromPath('/tepuq/target/')).toBe('target');
  });

  it('the Game Picker has no route: "/" and unknown paths return null', () => {
    expect(routeFromPath('/')).toBeNull();
    expect(routeFromPath('/tepuq')).toBeNull();
    expect(routeFromPath('/tepuq/')).toBeNull();
    expect(routeFromPath('/halo')).toBeNull();
    // Tembak is a standalone page at /tembak/, not a shell route.
    expect(routeFromPath('/tembak/')).toBeNull();
  });

  it('picking a game puts its URL in the address bar, once', () => {
    pushGameRoute('cari');
    expect(location.pathname).toBe('/tepuq/cari');
    const pushes = countPushes();
    try {
      pushGameRoute('cari'); // already there (deep link, browser back)
      expect(pushes.total()).toBe(0);
    } finally {
      pushes.stop();
    }
  });

  it('leaving a game puts the address bar back to the picker URL', () => {
    goto('/tepuq/kata');
    pushPickerRoute();
    expect(location.pathname).toBe('/');
    const pushes = countPushes();
    try {
      pushPickerRoute(); // already at "/"
      expect(pushes.total()).toBe(0);
    } finally {
      pushes.stop();
    }
  });

  it('a deep link keeps its canonical game URL and names the game', () => {
    goto('/tepuq/pasang/');
    expect(normalizeLoadedPath()).toBe('pasang');
    expect(location.pathname).toBe('/tepuq/pasang');
    expect(location.search).toBe('');
  });

  it('an unknown path folds back to the Game Picker at "/"', () => {
    goto('/tepuq/bukan-game');
    expect(normalizeLoadedPath()).toBeNull();
    expect(location.pathname).toBe('/');
  });

  it('keeps the family picker URL when it is the picker path', () => {
    goto('/keluarga');
    expect(normalizeLoadedPath('/keluarga')).toBeNull();
    expect(location.pathname).toBe('/keluarga');

    goto('/tidak-dikenal');
    expect(normalizeLoadedPath('/keluarga')).toBeNull();
    expect(location.pathname).toBe('/keluarga');
  });

  it('leaving a game returns to the family picker URL in family mode', () => {
    goto('/tepuq/kata');
    pushPickerRoute('/keluarga');
    expect(location.pathname).toBe('/keluarga');

    const pushes = countPushes();
    try {
      pushPickerRoute('/keluarga'); // already there
      expect(pushes.total()).toBe(0);
    } finally {
      pushes.stop();
    }
  });

  it('names the game in the tab title, and resets it for the picker', () => {
    setPageTitle('cari');
    expect(document.title).toBe('TepuQ Cari · TepuQ & TariQ');

    goto('/tepuq/cari');
    pushGameRoute('cari'); // no history push, but the title is already right
    expect(document.title).toBe('TepuQ Cari · TepuQ & TariQ');

    pushPickerRoute();
    expect(document.title).toBe('TepuQ & TariQ');
  });
});
