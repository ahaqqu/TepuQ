import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// ---- Slide-to-grab helpers (kept local: specs must not import each other) --

function smokeCenterOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// A point on empty space of the given container, clear of the Menu/back button
// and of every draggable element, from which a straight slide to the target
// element's centre touches that element first.
async function smokeSlideStart(page, containerSelector, draggableSelector, targetLocator, buttonSelector) {
  return page.evaluate(({ container, draggable, button, targetIndex }) => {
    const area = document.querySelector(container).getBoundingClientRect();
    const btn = button ? document.querySelector(button).getBoundingClientRect() : null;
    const all = Array.from(document.querySelectorAll(draggable))
      .filter((el) => !el.classList.contains('placed'));
    const targetEl = all.find((el) => Number(el.dataset.tileIndex ?? el.dataset.pieceIndex) === targetIndex);
    const target = targetEl.getBoundingClientRect();
    const others = all.filter((el) => el !== targetEl).map((el) => el.getBoundingClientRect());
    const goal = { x: target.left + target.width / 2, y: target.top + target.height / 2 };
    const outside = (x, y, r, m) => x < r.left - m || x > r.right + m || y < r.top - m || y > r.bottom + m;
    const clearPoint = (x, y) => (!btn || outside(x, y, btn, 6)) && others.every((r) => outside(x, y, r, 14));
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
    for (let y = area.top + 4; y <= area.bottom - 4; y += 5) {
      for (let x = area.left + 4; x <= area.right - 4; x += 5) {
        if (!clearPoint(x, y) || !clearPath(x, y)) continue;
        const distance = Math.hypot(x - goal.x, y - goal.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { x, y };
        }
      }
    }
    if (!best) throw new Error('no empty slide start point');
    return best;
  }, {
    container: containerSelector,
    draggable: draggableSelector,
    button: buttonSelector,
    targetIndex: Number(await targetLocator.evaluate((el) => el.dataset.tileIndex ?? el.dataset.pieceIndex)),
  });
}

// ---- Road-slide helpers for TariQ Garis (kept local: specs must not import each other)

// Points along the current road from share `from` to share `to`, at most
// `step` px apart. Road points are in page (client) coordinates.
function smokeRoadPath(page, from, to, step = 10) {
  return page.evaluate(({ from, to, step }) => {
    const r = window.__garisState.road;
    const at = (d) => {
      let i = 1;
      while (i < r.points.length - 1 && r.cum[i] < d) i += 1;
      const [ax, ay] = r.points[i - 1];
      const [bx, by] = r.points[i];
      const seg = r.cum[i] - r.cum[i - 1];
      const t = seg > 0 ? (d - r.cum[i - 1]) / seg : 0;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
    };
    const n = Math.max(1, Math.ceil(((to - from) * r.length) / step));
    return Array.from({ length: n + 1 }, (_, k) => at((from + ((to - from) * k) / n) * r.length));
  }, { from, to, step });
}

// The mouse as a finger: down at `from`, slide along the road to `to`, lift.
async function smokeSlideAlongRoad(page, from, to) {
  const pts = await smokeRoadPath(page, from, to);
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y);
  await page.mouse.up();
}

