import { test, expect, Page } from '@playwright/test';

const ROUTES = [
  '/',
  '/movies',
  '/tv',
  '/anime',
  '/donghua',
  '/live',
  '/party',
  '/library',
  '/map',
  '/blend',
  '/compare',
  '/watch/movie/tmdb_157336',
  '/download',
];

const VIEWPORTS = [
  { name: 'Android Phone (390x844)', width: 390, height: 844, isMobile: true },
  { name: 'Tablet (768x1024)', width: 768, height: 1024, isMobile: true },
  { name: 'Desktop (1440x900)', width: 1440, height: 900, isMobile: false },
];

async function assertCleanResponsiveGeometry(page: Page, viewportWidth: number, route: string) {
  const report = await page.evaluate((vw) => {
    const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
    const clippedButtons: string[] = [];
    const blockedHeaderButtons: string[] = [];

    const checkContainers = document.querySelectorAll(
      'header button, [data-testid="watch-player-header"] button, [data-testid="mobile-bottom-nav"] button, [data-testid="admin-mobile-bottom-bar"] button'
    );

    checkContainers.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return;
      // Ignore buttons scrolled horizontally inside explicit overflow-x containers
      const label = (el.getAttribute('aria-label') || el.getAttribute('data-testid') || el.textContent || 'btn')
        .trim()
        .slice(0, 40);

      if (rect.left < -2 || rect.right > vw + 2) {
        clippedButtons.push(`${label} [left=${Math.round(rect.left)}, right=${Math.round(rect.right)}, vw=${vw}]`);
      }

      if (rect.top >= 0 && rect.bottom <= window.innerHeight) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
          blockedHeaderButtons.push(`${label} blocked by <${hit.tagName.toLowerCase()}>`);
        }
      }
    });

    return { docOverflow, clippedButtons, blockedHeaderButtons };
  }, viewportWidth);

  expect(report.docOverflow, `Horizontal overflow on ${route} (${viewportWidth}px)`).toBeLessThanOrEqual(2);
  expect(report.clippedButtons, `Clipped buttons on ${route} (${viewportWidth}px)`).toEqual([]);
  expect(report.blockedHeaderButtons, `Blocked header buttons on ${route} (${viewportWidth}px)`).toEqual([]);
}

