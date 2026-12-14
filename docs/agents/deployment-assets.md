# Deployment and assets

Read for Cloudflare, domain, analytics, media, or cache changes. PWA and
public/family contracts are in [`game-contracts.md`](game-contracts.md).

## Deployment

`.github/workflows/deploy.yml` deploys `dist/` to Cloudflare Pages and creates
the project if needed. After deploy, `deploy-smoke.yml` runs Playwright against
`https://tepuq.ahaqqu.com` and opens an issue on failure. Tembak is manual
(smoke checklist). Required secrets:

- Pages: `CLOUDFLARE_API_TOKEN` (`Cloudflare Pages:Edit`),
  `CLOUDFLARE_ACCOUNT_ID`, optional `CLOUDFLARE_PROJECT_NAME` (default
  `tepuq`).
- Sync: `TEPUQ_USER`, `TEPUQ_PASS`, `TEPUQ_JWT_SECRET`.

The workflow creates `TEPUQ_SYNC` KV if missing, writes its ID to
`wrangler.jsonc`, and strips JSONC comments before parsing. Wrangler is pinned
in `package.json`; no manual setup is needed.

### Analytics and domain

Web Analytics is dashboard-only: Workers & Pages → `tepuq` → **Metrics** →
**Enable**. It injects the cookieless beacon on the next deploy; verify
`static.cloudflareinsights.com/beacon.min.js` in the live page source. The
privacy page discloses it.

`tepuq.ahaqqu.com` is the production custom domain; `tepuq.pages.dev` remains the
origin. DNS lives at Digital Registra, outside Cloudflare:

1. In Cloudflare: Workers & Pages → `tepuq` → **Custom domains** → set up
   `tepuq.ahaqqu.com`.
2. Add CNAME `tepuq` → `tepuq.pages.dev`. Set up the domain first; the reverse
   order returns 522.

The app is hostname-agnostic, so the domain needs no base path, manifest, or API
change.

## Starter assets

`public/assets/` holds seeded images and audio; admin can replace any object's
photo or recording.

- Images are bright real photos from Unsplash/CC0 sources.
- Default audio is browser TTS; families can record their own.
- SFX live in `public/assets/sfx/`. Re-encode every new SFX as mono MP3, trim
  silence, keep it under 50 KB, and log the source/license in
  `docs/assets-sources.md`.
- The Suara pack (`public/assets/suara/`, 322 KB) is nine CC0 photos and nine
  clips, not seeded into IndexedDB. Each clip follows the same 50 KB limit and is
  logged with creator/license.

**Cache busting:** changing any `public/assets/starter/` file or bundled Suara
asset requires bumping `DB_VERSION` in `src/config.js` in the same commit. Stored
URLs carry `?v=<DB_VERSION>`; `src/db.js` normalizes them on load. For a replaced
Suara clip, also update its length in `SOUND_PACK`
(`src/suara-game/game-state.js`).
