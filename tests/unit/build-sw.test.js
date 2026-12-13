import { describe, expect, it } from 'vitest';
import { computeVersion, isPrecachedFile } from '../../scripts/build-sw.js';

// The generated service worker precaches the whole built site. These tests
// guard the two rules that would quietly break offline play or bloat the
// cache: what gets listed, and when the cache version changes.
describe('service worker precache list', () => {
  it('includes the shell, hashed bundles, icons and every game\'s media', () => {
    const files = [
      'index.html',
      'assets/index-DoFTGxcN.js',
      'assets/index-CSLMplQq.css',
      'manifest.json',
      'icons/icon-192x192.png',
      'assets/starter/papa.webp',
      'assets/suara/kucing.mp3',
      'assets/sfx/success-chime.mp3',
      'tembak/index.html',
      'tembak/how-to-play.html',
      'tembak/vendor/three.core.js',
    ];

    for (const file of files) {
      expect(isPrecachedFile(file), file).toBe(true);
    }
  });

  it('leaves docs, source maps and Cloudflare files out of the cache', () => {
    const files = [
      'tembak/README.md',
      'tembak/ARCHITECTURE.md',
      'assets/index-DoFTGxcN.js.map',
      '_redirects',
      '_headers',
      'sw.js',
    ];

    for (const file of files) {
      expect(isPrecachedFile(file), file).toBe(false);
    }
  });
});

describe('service worker version', () => {
  it('changes when one file\'s content changes', () => {
    const before = computeVersion([{ url: '/assets/app.js', hash: 'aaa' }]);
    const after = computeVersion([{ url: '/assets/app.js', hash: 'bbb' }]);

    expect(after).not.toBe(before);
  });

  it('does not depend on the order the filesystem returns files in', () => {
    const a = computeVersion([
      { url: '/index.html', hash: '111' },
      { url: '/assets/app.js', hash: '222' },
    ]);
    const b = computeVersion([
      { url: '/assets/app.js', hash: '222' },
      { url: '/index.html', hash: '111' },
    ]);

    expect(a).toBe(b);
  });
});
