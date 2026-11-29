import fs from 'node:fs';
import path from 'node:path';
import { test, expect, Page } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'e2e', 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function loadEnvAdminCredentials(): { email: string; password: string } {
  const candidates = [
    path.resolve(process.cwd(), '..', '..', '.env'),
    path.resolve(process.cwd(), '.env'),
  ];
  let email = process.env.VELCINE_ADMIN_EMAIL || '';
  let password = process.env.VELCINE_ADMIN_PASSWORD || '';
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    const raw = fs.readFileSync(p, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const val = m[2].replace(/^['"]|['"]$/g, '');
      if (m[1] === 'VELCINE_ADMIN_EMAIL' && !email) email = val;
      if (m[1] === 'VELCINE_ADMIN_PASSWORD' && !password) password = val;
    }
  }
  return { email, password };
}

const LEAKED_TERMS = [
  'MovieBox',
  'CineLite',
  'Stremio',
  '4KHDHub',
  'WebDexieAdapter',
  'HTTP 206',
];

async function assertNoLeaks(text: string, contextLabel: string) {
  for (const term of LEAKED_TERMS) {
    expect(text, `Leaked internal term "${term}" found in ${contextLabel}`).not.toContain(term);
  }
}

async function attachGuards(page: Page) {
  const apiFailures: Array<{ url: string; status: number }> = [];
  const pageErrors: string[] = [];

  page.on('pageerror', (err) => {
    const stack = err.stack || '';
    const isExternalYoutubeFrameTeardown =
      /youtube\.com|youtube-nocookie\.com|www-widgetapi|www-embed-player/i.test(stack) &&
      !stack.includes('http://localhost:') &&
      !stack.includes('http://127.0.0.1:');
    if (isExternalYoutubeFrameTeardown) return;
    pageErrors.push(err.message);
  });

  page.on('response', (resp) => {
    const url = resp.url();
    const status = resp.status();
    const isVelCineOrigin =
      url.startsWith('http://localhost:') ||
      url.startsWith('http://127.0.0.1:') ||
      url.includes('trycloudflare.com');
    if (isVelCineOrigin && url.includes('/api/') && (status === 404 || status >= 500)) {
      apiFailures.push({ url, status });
    }
  });

  return { apiFailures, pageErrors };
}

test.describe('VelCine Live Full-System E2E Audit (Zero Mocks)', () => {
  test('1-2. Home Page Completeness: Hero, >= 15 unique cards across >= 4 rails, zero duplicates, See All navigation', async ({
    page,
  }) => {
    const guards = await attachGuards(page);
    const homeApiPromise = page
      .waitForResponse((r) => r.url().includes('/api/catalog/home') && r.status() === 200, {
        timeout: 15000,
      })
      .catch(() => null);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await homeApiPromise;
    await page.waitForTimeout(800);

    // Hero Showcase check
    const hero = page.getByTestId('section-hero');
    await expect(hero).toBeVisible();
    const heroBox = await hero.boundingBox();
    expect(heroBox?.height || 0).toBeGreaterThanOrEqual(300);

    // Verify Hero backdrop/logo img loaded cleanly (allowing cold TMDB CDN image fetch up to 15s)
    await expect
      .poll(
        () =>
          hero
            .locator('img')
            .evaluateAll((imgs) =>
              imgs.some((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)
            ),
        { timeout: 15000 }
      )
      .toBe(true);

    // Audit Home rails & cards (catching any collapse to 1-movie regression)
    const railStats = await page.evaluate(() => {
      const sections = Array.from(document.querySelectorAll('section')).filter((sec) =>
        sec.querySelector('h2')
      );
      const allUniqueTitles = new Set<string>();
      const perRail: Array<{ title: string; count: number; duplicateCount: number }> = [];

      for (const sec of sections) {
        const heading = sec.querySelector('h2')?.textContent?.trim() || 'Rail';
        const titles = Array.from(sec.querySelectorAll('h3'))
          .map((h) => h.textContent?.trim() || '')
          .filter(Boolean);
        const uniqueInRail = new Set(titles);
        for (const t of titles) allUniqueTitles.add(t);
        perRail.push({
          title: heading,
          count: titles.length,
          duplicateCount: titles.length - uniqueInRail.size,
        });
      }

      const brokenImgs = Array.from(document.querySelectorAll('img'))
        .filter((img) => !img.classList.contains('sr-only') && img.offsetParent !== null)
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.src);

      return {
        railCount: perRail.filter((r) => r.count >= 1).length,
        perRail,
        totalUniqueCards: allUniqueTitles.size,
        brokenImgs,
      };
    });

    expect(railStats.railCount, 'Expected >= 4 populated rails on Home').toBeGreaterThanOrEqual(4);
    expect(railStats.totalUniqueCards, 'Expected >= 15 unique cards on Home').toBeGreaterThanOrEqual(15);
    for (const r of railStats.perRail) {
      expect(r.duplicateCount, `Duplicate cards inside rail "${r.title}"`).toBe(0);
    }
    expect(railStats.brokenImgs, 'Broken images detected on Home').toEqual([]);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home.png'), fullPage: false });

    // Verify desktop header controls stay strictly within 1280px viewport (no horizontal clip)
    const navBounds = await page.evaluate(() => {
      const vw = window.innerWidth;
      const syncBtn = Array.from(document.querySelectorAll('header button')).find((b) =>
        /Sync AI/i.test(b.textContent || '')
      );
      const profileBtn = document.querySelector('header button[aria-label="Profile and Settings Menu"]');
      return {
        vw,
        scrollWidth: document.documentElement.scrollWidth,
        syncRight: syncBtn ? syncBtn.getBoundingClientRect().right : 0,
        profileRight: profileBtn ? profileBtn.getBoundingClientRect().right : 0,
      };
    });
    expect(navBounds.syncRight).toBeGreaterThan(0);
    expect(navBounds.syncRight).toBeLessThanOrEqual(navBounds.vw);
    expect(navBounds.profileRight).toBeGreaterThan(0);
    expect(navBounds.profileRight).toBeLessThanOrEqual(navBounds.vw);

    // Verify See More button works and opens a populated page
    const seeAllBtn = page.getByRole('button', { name: /See More|See All/i }).first();
    await expect(seeAllBtn).toBeVisible();
    await seeAllBtn.click();
    await page.waitForURL(/\/trending|\/genre\/|\/explore|\/anime|\/movies|\/tv/, { timeout: 10000 });
    await expect(page.locator('img').first()).toBeVisible({ timeout: 15000 });
    const seeAllCardCount = await page.locator('img').count();
    expect(seeAllCardCount).toBeGreaterThanOrEqual(6);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('3. Section Hubs & Media Isolation (/movies, /tv, /anime)', async ({ page }) => {
    const guards = await attachGuards(page);

    for (const route of ['/movies', '/tv', '/anime'] as const) {
      const apiPath = `/api/catalog${route}`;
      const apiWait = page
        .waitForResponse((r) => r.url().includes(apiPath) && r.status() < 400, { timeout: 15000 })
        .catch(() => null);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await apiWait;

      const hero = page.getByTestId('section-hero');
      await expect(hero, `Hero missing on ${route}`).toBeVisible();
      const box = await hero.boundingBox();
      expect(box?.height || 0, `Hero height too small on ${route}`).toBeGreaterThanOrEqual(300);

      await expect(async () => {
        const visibleCards = await page.locator('section h3').count();
        expect(visibleCards, `Expected >= 8 cards on ${route}`).toBeGreaterThanOrEqual(8);
      }).toPass({ timeout: 12000 });

      const brokenImgs = await page.evaluate(() =>
        Array.from(document.querySelectorAll('img'))
          .filter((img) => !img.classList.contains('sr-only') && img.offsetParent !== null)
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.src)
      );
      expect(brokenImgs, `Broken images on ${route}`).toEqual([]);

      if (route === '/movies') {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'movies.png'), fullPage: false });
      }
    }

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('4. Discovery Pages Crawl & Side-by-Side Compare', async ({ page }) => {
    const guards = await attachGuards(page);

    const routes = [
      '/trending',
      '/collections',
      '/compare',
      '/people',
      '/playlists',
      '/explore',
      '/library',
      '/download',
      '/genre/movie/878-science-fiction',
    ];

    for (const route of routes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      const bodyLen = await page.evaluate(() => document.body.innerText.trim().length);
      expect(bodyLen, `Empty content on ${route}`).toBeGreaterThan(80);
    }

    // Interactive /compare check
    await page.goto('/compare', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1600);
    await expect(page.getByRole('heading', { name: /Compare Titles/i })).toBeVisible();
    await expect(page.locator('table')).toBeVisible();
    const compareCols = await page.locator('table thead th').count();
    expect(compareCols).toBeGreaterThanOrEqual(3); // Metric column + at least 2 movies

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('5. Search Modal (X, Escape, Backdrop) and Full /search Page', async ({ page }) => {
    const guards = await attachGuards(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Open & search "Interstellar"
    await page.getByTitle(/Search across all sources/i).click();
    await expect(page.getByTestId('search-dialog')).toBeVisible();
    const searchInput = page.getByTestId('search-dialog').locator('input').first();
    await searchInput.fill('Interstellar');
    await expect(page.getByTestId('search-dialog').getByText(/Interstellar/i).first()).toBeVisible({
      timeout: 10000,
    });

    // Close via X button
    await page.getByTestId('search-close-btn').click();
    await expect(page.getByTestId('search-dialog')).toBeHidden();

    // Reopen & close via Escape
    await page.getByTitle(/Search across all sources/i).click();
    await expect(page.getByTestId('search-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('search-dialog')).toBeHidden();

    // Reopen & close via backdrop
    await page.getByTitle(/Search across all sources/i).click();
    await expect(page.getByTestId('search-dialog')).toBeVisible();
    await page.getByTestId('search-backdrop').click({ position: { x: 10, y: 10 } });
    await expect(page.getByTestId('search-dialog')).toBeHidden();

    // Dedicated /search?q=Interstellar page
    await page.goto('/search?q=Interstellar', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1600);
    await expect(page.getByText(/Interstellar/i).first()).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('6. Movie, TV Series & Anime Detail Pages + Clickable Crew -> /person/:id', async ({ page }) => {
    const guards = await attachGuards(page);

    // Movie Detail + Cast click -> /person/:id
    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.getByTestId('section-hero').getByRole('button', { name: /More Info/i }).click();
    await expect(page.getByRole('heading', { name: /Crew & Cast/i })).toBeVisible({ timeout: 15000 });
    await page.locator('section:has-text("Crew & Cast") button').first().click();
    await expect(page.getByRole('heading', { name: /Filmography/i })).toBeVisible({ timeout: 15000 });
    expect(page.url()).toContain('/person/');

    // TV Detail + Season/Episode Selector
    await page.goto('/tv', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.getByTestId('section-hero').getByRole('button', { name: /More Info/i }).click();
    await expect(page.getByText(/Seasons & Episodes/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /Season 1/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'tv-detail.png'), fullPage: false });

    // Anime Detail + Episodes (works cleanly in both Detailed Cards & >30-ep Compact Grid modes)
    await page.goto('/anime', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.getByTestId('section-hero').getByRole('button', { name: /More Info/i }).click();
    await expect(page.getByRole('heading', { name: 'Episodes' })).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-episode-number="1"]').first()).toBeVisible({ timeout: 15000 });

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('7. CRITICAL: Live Video Player, Multi-Server Switch, Hard Reload Recovery & Episodes Drawer', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const guards = await attachGuards(page);

    // 7a. Open first Hero movie on Home via Watch Now
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    await page.getByTestId('section-hero').getByRole('button', { name: /Watch Now/i }).click();

    const playerRoot = page.getByTestId('velcine-player-root');
    await expect(playerRoot).toBeVisible();

    // Must NOT show Unavailable on default working server (Server 1)
    await expect(playerRoot.getByText(/Server 1 has no verified stream/i)).toHaveCount(0);

    const heroIframe = playerRoot.getByTestId('cinema-embed-iframe');
    await expect(heroIframe).toBeVisible({ timeout: 10000 });
    const heroIframeSrc = await heroIframe.getAttribute('src');
    expect(heroIframeSrc || '').toMatch(/\/movie\/\d+/);
    expect(heroIframeSrc || '').not.toContain('undefined');
    expect(heroIframeSrc || '').not.toContain('NaN');

    // Viewport bounds & reachable Fullscreen button
    const stage = page.getByTestId('player-stage');
    const stageRect = await stage.boundingBox();
    const viewport = page.viewportSize() || { width: 1280, height: 720 };
    expect(stageRect).not.toBeNull();
    expect(stageRect!.y + stageRect!.height <= viewport.height + 20).toBe(true);

    const fsBtn = page.getByTestId('player-fullscreen-btn');
    await expect(fsBtn).toBeVisible();
    await fsBtn.click();

    // Hard reload on the Hero's /watch/movie/<id> route MUST preserve the player & Server 1
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('cinema-embed-iframe')).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'watch-working.png'), fullPage: false });

    // 7b. Navigate directly to /watch/movie/tmdb_157336 (Interstellar) & test Server 1 -> Server 2 switch
    await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('velcine-player-root').getByText('Interstellar')).toBeVisible();
    const interSrc = await page.getByTestId('cinema-embed-iframe').getAttribute('src');
    expect(interSrc || '').toContain('/movie/157336');

    // Switch to Server 2 (Multi-Audio) -> resolves cleanly without page crash
    await page.getByRole('button', { name: /Server 2 \(Multi-Audio\)/i }).click();
    await page.waitForTimeout(3500);
    await expect(page.getByTestId('velcine-player-root')).toBeVisible();

    // Switch back to Server 1 -> iframe restores cleanly
    await page.getByRole('button', { name: /^Server 1$/i }).click();
    await expect(page.getByTestId('cinema-embed-iframe')).toBeVisible({ timeout: 10000 });

    // 7c. TV watch page -> Episodes drawer opens & lists clickable episodes
    await page.goto('/tv', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.getByTestId('section-hero').getByRole('button', { name: /Watch Now/i }).click();
    await expect(page.getByTestId('velcine-player-root')).toBeVisible();
    await page.getByTestId('velcine-player-root').getByRole('button', { name: /Episodes/i }).click();
    await expect(page.getByText(/S1\s*•\s*E1|Episode 1|EP 1/i).first()).toBeVisible({ timeout: 15000 });

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('8. Library Watchlist Deduplication & Continue Watching', async ({ page }) => {
    const guards = await attachGuards(page);

    // Ensure Hero movie is added once without duplication in /library
    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const wlBtn = page.getByTestId('section-hero').locator('button[title="Add to Watchlist"]').first();
    if (await wlBtn.isVisible()) {
      await wlBtn.click();
      await page.waitForTimeout(300);
    }

    await page.goto('/library', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    const titleCounts = await page.evaluate(() => {
      const titles = Array.from(document.querySelectorAll('h3')).map((h) => h.textContent?.trim() || '');
      const freq: Record<string, number> = {};
      for (const t of titles) {
        if (!t) continue;
        freq[t] = (freq[t] || 0) + 1;
      }
      return freq;
    });
    expect(Object.keys(titleCounts).length).toBeGreaterThanOrEqual(1);
    for (const [title, count] of Object.entries(titleCounts)) {
      expect(count, `Duplicate title "${title}" found in /library Watchlist`).toBe(1);
    }

    await page.getByRole('button', { name: /Continue Watching/i }).click();
    await expect(page.getByText(/%\s*Complete/i).first()).toBeVisible();
    await expect(page.getByText(/Interstellar/i).first()).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('9. Sync AI Drawer Overlay & Watch Party Lobby', async ({ page }) => {
    const guards = await attachGuards(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    await page.getByRole('button', { name: /Sync AI/i }).click();
    await expect(page.getByText(/Rainy Neo-Noir/i)).toBeVisible();
    await expect(page.getByTestId('section-hero')).toBeVisible(); // Does not blank page behind drawer

    await page.goto('/watch-party', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await expect(page.getByRole('heading', { name: /VelCine Watch Parties/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Join Existing Theater/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Spawn Theater/i })).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('10. White-Label Compliance Audit across User Views', async ({ page }) => {
    const guards = await attachGuards(page);

    for (const route of ['/', '/movies', '/tv', '/anime', '/watch/movie/tmdb_157336']) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1400);
      const bodyText = await page.evaluate(() => document.body.innerText);
      await assertNoLeaks(bodyText, `route ${route}`);
    }

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByTitle(/Search across all sources/i).click();
    await expect(page.getByTestId('search-dialog')).toBeVisible();
    await assertNoLeaks(await page.getByTestId('search-dialog').innerText(), 'search modal');

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('11. Catalog Sync Engine (>= 120 items), ZERO Cross-Rail Repeats (Home/Movies/TV/Anime), Playable Latest Release & /admin Sync UI', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    const guards = await attachGuards(page);

    // 1. Authenticate as bootstrapped Admin and force multi-source sync (>= 120 unique indexed items)
    const creds = loadEnvAdminCredentials();
    expect(creds.email, 'VELCINE_ADMIN_EMAIL must be configured in root .env').toBeTruthy();
    expect(creds.password, 'VELCINE_ADMIN_PASSWORD must be configured in root .env').toBeTruthy();

    const adminLoginResp = await request.post('http://127.0.0.1:8080/api/auth/login', {
      data: { email: creds.email, password: creds.password },
    });
    expect(adminLoginResp.status()).toBe(200);
    const adminAuth = await adminLoginResp.json();
    const adminToken = adminAuth.token as string;

    const syncResp = await request.post('http://127.0.0.1:8080/api/admin/catalog/sync', {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { force: true, sources: ['moviebox', 'tmdb', 'anilist'], pages: 3 },
      timeout: 60000,
    });
    expect(syncResp.status()).toBe(200);
    const syncData = await syncResp.json();
    expect(syncData.counts.total, 'Expected >= 120 unique indexed titles').toBeGreaterThanOrEqual(120);
    expect(syncData.counts.classics).toBeGreaterThanOrEqual(5);

    // 2. Assert ZERO duplicate movie titles across ANY two rails on Home, /movies, /tv, /anime
    for (const route of ['/', '/movies', '/tv', '/anime'] as const) {
      const apiPath =
        route === '/'
          ? '/api/catalog/home'
          : route === '/movies'
            ? '/api/catalog/movies'
            : route === '/tv'
              ? '/api/catalog/tv'
              : '/api/catalog/anime';
      const apiWait = page
        .waitForResponse((r) => r.url().includes(apiPath) && r.status() === 200, { timeout: 15000 })
        .catch(() => null);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await apiWait;
      await expect(page.locator('section h3').first()).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(600);

      const railAudit = await page.evaluate(() => {
        const railSections = Array.from(document.querySelectorAll('section')).filter((s) =>
          s.querySelector('h2')
        );
        const allSeen = new Map<string, string>();
        const overlaps: Array<{ title: string; railA: string; railB: string }> = [];
        const countsByRail: Array<{ rail: string; count: number }> = [];

        for (const sec of railSections) {
          const railName = sec.querySelector('h2')?.textContent?.trim() || 'Rail';
          const titles = Array.from(sec.querySelectorAll('h3'))
            .map((h) => h.textContent?.trim() || '')
            .filter(Boolean);
          countsByRail.push({ rail: railName, count: titles.length });

          for (const t of titles) {
            const norm = t.toLowerCase().trim();
            const prevRail = allSeen.get(norm);
            if (prevRail) {
              overlaps.push({ title: t, railA: prevRail, railB: railName });
            } else {
              allSeen.set(norm, railName);
            }
          }
        }
        return { overlaps, countsByRail, totalUnique: allSeen.size };
      });

      expect(railAudit.totalUnique, `Expected populated unique rails on ${route}`).toBeGreaterThanOrEqual(15);
      expect(railAudit.overlaps, `Cross-rail duplicates found on ${route}`).toEqual([]);

      if (route === '/') {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home.png'), fullPage: false });
      }
    }

    // 3. Assert Latest Releases holds released playable movies & clicking first item opens working player
    const latestHomeWait = page
      .waitForResponse((r) => r.url().includes('/api/catalog/home') && r.status() === 200, { timeout: 15000 })
      .catch(() => null);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await latestHomeWait;
    const latestCard = page.locator('section:has(h2:has-text("Latest Releases")) [data-testid="rail-card"]').first();
    await expect(latestCard).toBeVisible({ timeout: 15000 });
    await latestCard.click();
    await expect(page.getByRole('button', { name: /Back to Catalog/i })).toBeVisible({ timeout: 10000 });
    const watchBtn = page.getByRole('button', { name: /^Watch \(|Watch Now/i }).first();
    await expect(watchBtn).toBeVisible({ timeout: 10000 });
    await watchBtn.click();
    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cinema-embed-iframe')).toBeVisible({ timeout: 12000 });
    await expect(page.getByText(/has no verified stream/i)).toHaveCount(0);

    // 4. Verify unauthenticated /admin redirects to /admin/login, and logging in exposes Catalog Management
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('admin-login-page')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('admin-email-input').fill(creds.email);
    await page.getByTestId('admin-password-input').fill(creds.password);
    await page.getByTestId('admin-login-submit').click();
    await expect(page.getByTestId('admin-dashboard')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('admin-tab-catalog').click();
    await expect(page.getByText(/Catalog Sync Status/i)).toBeVisible();
    await expect(page.getByTestId('force-sync-catalog-btn')).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('12. Donghua & 4-Pillar Freshness + Strict Genre See More (/genre/movie/35-comedy & 28-action) + TMDB ID Gate + Switch Server', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    const guards = await attachGuards(page);

    // 1. Verify /api/catalog/home + Donghua + Action & Comedy Genre Rails on Home with zero cross-rail repeats
    const homeApiResp = await request.get('http://127.0.0.1:8080/api/catalog/home');
    expect(homeApiResp.status()).toBe(200);
    const homeJson = await homeApiResp.json();
    expect(Array.isArray(homeJson.donghua) && homeJson.donghua.length >= 1, 'Expected populated Latest Donghua on Home').toBe(true);
    expect(Array.isArray(homeJson.anime) && homeJson.anime.length >= 1, 'Expected populated Latest Anime on Home').toBe(true);
    expect(Array.isArray(homeJson.genres?.comedy) && homeJson.genres.comedy.length >= 1, 'Expected Comedy Movies rail on Home').toBe(true);
    expect(Array.isArray(homeJson.genres?.action) && homeJson.genres.action.length >= 1, 'Expected Action Movies rail on Home').toBe(true);

    // 2. Render Home and verify Latest Donghua, Latest Anime, Action Movies, Comedy Movies rails & posters
    const homeWait = page
      .waitForResponse((r) => r.url().includes('/api/catalog/home') && r.status() === 200, { timeout: 15000 })
      .catch(() => null);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await homeWait;
    await expect(page.locator('section:has(h2:has-text("Latest Donghua")) [data-testid="rail-card"]').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('section:has(h2:has-text("Comedy Movies")) [data-testid="rail-card"]').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('section:has(h2:has-text("Action Movies")) [data-testid="rail-card"]').first()).toBeVisible({ timeout: 15000 });

    // 3. Strict Comedy Movies "See More ->" (/genre/movie/35-comedy) + Load More pagination
    const comedySection = page.locator('section:has(h2:has-text("Comedy Movies"))');
    await comedySection.getByRole('button', { name: /See More/i }).click();
    await page.waitForURL(/\/genre\/movie\/35-comedy/, { timeout: 10000 });
    await expect(page.getByTestId('genre-card').first()).toBeVisible({ timeout: 15000 });

    const comedyAudit1 = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('[data-testid="genre-card"]'));
      return cards.map((c) => ({
        title: c.querySelector('h3')?.textContent?.trim() || '',
        mediaType: c.getAttribute('data-media-type') || '',
        genres: c.getAttribute('data-genres') || '',
      }));
    });
    expect(comedyAudit1.length).toBeGreaterThanOrEqual(8);
    for (const card of comedyAudit1) {
      expect(card.mediaType, `Expected Comedy card "${card.title}" to be movie`).toBe('movie');
      expect(card.genres.toLowerCase(), `Expected Comedy card "${card.title}" to include Comedy`).toContain('comedy');
    }

    const loadMoreBtn = page.getByRole('button', { name: /Load More Results/i });
    if (await loadMoreBtn.isVisible()) {
      await loadMoreBtn.click();
      await expect
        .poll(() => page.getByTestId('genre-card').count(), { timeout: 12000 })
        .toBeGreaterThan(comedyAudit1.length);
    }

    // 4. Strict Action Movies "See More ->" (/genre/movie/28-action)
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('section:has(h2:has-text("Action Movies")) [data-testid="rail-card"]').first()).toBeVisible({ timeout: 15000 });
    await page.locator('section:has(h2:has-text("Action Movies"))').getByRole('button', { name: /See More/i }).click();
    await page.waitForURL(/\/genre\/movie\/28-action/, { timeout: 10000 });
    await expect(page.getByTestId('genre-card').first()).toBeVisible({ timeout: 15000 });
    const actionAudit = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid="genre-card"]')).map((c) => ({
        title: c.querySelector('h3')?.textContent?.trim() || '',
        mediaType: c.getAttribute('data-media-type') || '',
        genres: c.getAttribute('data-genres') || '',
      }))
    );
    expect(actionAudit.length).toBeGreaterThanOrEqual(8);
    for (const card of actionAudit) {
      expect(card.mediaType).toBe('movie');
      expect(card.genres.toLowerCase()).toContain('action');
    }

    // 5. Verify /anime?origin=CN displays Donghua titles cleanly
    await page.goto('/anime?origin=CN', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Latest Donghua Releases/i })).toBeVisible({ timeout: 15000 });
    const donghuaOrigins = await page
      .locator('section:has(h2:has-text("Latest Donghua Releases")) [data-testid="rail-card"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-origin')));
    expect(donghuaOrigins.length).toBeGreaterThanOrEqual(1);
    for (const orig of donghuaOrigins) {
      expect(orig).toBe('CN');
    }

    // 6. Live TMDB / AniList Verification Gate across Movie, TV Series, Anime & Donghua
    const sampleMovie = homeJson.latestReleases.find((m: any) => m.mediaType === 'movie') || homeJson.trending[0];
    const sampleTv = homeJson.kdrama?.[0] || homeJson.latestReleases.find((m: any) => m.mediaType === 'tv');
    const sampleAnime = homeJson.anime.find((a: any) => a.externalIds?.anilist) || homeJson.anime[0];
    const sampleDonghua = homeJson.donghua.find((d: any) => d.externalIds?.anilist) || homeJson.donghua[0];

    for (const sample of [
      { item: sampleMovie, expectedType: 'movie' },
      ...(sampleTv ? [{ item: sampleTv, expectedType: 'tv' }] : []),
      { item: sampleAnime, expectedType: 'anime' },
      { item: sampleDonghua, expectedType: 'anime' },
    ]) {
      const verifyResp = await request.get(
        `http://127.0.0.1:8080/api/catalog/verify-playback-ids/${encodeURIComponent(sample.item.id)}?mediaType=${sample.expectedType}&title=${encodeURIComponent(sample.item.title)}&year=${sample.item.releaseYear}`
      );
      expect(verifyResp.status()).toBe(200);
      const vData = await verifyResp.json();
      expect(vData.verified, `Verification failed for "${sample.item.title}"`).toBe(true);
      expect(vData.titleMatched, `Title overlap failed for "${sample.item.title}"`).toBe(true);
      if (sample.expectedType === 'anime') {
        expect(vData.anilistId || vData.tmdbId).toMatch(/^\d+$/);
      } else {
        expect(vData.tmdbId).toMatch(/^\d+$/);
      }
    }

    // 7. /watch/... Viewport, Server Switcher ("Switch Server"), and Server 1 <-> Server 2 transitions
    await page.goto(`/watch/movie/${encodeURIComponent(sampleMovie.id)}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cinema-embed-iframe')).toBeVisible({ timeout: 12000 });

    const stageBox = await page.getByTestId('player-stage').boundingBox();
    const vp = page.viewportSize() || { width: 1280, height: 720 };
    expect(stageBox).not.toBeNull();
    expect(stageBox!.y + stageBox!.height <= vp.height + 20).toBe(true);

    const switchBtn = page.getByTestId('switch-server-btn');
    await expect(switchBtn).toBeVisible();
    await switchBtn.click();
    await page.waitForTimeout(2000);
    await expect(page.getByTestId('velcine-player-root')).toBeVisible();

    // Verify Server 1 can be clicked back cleanly without crash or 404/500
    await page.getByRole('button', { name: /Server 1/i }).first().click();
    await expect(page.getByTestId('cinema-embed-iframe')).toBeVisible({ timeout: 12000 });

    // Assert zero 404/500 & zero leaked internal terms
    await assertNoLeaks(await page.evaluate(() => document.body.innerText), 'watch switcher');
    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('13. Module 1: Multi-Audio Our Fault, Quality Selector & Zero Cinemeta 404s + Clean Server Bar', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    const guards = await attachGuards(page);
    const cinemeta404s: string[] = [];
    page.on('response', (r) => {
      if (r.url().includes('v3-cinemeta.strem.io') && r.status() === 404) {
        cinemeta404s.push(r.url());
      }
    });

    // Verify backend resolves Our Fault (with originalTitle Culpa Nuestra) cleanly with dubs
    const resolveResp = await request.post('http://127.0.0.1:8080/api/providers/resolve', {
      data: {
        mediaType: 'movie',
        title: 'Our Fault',
        originalTitle: 'Culpa Nuestra',
        year: 2025,
        tmdbId: '1156594',
      },
      timeout: 30_000,
    });
    expect(resolveResp.status()).toBe(200);
    const resolveJson = await resolveResp.json();
    const s2 = (resolveJson.servers || []).find((s: any) => s.id === 'moviebox-rust');
    expect(s2?.available, `Expected Server 2 available for Our Fault, got reason=${s2?.reason}`).toBe(true);
    expect((s2?.availableDubs || []).length).toBeGreaterThanOrEqual(2);

    // Open Interstellar player & assert Audio / Quality controls + hidden unconfigured Server 3/4
    await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /^Server 1$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Server 2 \(Multi-Audio\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Server 3/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Server 4|Direct Stream/i })).toHaveCount(0);

    const audioSelect = page.getByTestId('player-audio-select');
    const qualitySelect = page.getByTestId('player-quality-select');
    await expect(audioSelect).toBeVisible();
    await expect(qualitySelect).toBeVisible();
    await qualitySelect.selectOption('720p');
    await expect(qualitySelect).toHaveValue('720p');

    expect(cinemeta404s).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('14. Module 2: Sync AI Drawer Redesign (Single-Line Header, BYOK Sheet, Viewport Composer)', async ({
    page,
  }) => {
    const guards = await attachGuards(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Sync AI/i }).click();

    const header = page.getByTestId('sync-drawer-header');
    await expect(header).toBeVisible();
    const headerBox = await header.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(headerBox!.height).toBeLessThanOrEqual(64);

    // Open inline BYOK & Model Settings Sheet
    await page.getByTestId('sync-byok-toggle').click();
    const sheet = page.getByTestId('sync-byok-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Gemini', exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Groq', exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'OpenAI', exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'OpenRouter', exact: true })).toBeVisible();

    const vp = page.viewportSize() || { width: 1280, height: 720 };
    const sendBox = await page.getByTestId('sync-send-btn').boundingBox();
    const micBox = await page.getByTestId('sync-mic-btn').boundingBox();
    expect(sendBox && sendBox.y + sendBox.height <= vp.height + 2).toBe(true);
    expect(micBox && micBox.y + micBox.height <= vp.height + 2).toBe(true);

    await page.getByRole('button', { name: /Close Sync AI/i }).click();
    await expect(page.getByTestId('sync-chat-drawer')).toHaveCount(0);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('15. Module 3: Multi-Column Footer (Zero Admin Link), Hidden in Watch, & All 6 Legal Pages + DMCA Form', async ({
    page,
  }) => {
    const guards = await attachGuards(page);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const footer = page.getByTestId('velcine-footer');
    await expect(footer).toBeVisible();
    const footerText = await footer.innerText();
    expect(footerText).not.toContain('Admin Console');
    expect(footerText).not.toContain('Admin & Engine');

    for (const route of ['/about', '/dmca', '/privacy', '/terms', '/contact', '/faq']) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
    }

    // Submit real DMCA takedown notice on /dmca
    await page.goto('/dmca', { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('legal@studio.example').fill('playwright-dmca@example.com');
    await page.getByPlaceholder('Title and URL of disputed link').fill('Playwright E2E DMCA Verification');
    await page
      .getByPlaceholder(/Describe the copyrighted material/i)
      .fill('Automated end-to-end compliance verification submission.');
    await page.locator('input[type="checkbox"]').check();
    await page.getByRole('button', { name: /Submit DMCA Notice/i }).click();
    await expect(page.getByTestId('dmca-success-banner')).toBeVisible({ timeout: 10000 });

    // Confirm Footer is cleanly hidden on /watch/...
    await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('velcine-player-root')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('velcine-footer')).toHaveCount(0);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('16. Module 4: Remove Admin from Public UI + User Sign Up, Sign Out, Sign In & RBAC 403 Block', async ({
    page,
    request,
  }) => {
    const guards = await attachGuards(page);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Profile and Settings Menu/i }).click();
    const dropdown = page.getByTestId('profile-dropdown-menu');
    await expect(dropdown).toBeVisible();
    expect(await dropdown.innerText()).not.toContain('Admin & Engine');

    // Register a fresh member via /signup
    const testEmail = `member_${Date.now()}@velcine.test`;
    const testPass = 'MemberPass2026!';
    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('auth-email-input').fill(testEmail);
    await page.getByTestId('auth-password-input').fill(testPass);
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByTestId('section-hero')).toBeVisible({ timeout: 10000 });

    // Sign out from VC dropdown and sign back in via /login
    await page.getByRole('button', { name: /Profile and Settings Menu/i }).click();
    await expect(page.getByTestId('profile-dropdown-menu')).toContainText(testEmail);
    await page.getByRole('button', { name: /Sign Out/i }).click();

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('auth-email-input').fill(testEmail);
    await page.getByTestId('auth-password-input').fill(testPass);
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByTestId('section-hero')).toBeVisible({ timeout: 10000 });

    // Verify regular member gets 403 on /api/admin/analytics and /admin redirects to /admin/login
    const userToken = await page.evaluate(() => localStorage.getItem('velcine_auth_token') || '');
    expect(userToken.length).toBeGreaterThan(10);
    const forbiddenResp = await request.get('http://127.0.0.1:8080/api/admin/analytics', {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    expect(forbiddenResp.status()).toBe(403);

    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('admin-login-page')).toBeVisible({ timeout: 10000 });

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('17. Module 5: Admin Login (/admin/login), Live Traffic Counts, Reports Inbox & Live Announcement Banner', async ({
    page,
    request,
  }) => {
    const guards = await attachGuards(page);
    const creds = loadEnvAdminCredentials();

    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('admin-email-input').fill(creds.email);
    await page.getByTestId('admin-password-input').fill(creds.password);
    await page.getByTestId('admin-login-submit').click();

    await expect(page.getByTestId('admin-dashboard')).toBeVisible({ timeout: 10000 });

    // Verify live first-party analytics telemetry > 0
    const viewsText = await page.getByTestId('stat-page-views').innerText();
    const numericViews = parseInt(viewsText.replace(/[^0-9]/g, ''), 10);
    expect(numericViews).toBeGreaterThan(0);

    // Verify DMCA report from Test 15 appears in DMCA & Reports Inbox
    await page.getByTestId('admin-tab-reports').click();
    await expect(page.getByTestId('admin-reports-list')).toContainText('Playwright E2E DMCA Verification');

    // Toggle Live Announcement Banner -> verify on Home -> disable cleanly
    await page.getByTestId('admin-tab-settings').click();
    await page.getByTestId('toggle-announcement-banner').check();
    await page.getByTestId('announcement-text-input').fill('VelCine Live System Check Active');
    await page.getByTestId('save-site-settings-btn').click();

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('site-announcement-banner')).toContainText('VelCine Live System Check Active', {
      timeout: 10000,
    });

    // Restore announcement banner cleanly via Admin API
    const adminToken = await page.evaluate(() => localStorage.getItem('velcine_auth_token') || '');
    await request.patch('http://127.0.0.1:8080/api/admin/settings', {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { announcementEnabled: false, announcementText: '' },
    });

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('18. Task C: Highlights & Airing This Week Zero-Overlap + Universal Ambient Trailers + Official Watch Links', async ({
    page,
    request,
  }) => {
    const guards = await attachGuards(page);

    const [homeResp, hlResp] = await Promise.all([
      request.get('http://127.0.0.1:8080/api/catalog/home'),
      request.get('http://127.0.0.1:8080/api/catalog/highlights'),
    ]);
    expect(homeResp.status()).toBe(200);
    expect(hlResp.status()).toBe(200);
    const hlData = await hlResp.json();
    expect(Array.isArray(hlData.highlights)).toBe(true);
    expect(Array.isArray(hlData.airingThisWeek)).toBe(true);
    expect(Array.isArray(hlData.thisYear)).toBe(true);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // Hero ambient trailer corner controls
    const heroPlayBtn = page.getByTestId('hero-trailer-play-btn');
    const heroMuteBtn = page.getByTestId('hero-trailer-mute-btn');
    await expect(heroPlayBtn).toBeVisible();
    await expect(heroMuteBtn).toBeVisible();
    await heroMuteBtn.click();
    await heroPlayBtn.click();

    // Open known TMDB detail page (/movie/tmdb_157336 Interstellar) -> check corner controls & official watch links
    await page.goto('/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('detail-trailer-play-btn')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('detail-trailer-mute-btn')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('official-watch-strip')).toBeVisible({ timeout: 10000 });

    // Footer legal attributions
    const footerText = await page.getByTestId('velcine-footer').innerText();
    expect(footerText).toContain('TVMaze');
    expect(footerText).toContain('JustWatch');

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('19. Streamlined Navbar, Anime/Donghua Sub-Tabs, Library Collections & /live Broadcasts', async ({
    page,
    request,
  }) => {
    const guards = await attachGuards(page);

    // Confirm streamlined header removes standalone Donghua, Collections & Online pill
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('nav-tab-donghua')).toHaveCount(0);
    await expect(page.getByTestId('nav-tab-collections')).toHaveCount(0);
    await expect(page.locator('header')).not.toContainText('Online');

    // Navigate via /anime -> switch to Donghua filter inside Anime tab
    await page.getByTestId('nav-tab-anime').click();
    await expect(page.getByTestId('anime-origin-filters')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('anime-origin-filters').getByRole('button', { name: 'Donghua', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Latest Donghua Releases/i })).toBeVisible({ timeout: 10000 });

    // Confirm /donghua alias route still works directly
    await page.goto('/donghua', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('donghua-page')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(1200);
    const donghuaCards = await page.getByTestId('donghua-page').getByTestId('rail-card').count();
    expect(donghuaCards).toBeGreaterThanOrEqual(4);
    await assertNoLeaks(await page.locator('body').innerText(), '/donghua');

    // Confirm Collections tab works cleanly inside /library
    await page.getByTestId('nav-tab-library').click();
    await expect(page.getByTestId('library-tab-collections')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('library-tab-collections').click();
    await expect(page.getByTestId('library-collections-panel')).toBeVisible({ timeout: 10000 });

    // Verify /live shows India channels without hiding blocked streams & hides unconfigured EPG (Option 2A)
    const liveEpgResp = await request.get('http://127.0.0.1:8080/api/live/epg');
    expect(liveEpgResp.status()).toBe(200);
    const liveEpgJson = await liveEpgResp.json();
    expect(liveEpgJson.configured).toBe(false);

    await page.getByTestId('nav-tab-live').click();
    await expect(page.getByTestId('live-tv-page')).toBeVisible({ timeout: 10000 });
    expect(page.url()).toContain('/live');
    await page.waitForTimeout(1200);
    const channelCards = await page.getByTestId('live-channel-card').count();
    expect(channelCards).toBeGreaterThan(0);
    await expect(page.getByTestId('live-epg-strip')).toHaveCount(0);

    // Click first Live TV channel -> viewer renders cleanly without Watch Party sync
    await page.getByTestId('live-channel-card').first().click();
    await expect(page.getByTestId('live-tv-page')).toContainText('LIVE');
    await assertNoLeaks(await page.locator('body').innerText(), '/live');

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('20. Task C: Admin Live TV & Legal Sources Tab + Jikan Toggle', async ({ page }) => {
    const guards = await attachGuards(page);
    const creds = loadEnvAdminCredentials();

    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('admin-email-input').fill(creds.email);
    await page.getByTestId('admin-password-input').fill(creds.password);
    await page.getByTestId('admin-login-submit').click();

    await expect(page.getByTestId('admin-dashboard')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('admin-tab-sources').click();
    await expect(page.getByTestId('admin-sources-panel')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('refresh-live-tv-btn')).toBeVisible();
    await expect(page.getByTestId('admin-epg-url-input')).toBeVisible();

    const jikanBtn = page.getByTestId('toggle-jikan-source');
    await expect(jikanBtn).toBeVisible();
    await jikanBtn.click();
    await expect(page.getByTestId('admin-sources-panel')).toContainText(/Updated source "jikan"/i, {
      timeout: 10000,
    });
    // Restore Jikan Enabled cleanly
    await jikanBtn.click();
    await expect(page.getByTestId('admin-sources-panel')).toContainText(/Enabled/i, {
      timeout: 10000,
    });

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('21. Clean Paused Trailers (No Ghost Controls), Ambient Hover Wash & Floating Animated Sync AI', async ({
    page,
  }) => {
    const guards = await attachGuards(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);

    // Verify ambient poster color wash renders cleanly and responds on card hover
    const wash = page.getByTestId('ambient-color-wash');
    await expect(wash).toBeAttached();
    const initialRgb = await wash.getAttribute('data-ambient-rgb');
    expect(initialRgb).toMatch(/^\d+,\d+,\d+$/);

    const railCards = page.getByTestId('rail-card');
    if ((await railCards.count()) > 3) {
      await railCards.nth(2).hover();
      await page.waitForTimeout(300);
      const afterRgb = await wash.getAttribute('data-ambient-rgb');
      expect(afterRgb).toMatch(/^\d+,\d+,\d+$/);
    }

    // Pause Hero trailer -> iframe wrapper MUST stay hidden at opacity 0 (zero pause overlay bleed)
    const backdropEl = page.getByTestId('ambient-trailer-backdrop').first();
    await expect(backdropEl).toBeAttached();
    await page.getByTestId('hero-trailer-play-btn').click();
    await page.waitForTimeout(250);
    expect(await backdropEl.getAttribute('data-trailer-active')).toBe('false');
    const videoLayer = backdropEl.getByTestId('ambient-trailer-video-layer');
    if ((await videoLayer.count()) > 0) {
      const opacity = await videoLayer.evaluate((el) => getComputedStyle(el).opacity);
      expect(Number(opacity)).toBe(0);
    }

    // Scroll back to top so smart scroll-aware header returns cleanly, then open Floating Animated Sync AI Drawer
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(350);
    await page.getByRole('button', { name: /Sync AI/i }).click();
    const drawer = page.getByTestId('sync-chat-drawer');
    await expect(drawer).toBeVisible({ timeout: 5000 });
    const drawerStyle = await drawer.evaluate((el) => {
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return { radius: parseFloat(cs.borderRadius), top: rect.top };
    });
    expect(drawerStyle.radius).toBeGreaterThanOrEqual(16);
    expect(drawerStyle.top).toBeGreaterThan(0);

    const composer = page.getByTestId('sync-composer-input');
    await expect(composer).toBeVisible();
    const compBox = await composer.boundingBox();
    expect(compBox?.height || 0).toBeGreaterThanOrEqual(44);
    await composer.fill('Find a cerebral thriller');
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });

  test('22. Strict Filtered More Like This, Interactive /movie-map Recentering & /blend Preset Results', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const guards = await attachGuards(page);

    // 1. Strict More Like This on /movie/tmdb_157336 (Interstellar -> only Sci-Fi/Adventure/Drama movies, not self)
    await page.goto('/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('more-like-this-section')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('similar-media-card').first()).toBeVisible({ timeout: 15000 });
    const simCards = await page.getByTestId('similar-media-card').evaluateAll((els) =>
      els.map((el) => ({
        mediaType: el.getAttribute('data-media-type') || '',
        title: el.querySelector('p')?.textContent?.trim() || '',
      }))
    );
    expect(simCards.length).toBeGreaterThanOrEqual(2);
    for (const c of simCards) {
      expect(c.mediaType).toBe('movie');
      expect(c.title).not.toBe('Interstellar');
    }

    // 2. Click "Map It" -> /movie-map loads centered poster & orbit nodes -> clicking node recenters
    await page.getByTestId('detail-map-it-btn').click();
    await expect(page.getByTestId('movie-map-page')).toBeVisible({ timeout: 10000 });
    expect(page.url()).toContain('/movie-map');
    const centerTitleBefore = await page.getByTestId('movie-map-center-title').innerText();
    expect(centerTitleBefore).toContain('Interstellar');
    await expect(page.getByTestId('movie-map-node').first()).toBeVisible({ timeout: 15000 });
    await page.getByTestId('map-toggle-motion-btn').click();
    const frontNodeIdx = await page.getByTestId('movie-map-node').evaluateAll((els) => {
      let bestIdx = 0;
      let bestZ = -Infinity;
      els.forEach((el, idx) => {
        const z = parseFloat(getComputedStyle(el).zIndex || '0') || 0;
        if (z > bestZ) {
          bestZ = z;
          bestIdx = idx;
        }
      });
      return bestIdx;
    });
    const chosenNode = page.getByTestId('movie-map-node').nth(frontNodeIdx);
    const firstNodeTitle = await chosenNode.getAttribute('data-node-title');
    await chosenNode.click();
    await page.waitForTimeout(800);
    if (firstNodeTitle) {
      await expect(page.getByTestId('movie-map-center-title')).toContainText(firstNodeTitle);
    }

    // 3. Scroll to top to restore smart navbar, then navigate Browse -> Blend -> trigger preset pair -> blended results
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(350);
    await page.getByTestId('navbar-browse-btn').click();
    await page.getByRole('button', { name: /^Blend$/i }).click();
    await expect(page.getByTestId('blend-page')).toBeVisible({ timeout: 10000 });
    expect(page.url()).toContain('/blend');
    await page.getByTestId('blend-preset-btn').first().click();
    await expect(page.getByTestId('blend-result-card').first()).toBeVisible({ timeout: 20000 });
    const blendText = await page.getByTestId('blend-results-grid').innerText();
    expect(blendText).toContain('Matches');

    expect(guards.pageErrors).toEqual([]);
    expect(guards.apiFailures).toEqual([]);
  });
});
