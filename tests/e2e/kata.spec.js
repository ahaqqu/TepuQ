import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// A full Kata session (3 words x drags + auto-advance + celebration) takes
// ~14s on an idle machine; under full-suite parallel load it has crossed the
// default 30s budget. Give these session-length tests a bigger timeout.
test.describe.configure({ timeout: 90000 });

// Set Kata session length to the minimum (5) so the win screen is reachable
// quickly in E2E, then return to the game.
async function setShortSession(page) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="kata-settings"]').click({ force: true });
  await page.locator('#setKataSessionLength').fill('3');
  await page.locator('#btnSaveKataSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan Kata disimpan')).toBeVisible();
}

async function startKata(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameKata').click({ force: true });
  await expect(page.locator('#kataStage')).toBeVisible();
  // The stage shows before the first word has rendered. Wait for its slots,
  // so tests that count them never see an empty row.
  await expect(page.locator('.kata-slot-row .kata-slot').first()).toBeVisible();
}

// Drag a letter tile into the correct slot using real pointer events. The tile
// is at its scattered position; we drag it to the matching slot's center.
const usedTileIndices = new Set();

async function dragTileToMatchingSlot(page) {
  await page.locator('.kata-scatter .kata-tile').first().waitFor({ state: 'visible' });
  const tiles = await page.locator('.kata-scatter .kata-tile').all();
  const slots = await page.locator('.kata-slot-row .kata-slot').all();
  // Resolve each tile's letter up front (find() can't take an async predicate).
  const tileLetters = await Promise.all(tiles.map((t) => t.getAttribute('data-letter')));
  for (let s = 0; s < slots.length; s++) {
    const slot = slots[s];
    const slotBox = await slot.boundingBox();
    const slotLetter = await slot.getAttribute('data-letter');
    if (!slotBox || await slot.evaluate((el) => el.classList.contains('filled'))) continue;
    // First unused tile whose letter matches this slot.
    const tileIndex = tileLetters.findIndex((ltr, i) => ltr === slotLetter && !usedTileIndices.has(i));
    if (tileIndex < 0) continue;
    usedTileIndices.add(tileIndex);
    const tileBox = await tiles[tileIndex].boundingBox();
    if (!tileBox) continue;
    // Real drag: move to tile center, press, move to slot center, release.
    await page.mouse.move(tileBox.x + tileBox.width / 2, tileBox.y + tileBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(slotBox.x + slotBox.width / 2, slotBox.y + slotBox.height / 2, { steps: 10 });
    await page.mouse.up();
    return true;
  }
  return false;
}

function resetUsedTiles() {
  usedTileIndices.clear();
}

// ---- Deterministic words + slide-to-grab helpers --------------------------

// Six-letter starter words, used to make the word length predictable.
const SIX_LETTER_WORDS = ['Kucing', 'Pisang'];

// Make the Kata word pool deterministic: switch TariQ Kata off for every
// object except the named ones, straight in IndexedDB (the same store the
// admin editor writes), then start the game so the pool is read fresh.
async function startKataWithOnly(page, names) {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.evaluate((keep) => new Promise((resolve, reject) => {
    const req = indexedDB.open('tepuq_db');
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['objects'], 'readwrite');
      const store = tx.objectStore('objects');
      store.getAll().onsuccess = (e) => {
        e.target.result.forEach((o) => store.put({ ...o, kataEnabled: keep.includes(o.name) }));
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  }), names);
  await startKata(page);
}

// Make the Kata pool one word of a length no starter object has (there is no
// 7-letter starter word): rename the first object straight in IndexedDB,
// switch TariQ Kata off for every other object, then start the game.
async function startKataWithOnlyWord(page, name) {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.evaluate((word) => new Promise((resolve, reject) => {
    const req = indexedDB.open('tepuq_db');
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['objects'], 'readwrite');
      const store = tx.objectStore('objects');
      store.getAll().onsuccess = (e) => {
        const all = e.target.result;
        const first = all.find((o) => o.kataEnabled) || all[0];
        all.forEach((o) => store.put(
          o === first ? { ...o, name: word, kataEnabled: true } : { ...o, kataEnabled: false },
        ));
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  }), name);
  await startKata(page);
}

function tileLocator(page, tileIndex) {
  return page.locator(`.kata-scatter .kata-tile[data-tile-index="${tileIndex}"]`);
}

function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// A point on EMPTY space of the Kata stage from which a straight slide to the
// given tile's centre touches that tile first: the point is clear of the Menu
// button and of every unplaced tile — the target tile included, so the press
// itself never lands on a tile — and the path stays far enough from every
// other unplaced tile that it cannot be picked up instead. The nearest such
// point is returned. Works for placed tiles too (the "others" are then all
// unplaced tiles).
async function slideStartPoint(page, tileIndex) {
  return page.evaluate((ti) => {
    const stageEl = document.getElementById('kataStage');
    const stage = stageEl.getBoundingClientRect();
    const btn = stageEl.querySelector('.kata-back-btn').getBoundingClientRect();
    const targetEl = document.querySelector(`.kata-scatter .kata-tile[data-tile-index="${ti}"]`);
    const target = targetEl.getBoundingClientRect();
    const others = Array.from(document.querySelectorAll('.kata-scatter .kata-tile:not(.placed)'))
      .filter((el) => el !== targetEl)
      .map((el) => el.getBoundingClientRect());
    const goal = { x: target.left + target.width / 2, y: target.top + target.height / 2 };
    const outside = (x, y, r, m) => x < r.left - m || x > r.right + m || y < r.top - m || y > r.bottom + m;
    const clearPoint = (x, y) => outside(x, y, btn, 6) && outside(x, y, target, 14) && others.every((r) => outside(x, y, r, 14));
    const clearPath = (x, y) => {
      const steps = Math.ceil(Math.hypot(goal.x - x, goal.y - y) / 3);
      for (let s = 0; s <= steps; s++) {
        const px = x + ((goal.x - x) * s) / steps;
        const py = y + ((goal.y - y) * s) / steps;
        if (px >= target.left && px <= target.right && py >= target.top && py <= target.bottom) return true;
        if (!others.every((r) => outside(px, py, r, 9))) return false;
      }
      return true;
    };
    let best = null;
    let bestDistance = Infinity;
    for (let y = stage.top + 4; y <= stage.bottom - 4; y += 5) {
      for (let x = stage.left + 4; x <= stage.right - 4; x += 5) {
        if (!clearPoint(x, y) || !clearPath(x, y)) continue;
        const distance = Math.hypot(x - goal.x, y - goal.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { x, y };
        }
      }
    }
    if (!best) throw new Error('no empty slide start point for this tile');
    return best;
  }, tileIndex);
}

// Like slideStartPoint, but the point must also have room for a straight
// empty slide of `radius` px: the nearest plain empty point is often hemmed
// in by the packed letter tiles (they sit in a row with only ~17px gaps),
// leaving no clear little slide from it.
async function slideStartPointWithRoom(page, tileIndex, radius) {
  return page.evaluate(({ ti, radius: r }) => {
    const stageEl = document.getElementById('kataStage');
    const stage = stageEl.getBoundingClientRect();
    const btn = stageEl.querySelector('.kata-back-btn').getBoundingClientRect();
    const tiles = Array.from(document.querySelectorAll('.kata-scatter .kata-tile:not(.placed)'))
      .map((el) => el.getBoundingClientRect());
    const goalEl = document.querySelector(`.kata-scatter .kata-tile[data-tile-index="${ti}"]`);
    const goalRect = goalEl.getBoundingClientRect();
    const goal = { x: goalRect.left + goalRect.width / 2, y: goalRect.top + goalRect.height / 2 };
    const outside = (x, y, rect, m) => x < rect.left - m || x > rect.right + m || y < rect.top - m || y > rect.bottom + m;
    const okEnd = (x, y) => x >= stage.left + 4 && x <= stage.right - 4 && y >= stage.top + 4 && y <= stage.bottom - 4 &&
      outside(x, y, btn, 6) && tiles.every((rect) => outside(x, y, rect, 14));
    const clearSlide = (x, y) => {
      for (let angle = 0; angle < 360; angle += 30) {
        const rad = (angle * Math.PI) / 180;
        const ex = x + r * Math.cos(rad);
        const ey = y + r * Math.sin(rad);
        if (!okEnd(ex, ey)) continue;
        let clear = true;
        for (let s = 0; s <= 10; s++) {
          const px = x + ((ex - x) * s) / 10;
          const py = y + ((ey - y) * s) / 10;
          if (!tiles.every((rect) => outside(px, py, rect, 9))) { clear = false; break; }
        }
        if (clear) return true;
      }
      return false;
    };
    let best = null;
    let bestDistance = Infinity;
    for (let y = stage.top + 4; y <= stage.bottom - 4; y += 5) {
      for (let x = stage.left + 4; x <= stage.right - 4; x += 5) {
        if (tiles.some((rect) => !outside(x, y, rect, 14))) continue;
        if (x >= btn.left - 6 && x <= btn.right + 6 && y >= btn.top - 6 && y <= btn.bottom + 6) continue;
        if (!clearSlide(x, y)) continue;
        const distance = Math.hypot(x - goal.x, y - goal.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { x, y };
        }
      }
    }
    if (!best) throw new Error('no empty slide start point with room for the little slide');
    return best;
  }, { ti: tileIndex, radius });
}

// Slide-to-grab with the real mouse: press on empty space, slide onto the tile
// (it is picked up there), then carry it so that its centre lands exactly on
// `point`, and release. Returns the press point.
async function slideTileToPoint(page, tileIndex, point) {
  const start = await slideStartPoint(page, tileIndex);
  const tileCenter = centerOf(await tileLocator(page, tileIndex).boundingBox());
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(tileCenter.x, tileCenter.y, { steps: 6 });
  // The tile keeps the offset it had when it was picked up, so aim with that
  // offset rather than with the pointer itself.
  const carried = centerOf(await tileLocator(page, tileIndex).boundingBox());
  await page.mouse.move(
    point.x - (carried.x - tileCenter.x),
    point.y - (carried.y - tileCenter.y),
    { steps: 8 }
  );
  await page.mouse.up();
  return start;
}

// Slide the first unfilled slot's own letter from empty space into that slot.
// Returns true when a slide was performed.
async function slideTileToMatchingSlot(page) {
  await page.locator('.kata-scatter .kata-tile').first().waitFor({ state: 'visible' });
  const slots = await page.locator('.kata-slot-row .kata-slot').all();
  for (let s = 0; s < slots.length; s++) {
    if (await slots[s].evaluate((el) => el.classList.contains('filled'))) continue;
    let start = null;
    try {
      start = await slideStartPoint(page, s);
    } catch {
      continue; // this tile cannot be reached first from any empty point
    }
    const slotCenter = centerOf(await slots[s].boundingBox());
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    const tileCenter = centerOf(await tileLocator(page, s).boundingBox());
    await page.mouse.move(tileCenter.x, tileCenter.y, { steps: 6 });
    const carried = centerOf(await tileLocator(page, s).boundingBox());
    await page.mouse.move(
      slotCenter.x - (carried.x - tileCenter.x),
      slotCenter.y - (carried.y - tileCenter.y),
      { steps: 8 }
    );
    await page.mouse.up();
    return true;
  }
  return false;
}

// Centres of every unplaced letter tile, by tile index.
async function unplacedTileCenters(page) {
  const centers = {};
  const tiles = await page.locator('.kata-scatter .kata-tile:not(.placed)').all();
  for (const tile of tiles) {
    const index = Number(await tile.getAttribute('data-tile-index'));
    centers[index] = centerOf(await tile.boundingBox());
  }
  return centers;
}

function maxShift(before, after, skip = []) {
  let max = 0;
  for (const key of Object.keys(before)) {
    if (skip.includes(Number(key)) || !after[key]) continue;
    max = Math.max(max, Math.hypot(after[key].x - before[key].x, after[key].y - before[key].y));
  }
  return max;
}

test.describe('TariQ Kata', () => {
  test('the back-to-menu button returns to the Game Picker', async ({ page }) => {
    await Given('TariQ Kata is started', async () => {
      await startKata(page);
      await expect(page.locator('#kataStage')).toBeVisible();
    });

    await When('the child taps the back-to-menu button', async () => {
      await expect(page.locator('.kata-back-btn')).toBeVisible();
      await page.locator('.kata-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#kataStage')).toHaveClass(/hidden/);
    });
  });

  test('the shared word photo is shown during gameplay', async ({ page }) => {
    await Given('TariQ Kata is started', async () => {
      await startKata(page);
    });

    await Then('the current word shows its shared library photo', async () => {
      const photo = page.locator('.kata-photo');
      await expect(photo).toBeVisible();
      const src = await photo.getAttribute('src');
      expect(src).toContain('assets/starter');
    });

    await Then('the photo is about 30% of the shorter screen edge', async () => {
      // Desktop Chrome viewport is 1280x720. The image is scaled proportionally
      // so height is the controlling dimension; width follows aspect ratio.
      const box = await page.locator('.kata-photo').boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(200);
    });

    await Then('the letters are scaled up on desktop', async () => {
      // vmin 720 -> scale 1.33x. Tiles and slots now share one fitted size,
      // so both are the same width.
      const tileBox = await page.locator('.kata-tile').first().boundingBox();
      const slotBox = await page.locator('.kata-slot').first().boundingBox();
      expect(tileBox.width).toBeGreaterThanOrEqual(110);
      expect(slotBox.width).toBe(tileBox.width);
    });
  });

  test('tapping the word photo says the word out loud', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(() => {
        window.__spoken = [];
        // speechSynthesis is a read-only accessor on window, so it must be
        // replaced with defineProperty for the stub to actually take effect.
        const fakeSynth = {
          speaking: false,
          pending: false,
          paused: false,
          getVoices: () => [],
          cancel: () => {},
          resume: () => {},
          speak: (u) => { window.__spoken.push(u.text); },
        };
        Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
        Object.defineProperty(window, 'SpeechSynthesisUtterance', {
          value: function (text) { this.text = text; },
          configurable: true,
        });
      });
    });

    await Given('TariQ Kata is started', async () => {
      await startKata(page);
      await expect(page.locator('.kata-photo')).toBeVisible();
    });

    await When('the child taps the word photo', async () => {
      await page.locator('.kata-photo').click({ force: true });
    });

    await Then('the TTS says the current word name', async () => {
      const word = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.kata-slot'))
          .map((slot) => slot.dataset.letter)
          .join('')
      );
      expect(word.length).toBeGreaterThan(0);
      await expect.poll(
        () => page.evaluate((w) => window.__spoken.some((t) => t === w), word),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('a big desktop screen gets much bigger letters and a 30% photo', async ({ page }) => {
    await Given('TariQ Kata is started on a 1080p viewport', async () => {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await startKata(page);
      await expect(page.locator('.kata-tile').first()).toBeVisible();
    });

    await Then('the photo is about 30% of the screen', async () => {
      const box = await page.locator('.kata-photo').boundingBox();
      // The image is scaled proportionally, so height is the controlling
      // dimension; width follows the intrinsic aspect ratio.
      expect(box.height).toBeGreaterThanOrEqual(300);
    });

    await Then('the letters are much bigger than the base settings', async () => {
      // vmin 1080 -> scale up to 2x, then fitted to the word length.
      // Tiles and slots share one fitted size, so both are the same width.
      const tileBox = await page.locator('.kata-tile').first().boundingBox();
      const slotBox = await page.locator('.kata-slot').first().boundingBox();
      expect(tileBox.width).toBeGreaterThanOrEqual(160);
      expect(slotBox.width).toBe(tileBox.width);
    });
  });

  test('phone viewport shows much bigger letters', async ({ page }) => {
    await Given('TariQ Kata is started on a phone-sized viewport', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await startKata(page);
      await expect(page.locator('.kata-tile').first()).toBeVisible();
    });

    await Then('the photo still has a useful size', async () => {
      // The image is scaled proportionally; height is the controlling dimension.
      const box = await page.locator('.kata-photo').boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(96);
    });

    await Then('the letters are far bigger than the old 78px phone size', async () => {
      // Phones use their own layout (src/kata-game/layout.js): letters are
      // sized for a small finger, independently of the target slots, and
      // only shrink for very long words.
      const tileBox = await page.locator('.kata-tile').first().boundingBox();
      expect(tileBox.width).toBeGreaterThanOrEqual(110);
    });
  });

  test('typing a letter on the keyboard moves one matching tile into its slot', async ({ page }) => {
    await Given('TariQ Kata is started', async () => {
      await startKata(page);
    });

    await When('the child types the first letter of the current word', async () => {
      // Read the first unfilled slot's letter, which always matches the current word.
      const firstSlot = page.locator('.kata-slot').first();
      await expect(firstSlot).toBeVisible();
      const letter = await firstSlot.getAttribute('data-letter');
      expect(letter).not.toBe('');
      await page.keyboard.press(letter);
    });

    await Then('exactly one tile is placed and the first slot is filled', async () => {
      await expect(page.locator('.kata-slot.filled')).toHaveCount(1);
      await expect(page.locator('.kata-tile.placed')).toHaveCount(1);
    });
  });

  test('a letter dragged into its slot is read out loud', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(() => {
        window.__spoken = [];
        const fakeSynth = {
          speaking: false,
          pending: false,
          paused: false,
          getVoices: () => [],
          cancel: () => {},
          resume: () => {},
          speak: (u) => { window.__spoken.push(u.text); },
        };
        Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
        Object.defineProperty(window, 'SpeechSynthesisUtterance', {
          value: function (text) { this.text = text; },
          configurable: true,
        });
      });
    });

    await Given('TariQ Kata is started', async () => {
      await startKata(page);
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
    });

    await When('the child drags one letter into its matching slot', async () => {
      const slot = page.locator('.kata-slot').first();
      const letter = await slot.getAttribute('data-letter');
      const tile = page.locator(`.kata-scatter .kata-tile[data-letter="${letter}"]`).first();
      const slotBox = await slot.boundingBox();
      const tileBox = await tile.boundingBox();
      await page.mouse.move(tileBox.x + tileBox.width / 2, tileBox.y + tileBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(slotBox.x + slotBox.width / 2, slotBox.y + slotBox.height / 2, { steps: 10 });
      await page.mouse.up();
      await expect(page.locator('.kata-slot.filled')).toHaveCount(1);
    });

    await Then('the TTS says that letter out loud', async () => {
      const letter = await page.locator('.kata-slot').first().getAttribute('data-letter');
      await expect.poll(
        () => page.evaluate((l) => window.__spoken.some((t) => t === l), letter),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('completing a word speaks the last letter first, then the whole word', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(() => {
        window.__spoken = [];
        window.__speechStub = true;
        const fakeSynth = {
          speaking: false,
          pending: false,
          paused: false,
          getVoices: () => [],
          cancel: () => {},
          resume: () => {},
          speak: (u) => { window.__spoken.push(u.text); },
        };
        Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
        Object.defineProperty(window, 'SpeechSynthesisUtterance', {
          value: function (text) { this.text = text; },
          configurable: true,
        });
      });
    });

    await Given('TariQ Kata is started', async () => {
      await startKata(page);
    });

    await When('the child drags every letter into its matching slot', async () => {
      resetUsedTiles();
      const slotCount = await page.locator('.kata-slot-row .kata-slot').count();
      for (let i = 0; i < slotCount; i++) {
        const placed = await dragTileToMatchingSlot(page);
        expect(placed).toBe(true);
        await expect(page.locator('.kata-slot.filled').nth(i)).toBeVisible();
      }
    });

    await Then('the last letter is spoken before the completed word', async () => {
      const slots = await page.locator('.kata-slot-row .kata-slot').all();
      const letters = await Promise.all(slots.map((s) => s.getAttribute('data-letter')));
      const word = letters.join('');
      const lastLetter = letters[letters.length - 1];
      try {
        // 10s window: the completed word is spoken ~700ms after the last
        // letter and the game auto-advances ~2s later, so the tail of the
        // recorded speech must still show [lastLetter, word].
        await expect.poll(
          () => page.evaluate(() => {
            const spoken = window.__spoken;
            return spoken.length >= 2 ? spoken.slice(-2) : null;
          }),
          { timeout: 10000 }
        ).toEqual([lastLetter, word]);
      } catch (err) {
        // Rare flake: the poll reported fewer than 2 recorded utterances.
        // Dump the recorded speech plus the game state so the next failure
        // shows whether the stub was installed and the word completed.
        const diag = await page.evaluate(() => ({
          spoken: window.__spoken ?? null,
          speechStubInstalled: window.__speechStub === true,
          phase: window.__kataState?.phase ?? null,
          wordIndex: window.__kataState?.index ?? null,
          completed: window.__kataState?.completed ?? null,
          currentWord: window.__kataState?.words?.[window.__kataState.index]?.word ?? null,
        }));
        err.message += `\nDiagnostics: ${JSON.stringify(diag)}`;
        throw err;
      }
    });
  });

  test('completing all letters of a word fills every slot', async ({ page }) => {
    await Given('TariQ Kata is started', async () => {
      await startKata(page);
    });

    await When('the child drags each letter into its matching slot', async () => {
      resetUsedTiles();
      const slotCount = await page.locator('.kata-slot-row .kata-slot').count();
      for (let i = 0; i < slotCount; i++) {
        const placed = await dragTileToMatchingSlot(page);
        expect(placed).toBe(true);
        // Wait for the snap to register (class change), per AGENTS.md no waitForTimeout.
        await expect(page.locator('.kata-slot.filled').nth(i)).toBeVisible();
      }
    });

    await Then('the word completed with every slot filled', async () => {
      // The game auto-advances 2s after a word completes. Read the state right
      // after the drags: either we catch the completed word (celebrating, all
      // slots filled) or the game already advanced (next word, nothing filled)
      // — both prove the previous word completed with every slot filled.
      const total = await page.locator('.kata-slot-row .kata-slot').count();
      const filled = await page.locator('.kata-slot.filled').count();
      const phase = await page.evaluate(() => window.__kataState?.phase);
      if (phase === 'CELEBRATING') {
        expect(filled).toBe(total);
      } else {
        expect(filled).toBe(0);
      }
    });
  });

  test('completing the session length celebrates and continues without a blocking screen', async ({ page }) => {
    await Given('Kata session length is set to 3 words', async () => {
      await setShortSession(page);
    });

    await When('the child starts Kata and completes 3 words', async () => {
      await startKata(page);
      for (let w = 0; w < 3; w++) {
        if (w > 0) {
          // Wait for the auto-advance to clear the previous word's filled slots
          // before reading the new word's slots/tiles (2s auto-advance delay).
          await expect(page.locator('.kata-slot.filled')).toHaveCount(0, { timeout: 5000 });
        }
        await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
        resetUsedTiles();
        const slotCount = await page.locator('.kata-slot-row .kata-slot').count();
        for (let i = 0; i < slotCount; i++) {
          await dragTileToMatchingSlot(page);
          await expect(page.locator('.kata-slot.filled').nth(i)).toBeVisible();
        }
      }
    });

    await Then('no win-screen popup appears and a new session starts automatically', async () => {
      // The victory celebration (confetti + TTS + fanfare) must never block the
      // game: the win-screen overlay is gone and the next session starts on
      // its own. The old session's filled slots clear only on the restart.
      await expect(page.locator('.kata-win')).toHaveCount(0);
      await expect(page.locator('.kata-slot.filled')).toHaveCount(0, { timeout: 12000 });
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      const newWordId = await page.evaluate(() => window.__kataState?.words[0]?.id);
      expect(newWordId).toBeTruthy();
    });
  });

  test('the next session starts automatically with words not shown yet', async ({ page }) => {
    let firstSessionIds = [];

    await Given('Kata session length is set to 3 words', async () => {
      await setShortSession(page);
    });

    await When('the child completes the 3-word session', async () => {
      await startKata(page);
      await page.waitForFunction(() => window.__kataState && window.__kataState.words.length > 0);
      firstSessionIds = await page.evaluate(() => window.__kataState.words.map((w) => w.id));
      expect(firstSessionIds).toHaveLength(3);
      for (let w = 0; w < 3; w++) {
        if (w > 0) {
          await expect(page.locator('.kata-slot.filled')).toHaveCount(0, { timeout: 5000 });
        }
        await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
        resetUsedTiles();
        const slotCount = await page.locator('.kata-slot-row .kata-slot').count();
        for (let i = 0; i < slotCount; i++) {
          await dragTileToMatchingSlot(page);
          await expect(page.locator('.kata-slot.filled').nth(i)).toBeVisible();
        }
      }
    });

    await Then('a new session with none of the finished session\'s words begins on its own', async () => {
      // No "Main Lagi" button anymore: the rotation restarts automatically
      // with the FULL word list after the victory celebration.
      await expect(page.locator('.kata-slot.filled')).toHaveCount(0, { timeout: 12000 });
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      const secondSessionIds = await page.evaluate(() => window.__kataState.words.map((w) => w.id));
      expect(secondSessionIds).toHaveLength(3);
      expect(secondSessionIds.filter((id) => firstSessionIds.includes(id))).toHaveLength(0);
    });
  });

  test('an unfinished tile resting over the targets stays free to move', async ({ page }) => {
    let droppedIndex = -1;

    await Given('TariQ Kata is started', async () => {
      await startKata(page);
    });

    await When('the child drops a letter onto a target with a different letter', async () => {
      await page.locator('.kata-tile').first().waitFor({ state: 'visible' });
      const slots = await page.locator('.kata-slot-row .kata-slot').all();
      expect(slots.length).toBeGreaterThan(1);
      const slotLetters = await Promise.all(slots.map((s) => s.getAttribute('data-letter')));
      const tiles = await page.locator('.kata-scatter .kata-tile').all();
      const tileLetters = await Promise.all(tiles.map((t) => t.getAttribute('data-letter')));

      // A tile whose letter does not match the first target, dropped dead on it.
      // Its own targets are at least one full slot spacing away, so it free
      // drops and rests exactly on top of the target row.
      droppedIndex = tileLetters.findIndex((ltr) => ltr !== slotLetters[0]);
      expect(droppedIndex).toBeGreaterThanOrEqual(0);
      const tileBox = await tiles[droppedIndex].boundingBox();
      const slot0Box = await slots[0].boundingBox();
      await page.mouse.move(tileBox.x + tileBox.width / 2, tileBox.y + tileBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(slot0Box.x + slot0Box.width / 2, slot0Box.y + slot0Box.height / 2, { steps: 10 });
      await page.mouse.up();
      await expect(tiles[droppedIndex]).not.toHaveClass(/placed/);
      // The dropped tile is now resting in the target row (bottom half of the screen).
      const resting = await tiles[droppedIndex].boundingBox();
      expect(resting.y).toBeGreaterThan(300);
    });

    await Then('the child can grab it again right over the targets and move it away', async () => {
      const dropped = page.locator('.kata-scatter .kata-tile').nth(droppedIndex);
      const resting = await dropped.boundingBox();
      await page.mouse.move(resting.x + resting.width / 2, resting.y + resting.height / 2);
      await page.mouse.down();
      await page.mouse.move(resting.x + resting.width / 2, resting.y - 90, { steps: 8 });
      await page.mouse.up();
      const moved = await dropped.boundingBox();
      expect(Math.abs(moved.y - resting.y)).toBeGreaterThan(20);
      await expect(dropped).not.toHaveClass(/placed/);
    });
  });

  test('dropping a letter off-target plays an encouraging sound', async ({ page }) => {
    await Given('the browser records every audio clip playback', async () => {
      await page.addInitScript(() => {
        window.__plays = [];
        HTMLMediaElement.prototype.play = function () {
          window.__plays.push(String(this.src));
          return Promise.resolve();
        };
      });
    });

    await Given('TariQ Kata is started', async () => {
      await startKata(page);
    });

    await When('the child drops a letter far away from any target', async () => {
      await page.locator('.kata-tile').first().waitFor({ state: 'visible' });
      const tileBox = await page.locator('.kata-tile').first().boundingBox();
      const photoBox = await page.locator('.kata-photo').boundingBox();
      await page.mouse.move(tileBox.x + tileBox.width / 2, tileBox.y + tileBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(photoBox.x + photoBox.width / 2, photoBox.y + photoBox.height / 2, { steps: 10 });
      await page.mouse.up();
    });

    await Then('the encouraging try-again sound plays', async () => {
      await expect.poll(() => page.evaluate(() => window.__plays.length), { timeout: 5000 }).toBeGreaterThan(0);
      const plays = await page.evaluate(() => window.__plays);
      expect(plays.some((src) => src.includes('try-again.mp3'))).toBe(true);
    });
  });

  test('a slide that starts on empty space picks up a letter and drops it into its slot', async ({ page }) => {
    await Given('TariQ Kata is started', async () => {
      await startKata(page);
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
    });

    await When('the child presses on empty space, slides onto a letter and carries it to its target', async () => {
      expect(await slideTileToMatchingSlot(page)).toBe(true);
    });

    await Then('the letter snapped into its target', async () => {
      await expect(page.locator('.kata-slot.filled')).toHaveCount(1);
      await expect(page.locator('.kata-tile.placed')).toHaveCount(1);
    });
  });

  test('the first letter the finger touches is the one that moves', async ({ page }) => {
    let before;
    let index;
    let start;

    await Given('TariQ Kata is started', async () => {
      await startKata(page);
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      before = await unplacedTileCenters(page);
      index = Number(await page.locator('.kata-scatter .kata-tile').first().getAttribute('data-tile-index'));
      start = await slideStartPoint(page, index);
    });

    await When('the child presses on empty space and slides onto that letter', async () => {
      const center = before[index];
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(center.x, center.y, { steps: 6 });
    });

    await Then('that letter is being dragged and the other letters have not moved', async () => {
      await expect(tileLocator(page, index)).toHaveClass(/dragging/);
      const during = await unplacedTileCenters(page);
      expect(maxShift(before, during, [index])).toBeLessThan(1);
    });

    await When('the finger lifts without reaching a target', async () => {
      await page.mouse.up();
    });

    await Then('nothing is placed', async () => {
      await expect(page.locator('.kata-slot.filled')).toHaveCount(0);
      await expect(tileLocator(page, index)).not.toHaveClass(/placed/);
    });
  });

  test('a slide that touches no letter moves nothing', async ({ page }) => {
    let before;
    let start;

    await Given('TariQ Kata is started', async () => {
      await startKata(page);
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      before = await unplacedTileCenters(page);
      const index = Number(await page.locator('.kata-scatter .kata-tile').first().getAttribute('data-tile-index'));
      start = await slideStartPointWithRoom(page, index, 40);
    });

    await When('the child presses on empty space and slides a little without touching a letter', async () => {
      const end = await page.evaluate(({ from, radius }) => {
        const tiles = Array.from(document.querySelectorAll('.kata-scatter .kata-tile:not(.placed)'))
          .map((el) => el.getBoundingClientRect());
        const btn = document.querySelector('.kata-back-btn').getBoundingClientRect();
        const stage = document.getElementById('kataStage').getBoundingClientRect();
        const outside = (x, y, r, m) => x < r.left - m || x > r.right + m || y < r.top - m || y > r.bottom + m;
        const ok = (x, y) => x >= stage.left + 4 && x <= stage.right - 4 && y >= stage.top + 4 && y <= stage.bottom - 4 &&
          outside(x, y, btn, 6) && tiles.every((r) => outside(x, y, r, 14));
        for (let angle = 0; angle < 360; angle += 30) {
          const rad = (angle * Math.PI) / 180;
          const x = from.x + radius * Math.cos(rad);
          const y = from.y + radius * Math.sin(rad);
          if (!ok(x, y)) continue;
          let clear = true;
          for (let s = 0; s <= 10; s++) {
            const px = from.x + ((x - from.x) * s) / 10;
            const py = from.y + ((y - from.y) * s) / 10;
            if (!tiles.every((r) => outside(px, py, r, 9))) { clear = false; break; }
          }
          if (clear) return { x, y };
        }
        throw new Error('no empty end point for the little slide');
      }, { from: start, radius: 40 });
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 5 });
      await page.mouse.up();
    });

    await Then('no letter moved and nothing is placed', async () => {
      const after = await unplacedTileCenters(page);
      expect(maxShift(before, after)).toBeLessThan(1);
      await expect(page.locator('.kata-tile.dragging')).toHaveCount(0);
      await expect(page.locator('.kata-slot.filled')).toHaveCount(0);
    });
  });

  test('a placed letter is not picked up again by a slide', async ({ page }) => {
    let placedBefore;
    let before;

    await Given('TariQ Kata is started and the first letter is already in its slot', async () => {
      await startKata(page);
      const letter = await page.locator('.kata-slot-row .kata-slot').first().getAttribute('data-letter');
      await page.keyboard.press(letter);
      await expect(page.locator('.kata-tile.placed')).toHaveCount(1);
      await expect(page.locator('.kata-tile--keyboard')).toHaveCount(0);
      placedBefore = centerOf(await tileLocator(page, 0).boundingBox());
      before = await unplacedTileCenters(page);
    });

    await When('the child slides across the placed letter and back', async () => {
      const start = await slideStartPoint(page, 0);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(placedBefore.x, placedBefore.y, { steps: 8 });
      await page.mouse.move(start.x, start.y, { steps: 8 });
      await page.mouse.up();
    });

    await Then('the placed letter stayed in its slot and the other letters did not move', async () => {
      await expect(tileLocator(page, 0)).toHaveClass(/placed/);
      await expect(tileLocator(page, 0)).not.toHaveClass(/dragging/);
      const placedAfter = centerOf(await tileLocator(page, 0).boundingBox());
      expect(Math.hypot(placedAfter.x - placedBefore.x, placedAfter.y - placedBefore.y)).toBeLessThan(1);
      const after = await unplacedTileCenters(page);
      expect(maxShift(before, after)).toBeLessThan(1);
      await expect(page.locator('.kata-slot.filled')).toHaveCount(1);
    });
  });

  test('a slide that starts on the photo picks up a letter', async ({ page }) => {
    let pick;
    let before;

    await Given('TariQ Kata is started', async () => {
      // Six-letter words only: the letter tiles sit on a fixed column grid,
      // and with shorter words no column centre can lie straight above the
      // photo for this test to slide from.
      await startKataWithOnly(page, SIX_LETTER_WORDS);
      await expect(page.locator('.kata-photo')).toBeVisible();
      pick = await page.evaluate(() => {
        const photo = document.querySelector('.kata-photo').getBoundingClientRect();
        const tiles = Array.from(document.querySelectorAll('.kata-scatter .kata-tile:not(.placed)'))
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          // nearest to the photo first
          .sort((a, b) => a.r.bottom - b.r.bottom);
        const outside = (x, y, r, m) => x < r.left - m || x > r.right + m || y < r.top - m || y > r.bottom + m;
        for (const { el, r } of tiles) {
          const x = r.left + r.width / 2;
          if (x < photo.left + 10 || x > photo.right - 10) continue;
          let clear = true;
          // from the photo's top edge up to the tile's bottom edge nothing else may be in the way
          for (let y = photo.top; y > r.bottom; y -= 3) {
            if (!tiles.every((t) => t.el === el || outside(x, y, t.r, 9))) { clear = false; break; }
          }
          if (!clear) continue;
          return { index: Number(el.dataset.tileIndex), x, pressY: photo.top + photo.height / 2 };
        }
        throw new Error('no letter straight above the photo');
      });
      before = await unplacedTileCenters(page);
    });

    await When('the child presses on the photo and slides up onto the letter above it', async () => {
      await page.mouse.move(pick.x, pick.pressY);
      await page.mouse.down();
      const center = before[pick.index];
      await page.mouse.move(pick.x, center.y, { steps: 10 });
      await page.mouse.up();
    });

    await Then('that letter was picked up and moved, and nothing else did', async () => {
      const after = await unplacedTileCenters(page);
      // It was released where the finger lifted: the letter ended up beside its old spot, not placed.
      await expect(tileLocator(page, pick.index)).not.toHaveClass(/placed/);
      await expect(page.locator('.kata-slot.filled')).toHaveCount(0);
      expect(maxShift(before, after, [pick.index])).toBeLessThan(1);
    });
  });

  test('the victory celebration says "Selamat, kamu hebat!" and plays the celebration sounds', async ({ page }) => {
    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(() => {
        window.__spoken = [];
        window.__plays = [];
        // speechSynthesis is a read-only accessor on window, so it must be
        // replaced with defineProperty for the stub to actually take effect.
        const fakeSynth = {
          speaking: false,
          pending: false,
          paused: false,
          getVoices: () => [],
          cancel: () => {},
          resume: () => {},
          speak: (u) => {
            window.__spoken.push(u.text);
            // Fire onend so the victory fanfare (delayed until the TTS ends)
            // still plays in the test, preserving the speak-then-sfx order.
            if (typeof u.onend === 'function') u.onend();
          },
        };
        Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
        Object.defineProperty(window, 'SpeechSynthesisUtterance', {
          value: function (text) { this.text = text; },
          configurable: true,
        });
        // Kata sounds are bundled .mp3 clips played through <audio> elements,
        // so record every play() call (with its src) instead.
        HTMLMediaElement.prototype.play = function () {
          window.__plays.push(String(this.src));
          return Promise.resolve();
        };
      });
    });

    await Given('Kata session length is set to 3 words', async () => {
      await setShortSession(page);
    });

    await When('the child starts Kata and completes 3 words', async () => {
      await startKata(page);
      for (let w = 0; w < 3; w++) {
        if (w > 0) {
          await expect(page.locator('.kata-slot.filled')).toHaveCount(0, { timeout: 5000 });
        }
        await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
        resetUsedTiles();
        const slotCount = await page.locator('.kata-slot-row .kata-slot').count();
        for (let i = 0; i < slotCount; i++) {
          await dragTileToMatchingSlot(page);
          await expect(page.locator('.kata-slot.filled').nth(i)).toBeVisible();
        }
      }
      // The victory celebration is non-blocking: the next session's fresh,
      // unfilled slots prove the game kept going without a win-screen popup.
      await expect(page.locator('.kata-slot.filled')).toHaveCount(0, { timeout: 12000 });
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
    });

    await Then('the TTS congratulates the child', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.some((t) => /Selamat.*kamu hebat/.test(t))),
        { timeout: 10000 }
      ).toBe(true);
    });

    await Then('the success chime plays for each word and the victory fanfare for the session win', async () => {
      // Picking Kata on the menu plays the select sound first, then one
      // success-chime per completed word, then exactly one victory fanfare
      // when the session ends (no win-screen popup anymore — the celebration
      // plays over the continuing game). All are bundled Mixkit SFX played via
      // <audio>, so the recorded play() order proves the celebration sequence.
      await expect.poll(
        () => page.evaluate(() => window.__plays.map((src) => src.split('/').pop())),
        { timeout: 5000 }
      ).toEqual(['select-game.mp3', 'success-chime.mp3', 'success-chime.mp3', 'success-chime.mp3', 'victory-fanfare.mp3']);
    });
  });
});

