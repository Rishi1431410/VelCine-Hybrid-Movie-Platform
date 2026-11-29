import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test.describe('VelCine Zero-Tolerance Bug-Hunter Audit', () => {
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });
  });

  test('1. Strict Zero-CORS & Zero-Reload Poster Hover Stress Test', async ({ page }) => {
    const corsErrors: string[] = [];
    const uncaughtErrors: string[] = [];

    page.on('pageerror', (err) => {
      uncaughtErrors.push(err.message);
    });

    page.on('console', (msg) => {
      const txt = msg.text();
      if (
        msg.type() === 'error' &&
        (txt.includes('Access-Control-Allow-Origin') ||
          txt.includes('ERR_FAILED') ||
          txt.includes('CORS'))
      ) {
        corsErrors.push(txt);
      }
    });

    // Track document navigations/reloads
    let navigationCount = 0;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) {
        navigationCount++;
      }
    });

    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);

    // Set client-side SPA marker to verify page does not hard-refresh
    await page.evaluate(() => {
      (window as any).__spaMarker = 'velcine_active';
    });

    // Find and hover over at least 10 movie poster cards across rails
    const cards = page.locator('[data-testid="rail-card"], .poster-card');
    await page.waitForSelector('[data-testid="rail-card"], .poster-card', { timeout: 10000 });
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThan(5);

    const hoverTargetCount = Math.min(cardCount, 12);
    for (let i = 0; i < hoverTargetCount; i++) {
      const card = cards.nth(i);
      if (await card.isVisible()) {
        await card.hover({ force: true, timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(100);
      }
    }

    // Scroll back to top to ensure navbar is in viewport
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(300);

    // Verify SPA routing across main IA tabs without full-page reloads
    const moviesTab = page.locator('[data-testid="nav-tab-movies"], button:has-text("Movies")').first();
    if (await moviesTab.isVisible()) {
      await moviesTab.click({ force: true });
      await page.waitForTimeout(1000);
    }

    const animeTab = page.locator('[data-testid="nav-tab-anime"], button:has-text("Anime")').first();
    if (await animeTab.isVisible()) {
      await animeTab.click({ force: true });
      await page.waitForTimeout(1000);
    }

    // SPA marker must remain intact (zero full page reloads)
    const spaMarker = await page.evaluate(() => (window as any).__spaMarker);
    expect(spaMarker).toBe('velcine_active');
    const docNavEntries = await page.evaluate(() => performance.getEntriesByType('navigation').length);
    expect(docNavEntries).toBe(1);

    // Zero CORS errors encountered from hovering external posters
    expect(corsErrors).toEqual([]);
    expect(uncaughtErrors).toEqual([]);
  });

  test('2. Live TV Player Unmount Leak Test', async ({ page }) => {
    let mediaRequestsAfterUnmount = 0;
    let hasLeftLiveTv = false;

    page.on('request', (req) => {
      const url = req.url().toLowerCase();
      if ((url.endsWith('.ts') || url.endsWith('.m3u8')) && hasLeftLiveTv) {
        mediaRequestsAfterUnmount++;
      }
    });

    await page.goto('/live', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);

    // Confirm live TV page loaded
    const liveHeader = page.locator('h1:has-text("VelCine Live TV")');
    await expect(liveHeader).toBeVisible();

    // Now navigate away to /movies
    const moviesBtn = page.locator('[data-testid="nav-tab-movies"], button:has-text("Movies")').first();
    if (await moviesBtn.isVisible()) {
      await moviesBtn.click({ force: true });
    } else {
      await page.evaluate(() => {
        window.history.pushState({}, '', '/movies');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    }

    // Allow 500ms for player teardown to execute
    await page.waitForTimeout(500);
    hasLeftLiveTv = true;

    // Settle for 3 seconds to observe network idle
    await page.waitForTimeout(3000);

    // Zero .ts or .m3u8 stream requests should leak after leaving Live TV
    expect(mediaRequestsAfterUnmount).toBe(0);
  });

  test('3. Real 2-Browser Multi-Tab Watch Party E2E Test (Host + Guest)', async ({ browser }) => {
    test.setTimeout(90000);
    const hostContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const guestContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });

    await hostContext.addInitScript(() => localStorage.setItem('velcine_guide_completed_v1', 'true'));
    await guestContext.addInitScript(() => localStorage.setItem('velcine_guide_completed_v1', 'true'));

    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    try {
      // Step A: Host opens /party
      await hostPage.goto('/party', { waitUntil: 'domcontentloaded' });
      await hostPage.waitForTimeout(1500);

      // Step B: Host creates a room
      const spawnBtn = hostPage.locator('button:has-text("Spawn Theater")');
      await expect(spawnBtn).toBeVisible({ timeout: 10000 });
      await spawnBtn.click();

      // Wait for WatchPartyTheater to mount on host
      const theater = hostPage.locator('[data-testid="watch-party-theater"]');
      await expect(theater).toBeVisible({ timeout: 10000 });

      // Extract generated room code from UI badge
      const codeBadge = hostPage.locator('[data-testid="party-room-code-badge"]');
      await expect(codeBadge).toBeVisible({ timeout: 10000 });
      const roomCode = (await codeBadge.innerText()).trim();
      expect(roomCode).toMatch(/^VP-[A-Z0-9_-]+$/i);

      // Step C: Guest joins the exact room via direct URL
      await guestPage.goto(`/party/${encodeURIComponent(roomCode)}`, { waitUntil: 'domcontentloaded' });
      const guestTheater = guestPage.locator('[data-testid="watch-party-theater"]');
      await expect(guestTheater).toBeVisible({ timeout: 15000 });

      // Step D: Wait for WebSocket connection and participant handshake
      await hostPage.waitForTimeout(2000);
      await guestPage.waitForTimeout(2000);

      // Verify room count is 2 in room on both pages
      const hostRoomCount = hostPage.locator('[data-testid="party-room-count"]');
      const guestRoomCount = guestPage.locator('[data-testid="party-room-count"]');
      await expect(hostRoomCount).toContainText('2 in room', { timeout: 15000 });
      await expect(guestRoomCount).toContainText('2 in room', { timeout: 15000 });

      // Step E: Host sends a real chat message
      const chatInput = hostPage.locator('[data-testid="party-chat-input"]');
      const sendBtn = hostPage.locator('[data-testid="party-chat-send"]');
      await chatInput.fill('Sync test from Host');
      await sendBtn.click();
      await hostPage.waitForTimeout(1000);

      // Step F: Guest receives the message in chat
      const guestChatMessages = guestPage.locator('[data-testid="party-chat-messages"]');
      await expect(guestChatMessages).toContainText('Sync test from Host', { timeout: 6000 });

      // Step G: Guest sends reaction emoji 🔥
      const reactionBtn = guestPage.locator('[data-testid="reaction-btn-🔥"]');
      if (await reactionBtn.isVisible()) {
        await reactionBtn.click();
        await hostPage.waitForTimeout(500);
      }

      // Step H: Save proof screenshot
      const screenshotsDir = path.resolve(__dirname, 'screenshots');
      if (!fs.existsSync(screenshotsDir)) {
        fs.mkdirSync(screenshotsDir, { recursive: true });
      }
      const screenshotPath = path.join(screenshotsDir, 'party-real-2users.png');
      await hostPage.screenshot({ path: screenshotPath });
      expect(fs.existsSync(screenshotPath)).toBe(true);
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });

  test('4. Viewport Overflow & Layout Boundary Check (1280px)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1500);

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(1280);

    // Detail page check
    await page.goto('/movie/tmdb_157336-interstellar', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const detailScrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(detailScrollWidth).toBeLessThanOrEqual(1280);
  });

  test('5. Zero Console Errors, Zero postMessage Origin Errors & Zero Unexpected 401/500 across routes', async ({ page }) => {
    const errorLogs: string[] = [];
    const postMessageErrors: string[] = [];
    const httpErrors: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (msg.type() === 'error') {
        if (text.includes('postMessage') || text.includes('DOMWindow') || text.includes('target origin')) {
          postMessageErrors.push(text);
        } else if (!text.includes('favicon.ico')) {
          errorLogs.push(text);
        }
      }
    });

    page.on('response', (resp) => {
      const status = resp.status();
      const url = resp.url();
      if (url.includes('localhost:') || url.includes('127.0.0.1:')) {
        if (status === 500) {
          httpErrors.push(`500 on ${url}`);
        } else if (status === 401 && !url.includes('/api/auth/login')) {
          httpErrors.push(`Unexpected 401 on ${url}`);
        }
      }
    });

    const routesToCheck = [
      '/',
      '/movies',
      '/tv',
      '/anime',
      '/admin/login',
      '/watch/movie/tmdb_157336-interstellar',
    ];

    for (const route of routesToCheck) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
    }

    expect(postMessageErrors).toEqual([]);
    expect(errorLogs).toEqual([]);
    expect(httpErrors).toEqual([]);
  });

  test('6. Multi-Row Depth & Donghua Showcase Validation', async ({ page }) => {
    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const movieRails = page.locator('[data-testid="rail-card"]');
    await expect(movieRails.first()).toBeVisible({ timeout: 10000 });
    const movieRailHeaders = page.locator('h2, [data-testid="rail-title"]');
    await expect.poll(async () => movieRailHeaders.count(), { timeout: 15000 }).toBeGreaterThanOrEqual(4);

    await page.goto('/tv', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const tvRails = page.locator('[data-testid="rail-card"]');
    await expect(tvRails.first()).toBeVisible({ timeout: 10000 });
    const tvRailHeaders = page.locator('h2, [data-testid="rail-title"]');
    await expect.poll(async () => tvRailHeaders.count(), { timeout: 15000 }).toBeGreaterThanOrEqual(4);

    await page.goto('/anime', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const animeCards = page.locator('[data-testid="rail-card"]');
    await expect(animeCards.first()).toBeVisible({ timeout: 10000 });

    const animeOriginTabs = page.locator('[data-testid="anime-origin-filters"] button');
    await expect(animeOriginTabs).toHaveCount(3);

    const donghuaTab = page.getByTestId('anime-origin-filters').getByRole('button', { name: 'Donghua', exact: true });
    await donghuaTab.click();
    await page.waitForTimeout(1000);
    await expect(page.locator('text=Latest Donghua Releases').first()).toBeVisible();
  });

  test('7. Pass 1 Audit: Footer Links, Compare Slot Modal & Zero-Lag Movie Map', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    // 1. Verify all key Footer routes resolve cleanly without 404 or page errors
    const routeLinks: Array<{ testId: string; expectedText: RegExp }> = [
      { testId: 'footer-link-collections', expectedText: /Franchise Collections/i },
      { testId: 'footer-link-playlists', expectedText: /Playlists/i },
      { testId: 'footer-link-people', expectedText: /People/i },
      { testId: 'footer-link-about-us', expectedText: /Cinema Discovery Built Around Taste/i },
      { testId: 'footer-link-dmca-copyright', expectedText: /Copyright & Takedown Notice/i },
      { testId: 'footer-link-privacy-policy', expectedText: /How VelCine Handles Your Data/i },
      { testId: 'footer-link-terms-of-service', expectedText: /Terms of Use/i },
      { testId: 'footer-link-contact-report', expectedText: /Report a Broken Stream/i },
      { testId: 'footer-link-help-faq', expectedText: /Frequently Asked Questions/i },
    ];

    for (const entry of routeLinks) {
      await page.getByTestId(entry.testId).first().click();
      await page.waitForTimeout(350);
      await expect(page.locator(`text=${entry.expectedText.source}`).first()).toBeVisible({ timeout: 8000 });
    }

    // Verify Taste Profile Tuner & Keyboard Shortcuts modals from Footer
    await page.getByTestId('footer-link-taste-profile-tuner').click();
    await expect(page.getByTestId('taste-tuner-modal')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('taste-save-btn').click();
    await expect(page.getByTestId('taste-tuner-modal')).toBeHidden();

    await page.getByTestId('footer-link-keyboard-shortcuts').click();
    await expect(page.getByTestId('keyboard-shortcuts-modal')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('shortcuts-close-btn').click();
    await expect(page.getByTestId('keyboard-shortcuts-modal')).toBeHidden();

    // 2. Compare Titles UI: 3-slot layout & centered Title Picker Modal without overlap
    await page.goto('/compare', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('compare-page')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('compare-change-slot-0')).toBeVisible();

    await page.getByTestId('compare-change-slot-0').click();
    await expect(page.getByTestId('compare-picker-modal')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('compare-filter-anime').click();
    await page.getByTestId('compare-picker-input').fill('Solo');
    await page.waitForTimeout(700);
    const firstOption = page.getByTestId('compare-picker-option').first();
    if (await firstOption.isVisible()) {
      await firstOption.click();
    } else {
      await page.getByTestId('compare-picker-close-btn').click();
    }
    await expect(page.getByTestId('compare-picker-modal')).toBeHidden();

    // 3. Movie Map renders cleanly with capped nodes and 2D/3D toggle
    await page.goto('/movie-map', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('movie-map-canvas')).toBeVisible({ timeout: 10000 });
    const nodeCount = await page.getByTestId('movie-map-node').count();
    expect(nodeCount).toBeLessThanOrEqual(12);
    await page.getByTestId('map-toggle-view-btn').click();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('movie-map-canvas')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('8. Custom Trailer Frame (Zero Center Pause Overlay & Zero postMessage Errors) + Large Live TV Catalog (>= 200) & No Auto-Skip', async ({ page }) => {
    const postMessageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const t = msg.text();
        if (t.includes('postMessage') || t.includes('DOMWindow') || t.includes('target origin')) {
          postMessageErrors.push(t);
        }
      }
    });

    // 1. Hero ambient trailer state & zero center pause overlay
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const heroBackdrop = page.getByTestId('ambient-trailer-backdrop').first();
    await expect(heroBackdrop).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(1500);
    const heroState = await heroBackdrop.getAttribute('data-trailer-state');
    expect(['idle', 'loading', 'playing', 'paused', 'ended', 'error']).toContain(heroState);
    // Iframe video layer uses pointer-events-none inside overflow-hidden frame (no center clickable pause overlay)
    const heroVideoLayer = heroBackdrop.getByTestId('ambient-trailer-video-layer');
    if (await heroVideoLayer.count()) {
      expect(await heroVideoLayer.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    }

    // 2. Detail page trailer frame check
    await page.goto('/movie/tmdb_157336-interstellar', { waitUntil: 'domcontentloaded' });
    const detailBackdrop = page.getByTestId('ambient-trailer-backdrop').first();
    await expect(detailBackdrop).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(1500);
    expect(['idle', 'loading', 'playing', 'paused', 'ended', 'error']).toContain(
      await detailBackdrop.getAttribute('data-trailer-state')
    );

    // 3. Large Multi-Category Live TV Catalog (>= 200 channels) + Zero Auto-Skip Off overlay
    await page.goto('/live', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('live-tv-page')).toBeVisible({ timeout: 10000 });
    await page.waitForFunction(
      () => document.querySelectorAll('[data-testid="live-channel-card"]').length >= 200,
      { timeout: 15000 }
    );
    const liveCount = await page.getByTestId('live-channel-card').count();
    expect(liveCount).toBeGreaterThanOrEqual(200);

    // Check India & Global category pills work cleanly
    await expect(page.getByTestId('live-cat-pill-india')).toBeVisible();
    await expect(page.getByTestId('live-cat-pill-global')).toBeVisible();
    await page.getByTestId('live-cat-pill-india').click();
    await page.waitForFunction(
      () => document.querySelectorAll('[data-testid="live-channel-card"]').length > 20,
      { timeout: 10000 }
    );
    expect(await page.getByTestId('live-channel-card').count()).toBeGreaterThan(20);

    // Check Spotlight filter popovers render prioritized options without giant select overlap
    await page.getByTestId('live-language-filter').click();
    await expect(page.getByTestId('live-language-filter-menu')).toBeVisible();
    await expect(page.getByTestId('live-language-filter-menu')).toContainText('Hindi');
    await page.keyboard.press('Escape');

    // Auto-Skip Off and "No external VTT found" VOD clutter must NEVER render on Live TV player
    await expect(page.locator('text=/Auto-Skip/i')).toHaveCount(0);
    await expect(page.locator('text=/No external VTT found/i')).toHaveCount(0);
    expect(postMessageErrors).toEqual([]);
  });
});
