# Deployment and assets

On-demand reference for Cloudflare deployment, analytics, the custom domain,
starter media, and cache-busting. The PWA/offline and public-vs-family
behavioural contracts are in [`game-contracts.md`](game-contracts.md).

## Cloudflare deployment notes

The GitHub Action in `.github/workflows/deploy.yml` deploys the `dist/` folder to
Cloudflare Pages. It will create the Pages project automatically if it does not
already exist. After a successful deploy, `.github/workflows/deploy-smoke.yml`
runs Playwright smoke tests (Gambar + Cari + Pasang + Kata + Lari + Balon +
Hitung + Musik + Taruh + Tubuh + Suara + Garis) against the live
**`https://tepuq.ahaqqu.com`** site and opens a GitHub issue on failure. TepuQ
Tembak has no automated E2E (the vendored Three.js page kept timing out
locally — verify it by hand, smoke checklist step 17). Required repository
secrets:

- `CLOUDFLARE_API_TOKEN` — with `Cloudflare Pages:Edit` permission.
- `CLOUDFLARE_ACCOUNT_ID` — from Cloudflare dashboard.
- `CLOUDFLARE_PROJECT_NAME` — optional, defaults to `tepuq`.

For cloud sync, also set these repository secrets:

- `TEPUQ_USER` — shared family sync username.
- `TEPUQ_PASS` — shared family sync password.
- `TEPUQ_JWT_SECRET` — JWT signing secret (long random string).

The GitHub Action creates the `TEPUQ_SYNC` KV namespace automatically if it is
missing and writes its ID into `wrangler.jsonc` before deploying. The deploy step
strips JSONC comments before parsing `wrangler.jsonc` so inline comments do not
break the workflow. No manual Wrangler setup is required.

Wrangler is a pinned dev dependency (`wrangler` in `package.json`). Local data
stays in the browser; the cloud deployment serves static files plus the optional
sync API.

### Web Analytics

Cloudflare Web Analytics is a dashboard switch, not code: Workers & Pages →
`tepuq` → **Metrics** → **Enable** under Web Analytics. Cloudflare injects the
cookieless beacon on the next deployment; no token, no consent banner, and the
privacy page already discloses it. Verify once with view-source on
`https://tepuq.ahaqqu.com/` that
`static.cloudflareinsights.com/beacon.min.js` is present. Installed PWAs pick the
beacon up on their next service-worker update (the new build changes the
precache).

### Custom domain

The project URL is **`https://tepuq.ahaqqu.com`** (the family-facing custom
domain on the `tepuq` Pages project). `https://tepuq.pages.dev` remains the
underlying Pages origin; post-deploy smoke tests target
**`https://tepuq.ahaqqu.com`**.

`ahaqqu.com` is **not** a Cloudflare zone (DNS lives at Digital Registra), so
the custom domain is a one-time manual setup that no workflow performs:

1. Add the domain in the Cloudflare dashboard: Workers & Pages → `tepuq` →
   **Custom domains** → **Set up a domain** → `tepuq.ahaqqu.com`.
2. Add a `CNAME` record at the DNS provider: name `tepuq`, target
   `tepuq.pages.dev`. Do the dashboard step **first** — a CNAME pointing at
   Pages before the domain association exists returns `522`.

The app is hostname-agnostic (relative asset paths, same-origin `/api/*` calls),
so a root-level custom domain needs no `base` path, manifest, or API changes.

## Starter assets

Default images and audio are bundled in `public/assets/` and seeded into
IndexedDB on first run.

- **Images:** bright real photographs from Unsplash and CC0 sources.
- **Audio:** default uses browser Text-to-Speech; parents can record their own
  voice per object in admin mode.
- **SFX:** all game/menu sound effects (found on **Pixabay** or **Mixkit**) live
  in `public/assets/sfx/` and must stay tiny. **Every new SFX must be re-encoded
  to mono MP3 with silence trimmed, under 50 KB per file** (the whole SFX bundle
  is currently ~100 KB). Record the original asset source + license in
  `docs/assets-sources.md`; re-encoding/modifying is permitted by the Mixkit and
  Pixabay free licenses.
- **TepuQ Suara pack:** nine CC0 photos and nine CC0 sound clips (real animal and
  vehicle sounds) live in `public/assets/suara/`, 322 KB in total. They are not
  seeded into IndexedDB: the game builds their versioned URLs itself
  (`src/suara-game/audio.js`). The same limits apply — every clip a mono MP3 with
  silence trimmed, under 50 KB, its source, creator and license logged in
  `docs/assets-sources.md`.
- Parents can replace any starter object’s photo or recording in admin mode.

### Cache-busting rule

Starter images are served as plain HTTP URLs and cached by the browser;
IndexedDB only stores the URL string. **Whenever a bundled starter image (or any
`public/assets/starter/` file) changes, bump `DB_VERSION` in `src/config.js` in
the same commit.** The version is baked into the stored starter URLs
(`?v=<DB_VERSION>`), and `src/db.js` normalizes the URLs on every load — so the
moment the new build runs, browsers request the new URL and fetch the updated
file instead of serving a stale cached image. Changing an asset without bumping
the version leaves browsers serving the old cached image. The same rule covers
TepuQ Suara's built-in pack (`public/assets/suara/`, also served as
`?v=<DB_VERSION>` URLs); when a clip is replaced, also update its length in
`SOUND_PACK` (`src/suara-game/game-state.js`), which the game keeps time by.

See `docs/assets-sources.md` for the full list of files, URLs, and licenses.