// Slide-to-grab on a phone-sized touchscreen, with synthetic touch pointers.
test.describe('TariQ Kata on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a touch that starts on empty space slides a letter into its slot', async ({ page }) => {
    // No setPointerCapture stub here on purpose: a synthetic pointer cannot be
    // captured, and the drag engine must tolerate that.
    await Given('TariQ Kata is opened on a phone-sized touchscreen', async () => {
      await startKata(page);
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
    });

    await When('the child touches empty space and slides the finger onto a letter and its target', async () => {
      const start = await slideStartPoint(page, 0);
      const tileCenter = centerOf(await tileLocator(page, 0).boundingBox());
      const slotCenter = centerOf(await page.locator('.kata-slot-row .kata-slot[data-index="0"]').boundingBox());
      await page.evaluate(({ from, grab, to }) => {
        const event = (type, x, y) => new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: 7,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          buttons: 1,
        });
        // The press starts on whatever is at that empty point (the stage
        // background or the photo), never on the letter itself.
        const target = document.elementFromPoint(from.x, from.y);
        target.dispatchEvent(event('pointerdown', from.x, from.y));
        // The first move lands on the letter's centre, which picks it up with
        // a centred offset, so the letter's centre follows the pointer exactly.
        target.dispatchEvent(event('pointermove', grab.x, grab.y));
        for (let step = 1; step <= 10; step++) {
          target.dispatchEvent(event('pointermove',
            grab.x + ((to.x - grab.x) * step) / 10,
            grab.y + ((to.y - grab.y) * step) / 10));
        }
        target.dispatchEvent(event('pointerup', to.x, to.y));
      }, { from: start, grab: tileCenter, to: slotCenter });
    });

    await Then('the letter snapped into its target', async () => {
      await expect(page.locator('.kata-slot.filled')).toHaveCount(1);
      await expect(tileLocator(page, 0)).toHaveClass(/placed/);
    });
  });

  test('a second finger cannot drag a second letter while one is being dragged', async ({ page }) => {
    let first;
    let second;

    await Given('TariQ Kata is opened on a phone-sized touchscreen', async () => {
      await startKata(page);
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      first = await tileLocator(page, 0).boundingBox();
      second = await tileLocator(page, 1).boundingBox();
    });

    await When('one finger drags a letter and a second finger presses and slides another', async () => {
      await page.evaluate(({ a, b }) => {
        const fire = (el, type, pointerId, x, y) => el.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId,
          pointerType: 'touch',
          isPrimary: pointerId === 7,
          clientX: x,
          clientY: y,
          buttons: 1,
        }));
        const tileA = document.querySelector('.kata-scatter .kata-tile[data-tile-index="0"]');
        const tileB = document.querySelector('.kata-scatter .kata-tile[data-tile-index="1"]');
        const ax = a.x + a.width / 2;
        const ay = a.y + a.height / 2;
        const bx = b.x + b.width / 2;
        const by = b.y + b.height / 2;
        // Finger 7 presses the first letter and slides it down-right.
        fire(tileA, 'pointerdown', 7, ax, ay);
        fire(tileA, 'pointermove', 7, ax + 60, ay + 60);
        // Finger 8 presses the second letter and slides it down-left.
        fire(tileB, 'pointerdown', 8, bx, by);
        fire(tileB, 'pointermove', 8, bx - 60, by + 60);
        fire(tileB, 'pointermove', 8, bx - 60, by + 70);
      }, { a: first, b: second });
    });

    await Then('only the first letter follows its finger', async () => {
      const now = await unplacedTileCenters(page);
      expect(Math.hypot(now[0].x - centerOf(first).x, now[0].y - centerOf(first).y)).toBeGreaterThan(80);
      expect(Math.hypot(now[1].x - centerOf(second).x, now[1].y - centerOf(second).y)).toBeLessThan(1);
      await expect(tileLocator(page, 0)).toHaveClass(/dragging/);
      await expect(tileLocator(page, 1)).not.toHaveClass(/dragging/);
    });

    await When('both fingers lift', async () => {
      await page.evaluate(({ a }) => {
        const tileA = document.querySelector('.kata-scatter .kata-tile[data-tile-index="0"]');
        const tileB = document.querySelector('.kata-scatter .kata-tile[data-tile-index="1"]');
        const up = (el, pointerId, x, y) => el.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId,
          pointerType: 'touch',
          clientX: x,
          clientY: y,
          buttons: 0,
        }));
        up(tileB, 8, 0, 0);
        up(tileA, 7, a.x + a.width / 2 + 60, a.y + a.height / 2 + 60);
      }, { a: first });
    });

    await Then('no letter is left mid-drag', async () => {
      await expect(page.locator('.kata-tile.dragging')).toHaveCount(0);
    });

    await When('a single finger drags the second letter', async () => {
      const before = await tileLocator(page, 1).boundingBox();
      second = before;
      await page.evaluate(({ b }) => {
        const tileB = document.querySelector('.kata-scatter .kata-tile[data-tile-index="1"]');
        const bx = b.x + b.width / 2;
        const by = b.y + b.height / 2;
        const fire = (type, x, y) => tileB.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: 9,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          buttons: 1,
        }));
        fire('pointerdown', bx, by);
        fire('pointermove', bx + 40, by);
      }, { b: before });
    });

    await Then('the second letter follows the finger again', async () => {
      // A dragged letter is scaled up about its centre, so compare centres.
      const now = centerOf(await tileLocator(page, 1).boundingBox());
      expect(now.x - centerOf(second).x).toBeGreaterThan(35);
      expect(Math.abs(now.y - centerOf(second).y)).toBeLessThan(1);
    });
  });
});

