# Touch and UI rules

Read before changing input handlers, interactive UI, picker layout, or CSS.

## Mobile taps

**Trap:** `src/gambar-game/input.js` calls `preventDefault()` on `touchstart`.
That cancels the synthetic click and focus, breaking native links/forms while the
handlers run. Gambar's handlers bind only in Bebas/Target; its empty-state Admin
link is the native control at risk.

1. Never `preventDefault()` while `#emptyState` is visible. Escape and
   context-menu handlers are exceptions; they cannot activate the link.
2. Skip `INPUT`, `TEXTAREA`, and `SELECT` entirely.
3. Prevent default only for live gameplay touches (mode running, empty hidden).
4. Keep `#backTrigger` listeners separate. It has `pointer-events: none` and is
   armed only in kiosk mode; kiosk stages stay below z-index 25 (Balon at 24).
5. Every game input handler returns early when `document.body` has `admin`.
6. Verify real phone taps on Admin, username/password, a picker button, and the
   empty-state Admin link (`tests/e2e/game-picker.spec.js` covers these).

## CSS

Styles import through `src/styles/main.css`:

- `base.css`: reset, loader, utilities, toast.
- `gameplay.css`: layout, sizing, touch/keyboard behavior, hit areas, functional
  animations, hints.
- `theme.css`: colors, gradients, decoration, picker appearance, hover/focus.
  Prefer it for visual changes.
- `admin.css`: shared admin and per-game tabs.
- Shared game styles: `kata.css` (also picker `--pick`), `cari.css`,
  `pasang.css`, `balon.css`, and `play-kit.css` for stage furniture,
  celebration, and empty state.
- Per-game styles are scoped: `hitung.css` → `#hitungStage`, `musik.css` →
  `#musikStage`, `taruh.css` → `#taruhStage`, `tubuh.css` → `#tubuhStage`,
  `suara.css` → `#suaraStage`, `garis.css` → `#garisStage`; Lari uses
  `src/lari-game/styles.css` → `#lariStage`.

Use `gameplay.css` when behavior depends on layout or animation.