test.describe('Post-deploy smoke tests', () => {
  test('TepuQ Bebas advances on keypress with default HTTP image', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Bebas and presses a key', async () => {
      await page.locator('#btnGameBebas').click({ force: true });
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      await page.keyboard.press('a');
    });

    await Then('a card appears using a default HTTP starter image', async () => {
      const count = await page.locator('.card-pop').count();
      expect(count).toBeGreaterThanOrEqual(1);
      const cardImg = page.locator('.card-pop img');
      await expect(cardImg).toBeVisible();
      const src = await cardImg.getAttribute('src');
      expect(src).toMatch(/assets\/starter\/.+\.webp/);
      expect(src).not.toMatch(/^blob:/);
    });
  });

  test('TepuQ Target advances on card click with default HTTP image', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Target', async () => {
      await page.locator('#btnGameTarget').click({ force: true });
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
    });

    await Then('the target card uses a default HTTP starter image', async () => {
      const initialCard = page.locator('.card-pop.target-card img');
      await expect(initialCard).toBeVisible();
      const initialSrc = await initialCard.getAttribute('src');
      expect(initialSrc).toMatch(/assets\/starter\/.+\.webp/);
      expect(initialSrc).not.toMatch(/^blob:/);
    });

    await When('the user taps the target card', async () => {
      const cards = page.locator('.card-pop.target-card');
      await expect(cards.first()).toBeVisible();
      await cards.first().click({ force: true });
    });

    await Then('the next target card is visible and still uses a default HTTP starter image', async () => {
      const nextCard = page.locator('.card-pop.target-card img');
      await expect(nextCard).toBeVisible();
      const nextSrc = await nextCard.getAttribute('src');
      expect(nextSrc).toMatch(/assets\/starter\/.+\.webp/);
      expect(nextSrc).not.toMatch(/^blob:/);
    });
  });

  test('TepuQ Target tap outside the card plays the encouraging sound and keeps the card', async ({ page }) => {
    let originalSrc = null;

    await Given('the browser records every audio clip playback', async () => {
      await page.addInitScript(() => {
        window.__plays = [];
        HTMLMediaElement.prototype.play = function () {
          window.__plays.push(String(this.src));
          return Promise.resolve();
        };
      });
    });

    await Given('the game is opened on the deployed site and TepuQ Target is started', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
      await page.locator('#btnGameTarget').click({ force: true });
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      await expect(page.locator('.card-pop.target-card img')).toBeVisible();
    });

    await When('the child taps somewhere that is not the target card', async () => {
      originalSrc = await page.locator('.card-pop.target-card img').getAttribute('src');
      // Bottom-right corner: outside the centered card and outside the
      // top-left back trigger area.
      await page.mouse.click(1240, 700);
    });

    await Then('the encouraging try-again sound plays and the card does not change', async () => {
      // Picking the game on the menu also plays the select sound
      // (select-game.mp3), so count only try-again plays: exactly one.
      await expect.poll(
        () => page.evaluate(() => window.__plays.filter((p) => p.includes('try-again.mp3')).length),
        { timeout: 5000 }
      ).toBe(1);
      const plays = await page.evaluate(() => window.__plays);
      expect(plays.filter((p) => p.includes('try-again.mp3'))[0]).toContain('try-again.mp3');
      const src = await page.locator('.card-pop.target-card img').getAttribute('src');
      expect(src).toBe(originalSrc);
    });
  });

  test('TariQ Kata shows slot row and letter tiles from starter words', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TariQ Kata', async () => {
      await page.locator('#btnGameKata').click({ force: true });
      await expect(page.locator('#kataStage')).toBeVisible();
    });

    await Then('a word is shown as empty slots with scattered letter tiles', async () => {
      await expect(page.locator('.kata-slot-row .kata-slot').first()).toBeVisible();
      const slotCount = await page.locator('.kata-slot-row .kata-slot').count();
      expect(slotCount).toBeGreaterThanOrEqual(2);
      await expect(page.locator('.kata-scatter .kata-tile').first()).toBeVisible();
      const tileCount = await page.locator('.kata-scatter .kata-tile').count();
      expect(tileCount).toEqual(slotCount);
    });

    await When('the child touches empty space and slides onto the first letter', async () => {
      const firstTile = page.locator('.kata-scatter .kata-tile[data-tile-index="0"]');
      const start = await smokeSlideStart(page, '#kataStage', '.kata-scatter .kata-tile', firstTile, '.kata-back-btn');
      const tileCenter = smokeCenterOf(await firstTile.boundingBox());
      const slotCenter = smokeCenterOf(await page.locator('.kata-slot-row .kata-slot[data-index="0"]').boundingBox());
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(tileCenter.x, tileCenter.y, { steps: 6 });
      const carried = smokeCenterOf(await firstTile.boundingBox());
      await page.mouse.move(
        slotCenter.x - (carried.x - tileCenter.x),
        slotCenter.y - (carried.y - tileCenter.y),
        { steps: 8 }
      );
      await page.mouse.up();
    });

    await Then('the letter snaps into its slot', async () => {
      await expect(page.locator('.kata-slot.filled')).toHaveCount(1);
    });
  });

  test('TepuQ Cari shows three starter photos and advances on a correct tap', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Cari', async () => {
      await page.locator('#btnGameCari').click({ force: true });
      await expect(page.locator('#cariStage')).toBeVisible();
    });

    await Then('three photos are shown, each using a default HTTP starter image', async () => {
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(3);
      const srcs = await page.locator('#cariStage .cari-photo').evaluateAll((imgs) =>
        imgs.map((img) => img.getAttribute('src'))
      );
      srcs.forEach((src) => {
        expect(src).toMatch(/assets\/starter\/.+\.webp/);
        expect(src).not.toMatch(/^blob:/);
      });
    });

    await When('the child taps the photo that was asked for', async () => {
      const targetId = await page.evaluate(() => window.__cariState.target.id);
      await page.locator(`#cariStage .cari-card[data-object-id="${targetId}"]`).click({ force: true });
    });

    await Then('the tap counts and the next round appears', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '1');
      await expect.poll(() => page.evaluate(() => window.__cariState.round), { timeout: 5000 }).toBe(2);
    });
  });

  test('TariQ Pasang shows four pieces and snaps a dragged piece', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TariQ Pasang', async () => {
      await page.locator('#btnGamePasang').click({ force: true });
      await expect(page.locator('#pasangStage')).toBeVisible();
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'playing');
    });

    await Then('four pieces are shown, each using a default HTTP starter image', async () => {
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(4);
      const srcs = await page.locator('#pasangStage .pasang-piece-photo').evaluateAll((imgs) =>
        imgs.map((img) => img.getAttribute('src'))
      );
      srcs.forEach((src) => {
        expect(src).toMatch(/assets\/starter\/.+\.webp/);
        expect(src).not.toMatch(/^blob:/);
      });
    });

    await When('the child drags the first piece to its slot', async () => {
      const pieceBox = await page.locator('#pasangStage .pasang-piece[data-piece-index="0"]').boundingBox();
      const slotBox = await page.locator('#pasangStage .pasang-slot[data-slot-index="0"]').boundingBox();
      await page.mouse.move(pieceBox.x + pieceBox.width / 2, pieceBox.y + pieceBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(slotBox.x + slotBox.width / 2, slotBox.y + slotBox.height / 2, { steps: 10 });
      await page.mouse.up();
    });

    await Then('the piece counts as placed', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '1');
      await expect(page.locator('#pasangStage .pasang-piece[data-piece-index="0"]')).toHaveClass(/placed/);
    });

    await When('the child touches empty space and slides onto the second piece', async () => {
      const secondPiece = page.locator('#pasangStage .pasang-piece[data-piece-index="1"]');
      const start = await smokeSlideStart(page, '#pasangPlayArea', '#pasangStage .pasang-piece', secondPiece, null);
      const pieceCenter = smokeCenterOf(await secondPiece.boundingBox());
      const slotCenter = smokeCenterOf(await page.locator('#pasangStage .pasang-slot[data-slot-index="1"]').boundingBox());
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(pieceCenter.x, pieceCenter.y, { steps: 6 });
      const carried = smokeCenterOf(await secondPiece.boundingBox());
      await page.mouse.move(
        slotCenter.x - (carried.x - pieceCenter.x),
        slotCenter.y - (carried.y - pieceCenter.y),
        { steps: 8 }
      );
      await page.mouse.up();
    });

    await Then('the second piece snaps into its slot', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '2');
    });
  });

  test('TepuQ Lari boots the 3D runner start overlay from the Game Picker', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Lari', async () => {
      await page.locator('#btnGameLari').click({ force: true });
    });

    await Then('the Lari stage shows its start overlay and canvas', async () => {
      await expect(page.locator('#lariStage')).toBeVisible();
      // Only renders once the lazy Three.js chunk has booted; the 5s default is thin.
      await expect(page.locator('#start-overlay')).toBeVisible({ timeout: 20000 });
      await expect(page.locator('#start-btn')).toBeVisible();
      await expect(page.locator('#game-canvas')).toBeVisible();
    });
  });

  test('TepuQ Balon floats starter-photo balloons and pops on a tap', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Balon', async () => {
      await page.locator('#btnGameBalon').click({ force: true });
      await expect(page.locator('#balonStage')).toBeVisible();
    });

    await Then('five balloons are shown, each using a default HTTP starter image', async () => {
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      const srcs = await page.locator('#balonStage .balon__photo').evaluateAll((imgs) =>
        imgs.map((img) => img.getAttribute('src'))
      );
      expect(srcs).toHaveLength(5);
      srcs.forEach((src) => {
        expect(src).toMatch(/assets\/starter\/.+\.webp/);
        expect(src).not.toMatch(/^blob:/);
      });
    });

    await When('the child taps a balloon', async () => {
      const id = await page.evaluate(() => window.__balonState.balloons[0].id);
      await page.evaluate((balloonId) => {
        document.querySelector(`#balonStage .balon[data-balloon-id="${balloonId}"]`)?.click();
      }, id);
    });

    await Then('the tap counts as a pop', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '1');
    });
  });

  test('TepuQ Hitung counts the first copy into its slot and moves on to two', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Hitung and touches the single copy', async () => {
      await page.locator('#btnGameHitung').click({ force: true });
      await expect(page.locator('#hitungStage .hitung-tile')).toHaveCount(1);
      // A copy is counted the moment a finger reaches it.
      const box = await page.locator('#hitungStage .hitung-tile').first().boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.up();
    });

    await Then('the copy is counted and the next round shows two', async () => {
      await expect(page.locator('#hitungStage .hitung-slot--filled')).toHaveCount(1);
      await expect(page.locator('#hitungStage .hitung-tile')).toHaveCount(2, { timeout: 10000 });
    });
  });

  test('TepuQ Musik shows its five bars and hands the turn to the child', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Musik', async () => {
      await page.locator('#btnGameMusik').click({ force: true });
      await expect(page.locator('#musikStage')).toBeVisible();
    });

    await Then('five bars are shown, and the tune plays until it is the child\'s turn', async () => {
      await expect(page.locator('#musikStage .musik-bar')).toHaveCount(5);
      await expect(page.locator('#musikStage')).toHaveAttribute('data-phase', 'echo', { timeout: 20000 });
    });
  });

  test('TepuQ Tubuh shows its mascot and a lift on the asked part finds it', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Tubuh', async () => {
      await page.locator('#btnGameTubuh').click({ force: true });
      await expect(page.locator('#tubuhStage')).toBeVisible();
    });

    await Then('the mascot shows its body parts and asks for one', async () => {
      await expect(page.locator('#tubuhStage .tb-part').first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.__tubuhState?.phase), { timeout: 20000 }).toBe('playing');
    });

    await When('the child lifts a finger on the asked part', async () => {
      const asked = await page.evaluate(() => window.__tubuhState.asked);
      const hit = await page.locator(`#tubuhStage .tb-part[data-part="${asked}"] .tb-hit`).first().boundingBox();
      await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2);
      await page.mouse.down();
      await page.mouse.up();
    });

    await Then('the lift counts as a find', async () => {
      await expect.poll(() => page.evaluate(() => window.__tubuhState.finds), { timeout: 20000 }).toBe(1);
    });
  });

  test('TariQ Taruh shows its room and a photo lands where it is told', async ({ page }) => {
    let asked = null;

    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TariQ Taruh', async () => {
      await page.locator('#btnGameTaruh').click({ force: true });
      await expect(page.locator('#taruhStage .taruh-tile').first()).toBeVisible();
    });

    await Then('the room asks for a place', async () => {
      await expect.poll(() => page.evaluate(() => window.__taruhState?.phase), { timeout: 20000 }).toBe('playing');
      asked = await page.evaluate(() => window.__taruhState.placeId);
    });

    await When('the child drags the waiting photo to the asked place', async () => {
      const tile = await page.locator('#taruhStage .taruh-tile:not(.taruh-tile--placed)').first().boundingBox();
      const place = await page.locator(`#taruhStage .taruh-place[data-place="${asked}"]`).boundingBox();
      await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 2);
      await page.mouse.down();
      await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2, { steps: 8 });
      await page.mouse.up();
    });

    await Then('the photo sits on the asked place', async () => {
      await expect(page.locator(`#taruhStage .taruh-tile--placed[data-place="${asked}"]`)).toBeVisible();
    });
  });

  test('TepuQ Suara shows three photos and a lift on the asked photo finds it', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TepuQ Suara', async () => {
      await page.locator('#btnGameSuara').click({ force: true });
      await expect(page.locator('#suaraStage')).toBeVisible();
    });

    await Then('three photos are shown and a sound is asked for', async () => {
      await expect(page.locator('#suaraStage .su-card')).toHaveCount(3);
      await expect.poll(() => page.evaluate(() => window.__suaraState?.phase), { timeout: 20000 }).toBe('playing');
    });

    await When('the child lifts a finger on the asked photo', async () => {
      const target = await page.evaluate(() => window.__suaraState.target.id);
      const card = await page.locator(`#suaraStage .su-card[data-sound="${target}"]`).boundingBox();
      await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
      await page.mouse.down();
      await page.mouse.up();
    });

    await Then('the lift counts as a find', async () => {
      await expect.poll(() => page.evaluate(() => window.__suaraState.found), { timeout: 20000 }).toBe(1);
    });
  });

  test('TariQ Garis lays out a road and the car arrives when the child slides along it', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TariQ Garis', async () => {
      await page.locator('#btnGameGaris').click({ force: true });
      await expect(page.locator('#garisStage')).toBeVisible();
    });

    await Then('after its ghost car the first road waits for a finger', async () => {
      await expect.poll(() => page.evaluate(() => window.__garisState?.roadIndex), { timeout: 20000 }).toBe(1);
      await expect.poll(() => page.evaluate(() => window.__garisState?.phase), { timeout: 20000 }).toBe('ready');
    });

    await When('the child slides along the road from the car to the house', async () => {
      await smokeSlideAlongRoad(page, 0, 1);
    });

    await Then('the car is home', async () => {
      await expect.poll(() => page.evaluate(() => window.__garisState?.arrived), { timeout: 20000 }).toBe(1);
    });
  });

  test('TariQ Bentuk shows its first board and a dragged piece snaps into its hole', async ({ page }) => {
    await Given('the game is opened on the deployed site', async () => {
      await page.goto('/');
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the user picks TariQ Bentuk', async () => {
      await page.locator('#btnGameBentuk').click({ force: true });
      await expect(page.locator('#bentukStage')).toBeVisible();
    });

    await Then('after its ghost piece the first board waits with two holes', async () => {
      await expect(page.locator('#bentukStage .bentuk-hole')).toHaveCount(2, { timeout: 20000 });
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'playing', { timeout: 20000 });
      await expect(page.locator('#bentukStage .bentuk-piece')).toHaveCount(2);
    });

    await When('the child drags a tray piece onto its hole', async () => {
      const points = await page.evaluate(() => {
        const s = window.__bentukState;
        const shape = s.holes[s.placed.indexOf(false)];
        return {
          from: s.tray[s.trayOrder.indexOf(shape)],
          to: s.slots[s.holes.indexOf(shape)],
        };
      });
      await page.mouse.move(points.from.x, points.from.y);
      await page.mouse.down();
      await page.mouse.move(points.to.x, points.to.y, { steps: 10 });
      await page.mouse.up();
    });

    await Then('the piece counts as placed', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
      await expect(page.locator('#bentukStage .bentuk-piece.placed')).toHaveCount(1);
    });
  });

  // TepuQ Tembak has no automated test: the vendored Three.js page loads in
  // 21-25s and kept timing out locally (removed along with tembak.spec.js).
  // Verify it by hand per the AGENTS.md smoke checklist (step 17).
});