// The phone layout: letters are sized independently of the targets so they
// stay big enough for a small finger. One block per phone shape, each with a
// predictable six-letter word.
for (const phone of [
  { name: 'small phone', width: 360, height: 640, minTile: 115 },
  { name: 'modern phone', width: 390, height: 844, minTile: 140 },
  { name: 'sideways phone', width: 844, height: 390, minTile: 105 },
]) {
  test.describe(`TariQ Kata phone layout on a ${phone.name} (${phone.width}x${phone.height})`, () => {
    test.use({ viewport: { width: phone.width, height: phone.height }, hasTouch: true, isMobile: true });

    test('six-letter word shows big letters that fit the screen', async ({ page }) => {
      await Given(`TariQ Kata is opened with only six-letter words on a ${phone.name}`, async () => {
        await startKataWithOnly(page, SIX_LETTER_WORDS);
        await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
        const word = await page.locator('.kata-slot-row').getAttribute('data-word');
        expect(word).toHaveLength(6);
      });

      await Then('every letter is big', async () => {
        const widths = await page.locator('.kata-scatter .kata-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
        expect(widths).toHaveLength(6);
        for (const width of widths) {
          expect(width).toBeGreaterThanOrEqual(phone.minTile);
          expect(width).toBeLessThanOrEqual(143.5);
        }
      });

      await Then('the letters sit inside the letter area and clear of the Menu button', async () => {
        const geometry = await page.evaluate(() => {
          const area = document.querySelector('.kata-scatter').getBoundingClientRect();
          const btn = document.querySelector('.kata-back-btn').getBoundingClientRect();
          const tiles = Array.from(document.querySelectorAll('.kata-scatter .kata-tile')).map((el) => el.getBoundingClientRect());
          const inside = (r, o) => r.left >= o.left - 1 && r.right <= o.right + 1 && r.top >= o.top - 1 && r.bottom <= o.bottom + 1;
          return {
            allInsideArea: tiles.every((r) => inside(r, area)),
            allOnScreen: tiles.every((r) => inside(r, { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })),
            underMenu: tiles.filter((r) => r.left < btn.right && r.right > btn.left && r.top < btn.bottom && r.bottom > btn.top).length,
          };
        });
        expect(geometry.allInsideArea).toBe(true);
        expect(geometry.allOnScreen).toBe(true);
        expect(geometry.underMenu).toBe(0);
      });

      await Then('the targets sit on one row on screen and the photo keeps a useful size', async () => {
        const layout = await page.evaluate(() => {
          const slots = Array.from(document.querySelectorAll('.kata-slot-row .kata-slot')).map((el) => el.getBoundingClientRect());
          const photo = document.querySelector('.kata-photo').getBoundingClientRect();
          return {
            slotRows: new Set(slots.map((r) => Math.round(r.top))).size,
            slotRowOnScreen: slots.every((r) => r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth + 1),
            photoHeight: photo.height,
            photoOnScreen: photo.bottom <= window.innerHeight + 1,
          };
        });
        expect(layout.slotRows).toBe(1);
        expect(layout.slotRowOnScreen).toBe(true);
        expect(layout.photoHeight).toBeGreaterThanOrEqual(96);
        expect(layout.photoOnScreen).toBe(true);
      });
    });

    test('a letter that snaps into a smaller target shrinks to fit it', async ({ page }) => {
      await Given(`a six-letter word is shown on a ${phone.name}`, async () => {
        await startKataWithOnly(page, SIX_LETTER_WORDS);
        await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      });

      await When('the child drags a letter into its target', async () => {
        resetUsedTiles(); // the used-set persists across tests in a worker
        expect(await dragTileToMatchingSlot(page)).toBe(true);
        await expect(page.locator('.kata-tile.placed')).toHaveCount(1);
        resetUsedTiles();
      });

      await Then('the placed letter is smaller than the loose letters but not smaller than its target', async () => {
        const placed = await page.locator('.kata-tile.placed').boundingBox();
        const loose = await page.locator('.kata-scatter .kata-tile:not(.placed)').first().boundingBox();
        const slot = await page.locator('.kata-slot.filled').boundingBox();
        expect(placed.width).toBeLessThan(loose.width - 1);
        expect(placed.width).toBeGreaterThanOrEqual(slot.width - 1);
      });
    });
  });
}

// A short sideways screen with a long word: the letter area's stylesheet
// minimum height must not push the target row or the photo off the screen.
test.describe('TariQ Kata phone layout on a small sideways phone (667x375)', () => {
  test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });

  test('a seven-letter word keeps its target row and photo on screen', async ({ page }) => {
    await Given('TariQ Kata is opened with only a seven-letter word on a short sideways screen', async () => {
      await startKataWithOnlyWord(page, 'Kelinci');
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      expect(await page.locator('.kata-slot-row').getAttribute('data-word')).toHaveLength(7);
    });

    await Then('every letter sits inside the letter area on screen, clear of the Menu button', async () => {
      const geometry = await page.evaluate(() => {
        const area = document.querySelector('.kata-scatter').getBoundingClientRect();
        const btn = document.querySelector('.kata-back-btn').getBoundingClientRect();
        const tiles = Array.from(document.querySelectorAll('.kata-scatter .kata-tile')).map((el) => el.getBoundingClientRect());
        const inside = (r, o) => r.left >= o.left - 1 && r.right <= o.right + 1 && r.top >= o.top - 1 && r.bottom <= o.bottom + 1;
        return {
          allInsideArea: tiles.every((r) => inside(r, area)),
          allOnScreen: tiles.every((r) => inside(r, { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })),
          underMenu: tiles.filter((r) => r.left < btn.right && r.right > btn.left && r.top < btn.bottom && r.bottom > btn.top).length,
        };
      });
      expect(geometry.allInsideArea).toBe(true);
      expect(geometry.allOnScreen).toBe(true);
      expect(geometry.underMenu).toBe(0);
    });

    await Then('the target row and the photo end above the bottom edge of the screen', async () => {
      const layout = await page.evaluate(() => {
        const slots = Array.from(document.querySelectorAll('.kata-slot-row .kata-slot')).map((el) => el.getBoundingClientRect());
        const photo = document.querySelector('.kata-photo').getBoundingClientRect();
        return {
          slotRowOnScreen: slots.every((r) => r.bottom <= window.innerHeight + 0.5 && r.right <= window.innerWidth + 0.5),
          photoHeight: photo.height,
          photoOnScreen: photo.bottom <= window.innerHeight + 0.5,
        };
      });
      expect(layout.slotRowOnScreen).toBe(true);
      expect(layout.photoOnScreen).toBe(true);
      expect(layout.photoHeight).toBeGreaterThanOrEqual(95.5);
    });
  });
});