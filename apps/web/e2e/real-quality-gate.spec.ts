import fs from 'node:fs';
import path from 'node:path';
import { test, expect, Page } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'e2e', 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function assertZeroHeaderOverflow(page: Page, scopeLabel: string, headerSelector = 'header') {
  const result = await page.evaluate((sel) => {
    const vw = window.innerWidth;
    const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const headerEl = document.querySelector(sel);
    if (!headerEl) {
      return { found: false, vw, docOverflow, clipped: [] as string[], overlaps: [] as string[] };
    }
    const items = Array.from(headerEl.querySelectorAll('button, select, a')).filter((el) => {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    });

    const clipped: string[] = [];
    const rects: Array<{ label: string; rect: DOMRect }> = [];
    for (const el of items) {
      const rect = el.getBoundingClientRect();
      const label =
        el.getAttribute('data-testid') ||
        el.getAttribute('aria-label') ||
        (el.textContent || '').trim().slice(0, 28) ||
        el.tagName;
      if (rect.left < -1 || rect.right > vw + 1) {
        clipped.push(`${label}[left=${Math.round(rect.left)},right=${Math.round(rect.right)},vw=${vw}]`);
      }
      rects.push({ label, rect });
    }

    const overlaps: string[] = [];
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i].rect;
        const b = rects[j].rect;
        const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (xOverlap > 2 && yOverlap > 2) {
          overlaps.push(`${rects[i].label} <-> ${rects[j].label}`);
        }
      }
    }

    return { found: true, vw, docOverflow, clipped, overlaps };
  }, headerSelector);

  expect(result.found, `Header "${headerSelector}" missing on ${scopeLabel}`).toBe(true);
  expect(result.docOverflow, `Horizontal scroll overflow on ${scopeLabel}`).toBeLessThanOrEqual(2);
  expect(result.clipped, `Clipped header controls on ${scopeLabel}`).toEqual([]);
  expect(result.overlaps, `Overlapping header controls on ${scopeLabel}`).toEqual([]);
}

