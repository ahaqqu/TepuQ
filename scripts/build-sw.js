#!/usr/bin/env bun
// Generates dist/sw.js after `vite build`.
//
// The service worker has to name every file it precaches, and Vite gives the
// bundles content-hashed names only at build time. So this walks the finished
// dist/ tree, hashes each file the browser can load, and injects the list into
// scripts/service-worker.template.js. The combined hash becomes the SW cache
// name, which makes every build install a fresh cache and drop the old one.
//
// Run by `bun run build`; there is nothing to run in `bun run dev` (the dev
// server is intentionally service-worker-free).

import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DIST = path.join(ROOT, 'dist');
const TEMPLATE = path.join(HERE, 'service-worker.template.js');

// Only files the browser can actually use. This keeps README/ARCHITECTURE
// markdown, source maps and Cloudflare's _redirects/_headers out of the cache.
const PRECACHE_EXTENSIONS = new Set([
  '.html', '.js', '.css', '.json',
  '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico',
  '.mp3', '.wav', '.ogg',
]);

// The worker itself must never be precached (it is not there when we walk,
// but a second run without a clean build must not pick it up either).
const SKIP_NAMES = new Set(['sw.js']);

export function isPrecachedFile(relativePath) {
  const name = relativePath.split('/').pop();
  if (!name || SKIP_NAMES.has(name)) return false;
  return PRECACHE_EXTENSIONS.has(path.extname(name).toLowerCase());
}

// A stable hash of the build: file paths plus their content hashes, sorted so
// the order the filesystem returns them cannot change the version.
export function computeVersion(entries) {
  const hash = createHash('sha256');
  for (const entry of [...entries].sort((a, b) => a.url.localeCompare(b.url))) {
    hash.update(`${entry.url}\0${entry.hash}\n`);
  }
  return hash.digest('hex').slice(0, 16);
}

async function collect(dir, base = dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...await collect(full, base));
      continue;
    }

    const relative = path.relative(base, full).split(path.sep).join('/');
    if (!isPrecachedFile(relative)) continue;

    const bytes = await readFile(full);
    out.push({
      url: `/${relative}`,
      hash: createHash('sha256').update(bytes).digest('hex'),
      size: bytes.length,
    });
  }

  return out;
}

async function main() {
  const files = await collect(DIST);
  const precache = files.map((file) => file.url).sort();

  if (!precache.includes('/index.html')) {
    throw new Error('dist/index.html is missing — run vite build first');
  }

  const version = computeVersion(files);
  const template = await readFile(TEMPLATE, 'utf8');
  const worker = template
    .replaceAll('__SW_VERSION__', JSON.stringify(version))
    .replaceAll('__SW_PRECACHE__', JSON.stringify(precache, null, 2));

  if (worker.includes('__SW_')) {
    throw new Error('service worker template still contains placeholders');
  }

  await writeFile(path.join(DIST, 'sw.js'), worker);

  const total = files.reduce((sum, file) => sum + file.size, 0);
  console.log(
    `[sw] ${precache.length} files (${(total / 1024 / 1024).toFixed(2)} MiB), cache tepuq-${version}`,
  );
}

// Importing this module (tests) must not run the generator.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('[sw] failed:', error);
    process.exit(1);
  });
}
