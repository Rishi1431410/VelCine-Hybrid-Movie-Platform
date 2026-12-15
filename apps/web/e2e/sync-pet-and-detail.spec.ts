import { test, expect } from '@playwright/test';

test.describe('VelCine Detail Audio/Quality Sync, 3-View Sync AI & Roaming Pet Toggle', () => {
  test('Detail page audio & quality click launches Watch with synchronized selection and clean player options', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/movie/tmdb_157336', { waitUntil: 'domcontentloaded', timeout: 30000 });

    const qualityBtn = page.getByTestId('detail-quality-720p');
    await expect(qualityBtn).toBeVisible({ timeout: 20000 });
    await qualityBtn.click();

    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 15000 });
    const playerQuality = page.getByTestId('player-quality-select');
    await expect(playerQuality).toBeVisible();
    await expect(playerQuality).toHaveValue('720p');

    // Verify no duplicate 480p options inside quality selector
    const qualOpts = await playerQuality
      .locator('option')
      .evaluateAll((opts) => opts.map((o) => (o.textContent || '').trim().toLowerCase()));
    const count480 = qualOpts.filter((x) => x === '480p').length;
    expect(count480).toBeLessThanOrEqual(1);
  });

  test('Sync AI 3-Screen Robot flow: Welcome -> Hub -> Chat + Mood Chip', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });

    await page.getByRole('button', { name: /Sync AI/i }).first().click();
    await expect(page.getByTestId('sync-stage-welcome')).toBeVisible({ timeout: 10000 });

    await page.getByTestId('sync-welcome-get-started').click();
    await expect(page.getByTestId('sync-stage-hub')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('sync-hub-lets-talk')).toBeVisible();

    await page.getByTestId('sync-hub-new-chat').click();
    await expect(page.getByTestId('sync-stage-chat')).toBeVisible({ timeout: 10000 });

    await page.getByTestId('sync-composer-input').fill('I had a long exhausting day, suggest a cozy comfort film');
    await page.getByTestId('sync-send-btn').click();
    await expect(page.getByTestId('sync-mood-pill')).toBeVisible({ timeout: 15000 });
  });

  test('VC dropdown Sync AI Pet toggle spawns and hides the roaming robot pet cleanly', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });

    await expect(page.getByTestId('sync-companion-pet')).toHaveCount(0);

    // Open VC account dropdown and toggle Sync AI Pet ON + verify Active Pet defaults to eva-coder
    await page.getByRole('button', { name: 'Profile and Settings Menu' }).first().click();
    const petToggle = page.getByTestId('navbar-sync-pet-toggle');
    await expect(petToggle).toBeVisible();
    const petSelect = page.getByTestId('navbar-active-pet-select');
    await expect(petSelect).toBeVisible();
    await expect(petSelect).toHaveValue('eva-coder');
    await petToggle.click();
    // Close VC dropdown by clicking outside so it doesn't cover the 192x208 bottom-right pet at 720p
    await page.locator('main').click({ position: { x: 20, y: 120 }, force: true });
    await expect(page.getByTestId('profile-dropdown-menu')).toHaveCount(0);

    await expect(page.getByTestId('sync-companion-pet')).toBeVisible({ timeout: 5000 });
    await expect(
      page.getByTestId('sync-companion-pet').locator('[data-testid="codex-pet-sprite"][data-pet-id="eva-coder"]')
    ).toBeVisible();

    // Open pet menu & verify contextual actions
    await page.getByTestId('sync-pet-trigger').click();
    await expect(page.getByTestId('sync-pet-menu')).toBeVisible();
    await expect(page.getByTestId('sync-pet-review-btn')).toBeVisible();

    // Hide pet from its menu -> turns toggle OFF cleanly
    await page.getByTestId('sync-pet-hide-btn').click();
    await expect(page.getByTestId('sync-companion-pet')).toHaveCount(0);
  });

  test('Sync AI header tabs & mood chips have zero overlap/clipping (390px & 1280px) and Pet avoids primary CTAs', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
      localStorage.setItem('velcine_sync_pet_enabled_v1', 'true');
    });

    for (const vp of [
      { width: 1280, height: 720 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });

      const pet = page.getByTestId('sync-companion-pet');
      await expect(pet).toBeVisible({ timeout: 10000 });
      await page.waitForTimeout(800);

      // Verify Pet does not overlap Watch Now / More Info / bottom nav controls
      const petOverlapReport = await page.evaluate(() => {
        const petEl = document.querySelector('[data-testid="sync-companion-pet"]') as HTMLElement | null;
        if (!petEl) return { missing: true, overlapped: [] as string[] };
        const pr = petEl.getBoundingClientRect();
        const protectedEls = [
          ...Array.from(document.querySelectorAll('main button')).filter((b) =>
            /Watch Now|More Info|Watch Party|Watchlist/i.test((b.textContent || '').trim())
          ),
          ...Array.from(document.querySelectorAll('[data-testid="mobile-bottom-nav"]')),
        ];
        const overlapped: string[] = [];
        for (const el of protectedEls) {
          const h = el as HTMLElement;
          if (h.offsetParent === null) continue;
          const r = h.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (pr.left < r.right && pr.right > r.left && pr.top < r.bottom && pr.bottom > r.top) {
            overlapped.push((h.textContent || h.getAttribute('data-testid') || 'control').trim().slice(0, 32));
          }
        }
        return { missing: false, overlapped };
      });
      expect(petOverlapReport.missing).toBe(false);
      expect(petOverlapReport.overlapped).toEqual([]);

      // Verify eva-coder Codex Pet assets load with HTTP 200
      const manifestResp = await page.request.get('/codex-pets/eva-coder/pet.json');
      expect(manifestResp.status()).toBe(200);
      const sheetResp = await page.request.get('/codex-pets/eva-coder/spritesheet.webp');
      expect(sheetResp.status()).toBe(200);

      // Open Sync AI drawer and check eva-coder sprite + zero header overlap & zero clipped mood chips
      await page.getByRole('button', { name: /Sync AI/i }).first().click();
      await expect(page.getByTestId('sync-chat-drawer')).toBeVisible({ timeout: 10000 });
      await expect(
        page.getByTestId('sync-chat-drawer').locator('[data-testid="codex-pet-sprite"][data-pet-id="eva-coder"]')
      ).toBeVisible();
      await expect(page.getByTestId('sync-stage-switcher')).toBeVisible();

      const drawerLayout = await page.evaluate(() => {
        const drawer = document.querySelector('[data-testid="sync-chat-drawer"]') as HTMLElement | null;
        const header = document.querySelector('[data-testid="sync-drawer-header"]') as HTMLElement | null;
        const switcher = document.querySelector('[data-testid="sync-stage-switcher"]') as HTMLElement | null;
        const chipsWrap = document.querySelector('[data-testid="sync-quick-mood-chips"]') as HTMLElement | null;
        if (!drawer || !header || !switcher || !chipsWrap) {
          return { missing: true, headerOverlaps: ['missing'], clippedChips: ['missing'] };
        }
        const dr = drawer.getBoundingClientRect();
        const headerItems = Array.from(header.querySelectorAll('span.inline-flex, button')).filter(
          (el) => (el as HTMLElement).offsetParent !== null
        );
        // Deduplicate nested spans inside buttons so we check top-level header controls
        const topControls = headerItems.filter(
          (el) => el.tagName === 'BUTTON' || !el.closest('button')
        ) as HTMLElement[];
        const headerOverlaps: string[] = [];
        for (let i = 0; i < topControls.length; i++) {
          const a = topControls[i].getBoundingClientRect();
          if (a.left < dr.left - 1 || a.right > dr.right + 1) {
            headerOverlaps.push(`clipped:${(topControls[i].textContent || '').trim()}`);
          }
          for (let j = i + 1; j < topControls.length; j++) {
            const b = topControls[j].getBoundingClientRect();
            const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (overlapX > 1 && overlapY > 1) {
              headerOverlaps.push(`${i}<->${j}`);
            }
          }
        }
        const stageTabs = Array.from(switcher.querySelectorAll('button')) as HTMLElement[];
        for (let i = 0; i < stageTabs.length - 1; i++) {
          const a = stageTabs[i].getBoundingClientRect();
          const b = stageTabs[i + 1].getBoundingClientRect();
          if (a.right > b.left + 0.5) headerOverlaps.push(`stage-tab-${i}`);
        }
        const clippedChips = Array.from(chipsWrap.querySelectorAll('button'))
          .filter((btn) => {
            const r = btn.getBoundingClientRect();
            return r.left < dr.left - 1 || r.right > dr.right + 1;
          })
          .map((b) => (b.textContent || '').trim());
        return { missing: false, headerOverlaps, clippedChips };
      });
      expect(drawerLayout.missing).toBe(false);
      expect(drawerLayout.headerOverlaps).toEqual([]);
      expect(drawerLayout.clippedChips).toEqual([]);

      await page.getByRole('button', { name: /Close Sync AI/i }).click();
    }
  });
});