test.describe('VelCine Real Media & Visual Quality Gate (Zero Mocks)', () => {
  test('1. Zero Viewport Overflow across 1280x720 & 1440x900 + Clean Watch Header', async ({ page }) => {
    test.setTimeout(90_000);

    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp);
      for (const route of ['/', '/movies', '/tv', '/anime', '/live']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(700);
        await assertZeroHeaderOverflow(page, `${route} @ ${vp.width}x${vp.height}`, 'header');
      }

      // Check Watch page header overflow at both 1280x720 and 1440x900
      await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(1000);
      await assertZeroHeaderOverflow(
        page,
        `/watch/movie/tmdb_157336 @ ${vp.width}x${vp.height}`,
        '[data-testid="watch-player-header"]'
      );

      if (vp.width === 1280) {
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, 'watch-header-clean.png'),
          fullPage: false,
        });
      }
    }
  });

  test('2. Official YouTube IFrame API Trailers: Zero playlist= Bleed & Honest Controls', async ({ page }) => {
    test.setTimeout(60_000);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // Confirm YT iframe (when mounted) NEVER uses `playlist=` parameter
    const heroIframeSrc = await page.evaluate(() => {
      const iframe = document.querySelector<HTMLIFrameElement>('[data-testid="ambient-trailer-iframe"]');
      return iframe?.getAttribute('src') || null;
    });
    if (heroIframeSrc) {
      expect(heroIframeSrc).not.toContain('playlist=');
      expect(heroIframeSrc).toContain('youtube-nocookie.com');
    }

    // Visit detail page with trailer (Interstellar tmdb_157336) and measure startup / fallback honesty
    const t0 = Date.now();
    await page.goto('/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    const backdrop = page.getByTestId('ambient-trailer-backdrop').first();
    await expect(backdrop).toBeVisible({ timeout: 10000 });

    // Wait up to 4.2s for EITHER active PLAYING trailer OR clean watchdog hide of dead controls
    let outcome: 'playing' | 'fallback' = 'fallback';
    for (let i = 0; i < 22; i++) {
      const activeAttr = await backdrop.getAttribute('data-trailer-active');
      const availAttr = await backdrop.getAttribute('data-trailer-available');
      if (activeAttr === 'true') {
        outcome = 'playing';
        break;
      }
      if (availAttr === 'false' && i >= 17) {
        outcome = 'fallback';
        break;
      }
      await page.waitForTimeout(200);
    }
    const elapsedMs = Date.now() - t0;
    console.log(`[QA Visual] Detail trailer (${outcome}) settled in ${elapsedMs}ms`);

    const detailIframeSrc = await page.evaluate(() => {
      const iframe = document.querySelector<HTMLIFrameElement>('[data-testid="ambient-trailer-iframe"]');
      return iframe?.getAttribute('src') || null;
    });
    if (detailIframeSrc) {
      expect(detailIframeSrc).not.toContain('playlist=');
    }

    if (outcome === 'playing') {
      await expect
        .poll(
          () =>
            page
              .getByTestId('ambient-trailer-video-layer')
              .first()
              .evaluate((el) => parseFloat(getComputedStyle(el).opacity)),
          { timeout: 1500 }
        )
        .toBeGreaterThan(0.5);
      await expect(page.getByTestId('detail-trailer-play-btn')).toBeVisible();
      await expect(page.getByTestId('detail-trailer-mute-btn')).toBeVisible();
    } else {
      // If trailer could not play within 3.5s in headless browser, dead Pause/Mute buttons MUST be hidden
      await expect(page.getByTestId('detail-trailer-play-btn')).toHaveCount(0);
      await expect(page.getByTestId('detail-trailer-mute-btn')).toHaveCount(0);
    }

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'detail-trailer.png'),
      fullPage: false,
    });
  });

  test('3. High-Scale 100+ Episode Navigator (One Piece anilist_21): Chunk Tabs, Compact Grid & Jump-to-Ep', async ({
    page,
  }) => {
    test.setTimeout(60_000);

    await page.goto('/anime/anilist_21', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('episode-navigator')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('episode-chunk-tabs')).toBeVisible({ timeout: 15000 });

    const chunkCount = await page.getByTestId('episode-chunk-tab').count();
    expect(chunkCount, 'Expected multiple 50-episode chunk tabs for One Piece').toBeGreaterThanOrEqual(3);

    // Compact Grid should auto-enable for >30 episodes
    await expect(page.getByTestId('episode-compact-grid')).toBeVisible();

    // Jump directly to Episode 75
    const jumpInput = page.getByTestId('episode-jump-input');
    await jumpInput.fill('75');
    await jumpInput.press('Enter');

    const ep75Cell = page.locator('[data-testid="episode-grid-cell"][data-episode-number="75"]');
    await expect(ep75Cell).toBeVisible({ timeout: 5000 });
    expect(await ep75Cell.getAttribute('data-highlighted')).toBe('true');

    await page.getByTestId('episode-navigator').scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'episodes-chunked.png'),
      fullPage: false,
    });
  });

  test('4. Real Video Playback Progression, Audio Auto-Switch & Hidden Server 3/4', async ({ page }) => {
    test.setTimeout(90_000);

    // Play a verified multi-audio movie with H.264 + 4 dubs (Interstellar, tmdb_157336)
    await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 15000 });

    // Unconfigured Server 3 and Dev Server 4 must be hidden from normal Watch header
    await expect(page.getByTestId('server-pill-stremio-addon')).toHaveCount(0);
    await expect(page.getByTestId('server-pill-direct-hls-dash')).toHaveCount(0);

    // Wait for background unified resolver to populate verified dubs on Server 2
    await expect(page.getByTestId('server-pill-moviebox-rust')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(3000);

    // Select a non-embed dub option if listed while on Server 1 to assert auto-switch -> Server 2 + toast,
    // or click Server 2 directly if no multiple dubs returned yet
    const audioOpts = await page
      .getByTestId('player-audio-select')
      .locator('option')
      .evaluateAll((opts) => opts.map((o) => ({ value: (o as HTMLOptionElement).value, label: o.textContent || '' })));

    const dubbedOpt = audioOpts.find((o) => o.value !== 'embed-menu' && o.value !== 'original');
    if (dubbedOpt) {
      await page.getByTestId('player-audio-select').selectOption(dubbedOpt.value);
      const toast = page.getByTestId('player-failover-toast');
      await expect(toast).toBeVisible({ timeout: 8000 });
      expect(await toast.innerText()).toContain('Switched to Multi-Audio Server');
    } else {
      await page.getByTestId('server-pill-moviebox-rust').click();
    }

    // Wait for real HTML5 <video> inside ArtPlayerEngine to buffer & advance currentTime
    const videoLocator = page.locator('video').first();
    await expect(videoLocator).toBeAttached({ timeout: 25000 });

    let t1 = 0;
    let videoReady = false;
    for (let i = 0; i < 40; i++) {
      const metrics = await videoLocator.evaluate((v: HTMLVideoElement) => ({
        readyState: v.readyState,
        videoWidth: v.videoWidth,
        duration: v.duration,
        currentTime: v.currentTime,
        paused: v.paused,
      }));
      if (metrics.readyState >= 2 && metrics.videoWidth > 0 && Number.isFinite(metrics.duration) && metrics.duration > 10) {
        if (metrics.paused) {
          await videoLocator.evaluate((v: HTMLVideoElement) => v.play().catch(() => {}));
        }
        t1 = metrics.currentTime;
        videoReady = true;
        break;
      }
      await page.waitForTimeout(500);
    }
    expect(videoReady, 'Expected Server 2 <video> readyState>=2, videoWidth>0, duration>10').toBe(true);

    await page.waitForTimeout(2200);
    const t2 = await videoLocator.evaluate((v: HTMLVideoElement) => v.currentTime);
    console.log(`[QA Visual] Real <video> progression verified: t1=${t1.toFixed(2)}s -> t2=${t2.toFixed(2)}s`);
    expect(t2).toBeGreaterThan(t1 + 0.5);

    // If a second dub exists in ArtPlayer audio selector, switch and assert timestamp preserved within ±5s
    const artAudioSelect = page.getByTestId('artplayer-audio-select');
    if ((await artAudioSelect.count()) > 0) {
      const artOpts = await artAudioSelect
        .locator('option')
        .evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
      const currentVal = await artAudioSelect.inputValue();
      const altVal = artOpts.find((v) => v !== currentVal);
      if (altVal) {
        await artAudioSelect.selectOption(altVal);
        await page.waitForTimeout(2000);
        const afterSwitchTime = await page.locator('video').first().evaluate((v: HTMLVideoElement) => v.currentTime);
        expect(Math.abs(afterSwitchTime - t2)).toBeLessThanOrEqual(5.5);
      }
    }
  });

  test('5. Blend Cinematic Fusion Overlay & 3D Orbiting Movie Map Animations', async ({ page }) => {
    test.setTimeout(90_000);

    // 1. Blend Fusion Sequence + 5-column results + explanations
    await page.goto('/blend', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('blend-page')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('blend-submit-btn').click();

    const fusionOverlay = page.getByTestId('blend-fusion-overlay');
    await expect(fusionOverlay).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('blend-skip-btn')).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'blend-fusion.png'),
      fullPage: false,
    });

    await page.getByTestId('blend-skip-btn').click();
    await expect(page.getByTestId('blend-result-card').first()).toBeVisible({ timeout: 20000 });
    const reasonText = await page.getByTestId('blend-reason-text').first().innerText();
    expect(reasonText.trim().length).toBeGreaterThan(6);

    // 2. Interactive 3D Orbiting Movie Map: >= 10 nodes, Pause Motion toggle, Hover Status & Recenter
    await page.goto('/movie-map', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('movie-map-page')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('movie-map-node').first()).toBeVisible({ timeout: 15000 });
    const nodeCount = await page.getByTestId('movie-map-node').count();
    expect(nodeCount).toBeGreaterThanOrEqual(10);

    const motionBtn = page.getByTestId('map-toggle-motion-btn');
    await expect(motionBtn).toContainText('Pause Motion');
    await motionBtn.click();
    await expect(motionBtn).toContainText('Resume Motion');
    await motionBtn.click();
    await expect(motionBtn).toContainText('Pause Motion');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'movie-map-3d.png'),
      fullPage: false,
    });

    const targetNode = page.getByTestId('movie-map-node').nth(1);
    const clickedTitle = await targetNode.getAttribute('data-node-title');
    await targetNode.click({ force: true });
    await page.waitForTimeout(900);
    if (clickedTitle) {
      await expect(page.getByTestId('movie-map-center-title')).toContainText(clickedTitle);
    }
  });
});