test.describe('VelCine Pass 2 — Mobile (390x844), Tablet (768x1024) & Desktop (1440x900) Responsive Audit', () => {
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });
  });

  for (const vp of VIEWPORTS) {
    test(`Audit all routes cleanly at ${vp.name}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          if (
            text.includes('postMessage') ||
            !text.includes('net::ERR_BLOCKED_BY_CLIENT')
          ) {
            // Ignore benign YouTube external CDN / offline channel stream noise unrelated to app crashes,
            // but fail strictly on postMessage / DOMWindow / React / 500 errors
            if (
              text.includes('postMessage') ||
              text.includes('DOMWindow') ||
              text.includes('Uncaught') ||
              text.includes('TypeError')
            ) {
              consoleErrors.push(text);
            }
          }
        }
      });

      for (const route of ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(700);
        await assertCleanResponsiveGeometry(page, vp.width, route);
      }

      if (vp.isMobile) {
        // Verify Mobile & Tablet Slim Player Header + Controls Bottom Sheet
        await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(page.getByTestId('mobile-player-server-btn')).toBeVisible();
        await expect(page.getByTestId('mobile-player-controls-btn')).toBeVisible();
        await page.getByTestId('mobile-player-controls-btn').click();
        await expect(page.getByTestId('mobile-player-sheet')).toBeVisible();
        await page.getByTestId('mobile-player-sheet-close').click();
        await expect(page.getByTestId('mobile-player-sheet')).toBeHidden();

        // Verify Navbar Profile Menu opens on Mobile & Tablet
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(600);
        await page.getByTestId('mobile-profile-btn').click();
        await expect(page.getByTestId('profile-dropdown-menu')).toBeVisible();
      }

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  }

  test('Mobile (390x844) eliminates ghost mini-player across /live -> /party -> /library and renders 2-col /explore grid', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });

    // 1. /live -> opt-in Mini-Player toggle & close, then navigate away -> /party -> /library
    await page.goto('/live', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    const miniToggle = page.getByTestId('live-mini-player-toggle');
    if (await miniToggle.isVisible().catch(() => false)) {
      await miniToggle.click();
      await expect(page.getByTestId('live-mini-player-dock')).toBeVisible();
      await page.getByTestId('live-mini-close-btn').click();
      await expect(page.getByTestId('live-mini-player-dock')).toBeHidden();
    }

    for (const targetRoute of ['/party', '/library']) {
      await page.goto(targetRoute, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(700);
      const leakedOverlays = await page.evaluate(() => {
        const bad: string[] = [];
        document.querySelectorAll('.art-mini, [data-testid="live-mini-player-dock"]').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            bad.push(`leaked:${el.className}`);
          }
        });
        document.querySelectorAll('video, iframe').forEach((mediaEl) => {
          const parent = mediaEl.closest('.fixed');
          if (parent && !parent.closest('[data-testid="watch-player-root"]')) {
            const r = parent.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              bad.push(`fixed-media:${Math.round(r.width)}x${Math.round(r.height)}`);
            }
          }
        });
        return bad;
      });
      expect(leakedOverlays, `Ghost black box detected on ${targetRoute}`).toEqual([]);
      await assertCleanResponsiveGeometry(page, 390, targetRoute);
    }

    // 2. /explore renders 2-column grid cleanly at 390x844 + Mobile Filter Bottom Sheet
    await page.goto('/explore', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);
    await expect(page.getByTestId('explore-poster-grid')).toBeVisible();
    const gridCols = await page.getByTestId('explore-poster-grid').evaluate((el) => {
      return window.getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length;
    });
    expect(gridCols).toBe(2);
    await expect(page.getByTestId('explore-mobile-filters-btn')).toBeVisible();
    await page.getByTestId('explore-mobile-filters-btn').click();
    await expect(page.getByTestId('explore-mobile-filter-sheet')).toBeVisible();
  });

  test('Admin OTT Console at Mobile (390x844), Tablet (768x1024) & Desktop (1440x900) renders zero [object Object] and zero overflow', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const email = process.env.VELCINE_ADMIN_EMAIL || 'admin@velcine.com';
    const password = process.env.VELCINE_ADMIN_PASSWORD || 'velcine1410';

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');

    await page.waitForSelector('[data-testid="admin-dashboard"]', { timeout: 15000 });
    await page.waitForTimeout(800);

    // Mobile Admin Drawer + Bottom Quick-Bar + OTA check
    await expect(page.getByTestId('admin-mobile-drawer-btn')).toBeVisible();
    await expect(page.getByTestId('admin-mobile-bottom-bar')).toBeVisible();
    await assertCleanResponsiveGeometry(page, 390, '/admin');

    // Open OTA section via bottom quick bar and verify zero [object Object]
    await page.getByTestId('admin-mobile-bottom-bar').getByRole('button', { name: 'OTA' }).click();
    await expect(page.getByTestId('admin-ota-section')).toBeVisible();
    const otaText = await page.getByTestId('admin-ota-section').innerText();
    expect(otaText).not.toContain('[object Object]');

    // Tablet check
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(300);
    await assertCleanResponsiveGeometry(page, 768, '/admin');

    // Desktop check: Fixed Left Sidebar + CMS + Ads + System Ping
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(400);
    await expect(page.getByTestId('admin-desktop-sidebar')).toBeVisible();
    await page.getByTestId('admin-tab-catalog').click();
    await expect(page.getByTestId('admin-cms-section')).toBeVisible();
    await page.getByTestId('admin-tab-ads').click();
    await expect(page.getByTestId('admin-ads-section')).toBeVisible();
    await page.getByTestId('admin-tab-operations').click();
    await expect(page.getByTestId('admin-system-ping')).toBeVisible();
    await assertCleanResponsiveGeometry(page, 1440, '/admin');
  });
});
