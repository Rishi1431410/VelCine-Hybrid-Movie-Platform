import { test, expect } from '@playwright/test';

test.describe('VelCine Universal TV Mode (?tv=1) & Netflix-Style VC Splash (?splash=1)', () => {
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });
  });

  test('renders Netflix-style VC splash screen on ?splash=1 and transitions cleanly into Home', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (text.includes('postMessage') || text.includes('Uncaught') || text.includes('TypeError')) {
          consoleErrors.push(text);
        }
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?splash=1', { waitUntil: 'domcontentloaded' });

    const splash = page.getByTestId('velcine-splash-intro');
    await expect(splash).toBeVisible({ timeout: 5000 });
    await expect(splash.getByLabel('VC')).toBeVisible();
    await expect(splash.getByText('VELCINE', { exact: false })).toBeVisible();

    // Wait cleanly for automatic fade-out into Home hero
    await expect(splash).toBeHidden({ timeout: 6000 });
    await expect(page.getByTestId('section-hero')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('activates 10-foot TV UI on ?tv=1 at 1920x1080 and navigates with real ArrowRight / ArrowDown / Enter D-pad keys', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (text.includes('postMessage') || text.includes('Uncaught') || text.includes('TypeError')) {
          consoleErrors.push(text);
        }
      }
    });

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/?tv=1', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);

    // 1. Confirms TV device attribute & 10-foot TV sidebar visible while phone nav stays hidden
    const dataDevice = await page.evaluate(() => document.documentElement.getAttribute('data-device'));
    expect(dataDevice).toBe('tv');
    await expect(page.getByTestId('tv-sidebar-rail')).toBeVisible();
    await expect(page.getByTestId('mobile-bottom-nav')).toBeHidden();

    // 2. Auto-initial focus exists and responds to ArrowRight / ArrowDown spatial navigation
    const initialFocusedTag = await page.evaluate(() => document.activeElement?.tagName || '');
    expect(['BUTTON', 'A', 'DIV']).toContain(initialFocusedTag);

    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(150);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);

    const focusedAttrCount = await page.evaluate(() => document.querySelectorAll('[data-tv-focused="true"]').length);
    expect(focusedAttrCount).toBeGreaterThanOrEqual(1);

    // 3. Navigate via TV Sidebar Live TV button cleanly
    await page.getByTestId('tv-nav-live').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('live-tv-page')).toBeVisible({ timeout: 8000 });

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
