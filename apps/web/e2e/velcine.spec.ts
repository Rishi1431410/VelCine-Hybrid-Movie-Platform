import { test, expect } from '@playwright/test';

const LEAKED_TERMS = [
  'Rivo',
  'MovieBox',
  'CineLite',
  'Stremio',
  '4KHDHub',
  'Dramachi',
  'WebDexieAdapter',
  'HTTP 206',
];

async function assertNoLeaks(text: string, contextLabel: string) {
  for (const term of LEAKED_TERMS) {
    expect(text, `Leaked internal term "${term}" found in ${contextLabel}`).not.toContain(term);
  }
}

test.describe('VelCine Production Browser Verification', () => {
  test('1-4. Zero API 404s, TMDB/AniList artwork loaded, Section Heroes, and White-Label audit across all routes', async ({
    page,
  }) => {
    const failedApiResponses: Array<{ url: string; status: number }> = [];
    const failedMetahubRequests: string[] = [];

    page.on('response', (resp) => {
      const url = resp.url();
      const status = resp.status();
      if (url.includes('/api/') && (status === 404 || status >= 500)) {
        failedApiResponses.push({ url, status });
      }
      if (url.includes('images.metahub.space') && status >= 400) {
        failedMetahubRequests.push(url);
      }
    });

    const routes = [
      '/',
      '/movies',
      '/tv',
      '/anime',
      '/trending',
      '/collections',
      '/compare',
      '/people',
      '/playlists',
      '/search',
      '/download',
      '/genre/movie/878-science-fiction',
      '/explore',
      '/library',
    ];

    for (const route of routes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1400);

      if (route === '/' || route === '/movies' || route === '/tv' || route === '/anime') {
        const hero = page.getByTestId('section-hero');
        await expect(hero, `SectionHero missing on ${route}`).toBeVisible();
        const box = await hero.boundingBox();
        expect(box?.height || 0, `Hero height too small on ${route}`).toBeGreaterThanOrEqual(350);
      }

      // Check rendered non-hidden images load cleanly when present
      const brokenImgs = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img')).filter((img) => !img.classList.contains('sr-only'));
        return imgs
          .slice(0, 12)
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.src);
      });
      expect(brokenImgs, `Broken images on ${route}`).toEqual([]);

      const bodyText = await page.evaluate(() => document.body.innerText);
      await assertNoLeaks(bodyText, `route ${route}`);
    }

    expect(failedApiResponses, 'Unexpected /api/* 404/500 responses').toEqual([]);
    expect(failedMetahubRequests, 'Failed Metahub image requests').toEqual([]);
  });

  test('5. Search modal opens cleanly and closes via X button, Escape key, and backdrop click', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await page.getByTitle(/Search across all sources/i).click();
    await expect(page.getByTestId('search-dialog')).toBeVisible();

    const searchText = await page.evaluate(() => document.body.innerText);
    await assertNoLeaks(searchText, 'search modal');

    await page.getByTestId('search-close-btn').click();
    await expect(page.getByTestId('search-dialog')).toBeHidden();

    await page.getByTitle(/Search across all sources/i).click();
    await expect(page.getByTestId('search-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('search-dialog')).toBeHidden();

    await page.getByTitle(/Search across all sources/i).click();
    await expect(page.getByTestId('search-dialog')).toBeVisible();
    await page.getByTestId('search-backdrop').click({ position: { x: 10, y: 10 } });
    await expect(page.getByTestId('search-dialog')).toBeHidden();
  });

  test('6. Video player fits 100% inside viewport with reachable Fullscreen button and zero leaks', async ({
    page,
  }) => {
    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);

    const watchNow = page.getByTestId('section-hero').getByRole('button', { name: /Watch Now/i });
    await expect(watchNow).toBeVisible();
    await watchNow.click();

    const playerRoot = page.getByTestId('velcine-player-root');
    await expect(playerRoot).toBeVisible();

    const playerText = await playerRoot.innerText();
    await assertNoLeaks(playerText, 'player overlay');

    const fsBtn = page.getByTestId('player-fullscreen-btn');
    await expect(fsBtn).toBeVisible();
    await fsBtn.click();

    const stage = page.getByTestId('player-stage');
    const stageRect = await stage.boundingBox();
    const viewport = page.viewportSize() || { width: 1280, height: 720 };
    expect(stageRect).not.toBeNull();
    expect(stageRect!.y + stageRect!.height <= viewport.height + 2).toBe(true);
  });

  test('7. Discovery Flows: See All navigation, Compare matrix, Detail Crew click -> /person/:id, TV/Anime episodes, Sync AI drawer', async ({
    page,
  }) => {
    // Home "See All" navigation on Sci-Fi rail -> /genre/movie/878-science-fiction or /trending
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: /See All/i }).last().click();
    await page.waitForTimeout(1000);
    expect(page.url()).toMatch(/\/genre\/|\/trending|\/explore/);

    // Compare matrix renders >= 2 titles cleanly without horizontal document overflow
    await page.goto('/compare', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await expect(page.getByRole('heading', { name: /Compare Titles/i })).toBeVisible();
    await expect(page.locator('table')).toBeVisible();
    const docOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(docOverflow).toBe(false);

    // Clicking a cast member on a Movie Detail page opens /person/:id filmography
    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.getByTestId('section-hero').getByRole('button', { name: /More Info/i }).click();
    await expect(page.getByRole('heading', { name: /Crew & Cast/i })).toBeVisible({ timeout: 15000 });
    const firstCastBtn = page.locator('section:has-text("Crew & Cast") button').first();
    await firstCastBtn.click();
    await expect(page.getByRole('heading', { name: /Filmography/i })).toBeVisible({ timeout: 15000 });
    expect(page.url()).toContain('/person/');

    // Sync AI drawer still opens cleanly
    await page.getByRole('button', { name: /Sync AI/i }).click();
    await expect(page.getByText(/Sync/i).first()).toBeVisible();

    // TV Season Selector & Anime Episodes check
    await page.goto('/tv', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);
    await page.getByTestId('section-hero').getByRole('button', { name: /More Info/i }).click();
    await expect(page.getByText(/Seasons & Episodes/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Season 1/i })).toBeVisible();

    await page.goto('/anime', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);
    await page.getByTestId('section-hero').getByRole('button', { name: /More Info/i }).click();
    await expect(page.getByRole('heading', { name: 'Episodes' })).toBeVisible();
    await expect(page.getByText(/^EP 1$/).first()).toBeVisible();
  });
});
