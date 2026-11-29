import { test, expect } from '@playwright/test';

test.describe('VelCine Welcome Tour & Multi-Theme System E2E', () => {
  test('1. First-Time User Spotlight Tour Lifecycle (5 Steps & Finish)', async ({ page }) => {
    // Navigate with clean storage to simulate brand new user
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Wait for tour dialog to auto-open
    const tour = page.locator('[data-testid="welcome-guide-tour"]');
    await expect(tour).toBeVisible({ timeout: 5000 });

    // Step 1: Search
    const counter = page.locator('[data-testid="tour-step-counter"]');
    await expect(counter).toHaveText('1 / 5');

    // Click Next -> Step 2: Sync AI
    const nextBtn = page.locator('[data-testid="tour-next-btn"]');
    await nextBtn.click();
    await expect(counter).toHaveText('2 / 5');

    // Click Next -> Step 3: Catalog & Live TV
    await nextBtn.click();
    await expect(counter).toHaveText('3 / 5');

    // Click Next -> Step 4: Watch Party & Library
    await nextBtn.click();
    await expect(counter).toHaveText('4 / 5');

    // Click Next -> Step 5: Themes & Server Bridge
    await nextBtn.click();
    await expect(counter).toHaveText('5 / 5');

    // Click Finish button
    const finishBtn = page.locator('[data-testid="tour-finish-btn"]');
    await expect(finishBtn).toBeVisible();
    await finishBtn.click();

    // Verify tour dismissed and completion flag saved
    await expect(tour).not.toBeVisible();
    const isCompleted = await page.evaluate(() => localStorage.getItem('velcine_guide_completed_v1'));
    expect(isCompleted).toBe('true');
  });

  test('2. Multi-Theme Switching & DOM data-theme Synchronization', async ({ page }) => {
    // Bypass tour for clean theme testing
    await page.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    // Initial theme should default to velcine-default
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'velcine-default');

    // Open profile menu from navbar
    const profileBtn = page.locator('button[aria-label="Profile and Settings Menu"]').first();
    if (await profileBtn.isVisible()) {
      await profileBtn.click();
      await page.waitForTimeout(300);

      // Verify theme selector exists
      const themeSelector = page.locator('[data-testid="theme-selector"]');
      await expect(themeSelector).toBeVisible();

      // Switch to Rivo Noir
      const rivoNoirBtn = page.locator('[data-testid="theme-option-rivo-noir"]');
      await rivoNoirBtn.click();
      await expect(html).toHaveAttribute('data-theme', 'rivo-noir');

      // Switch to Cyber Neon
      const cyberNeonBtn = page.locator('[data-testid="theme-option-cyber-neon"]');
      await cyberNeonBtn.click();
      await expect(html).toHaveAttribute('data-theme', 'cyber-neon');

      // Switch to Horizon Light
      const horizonLightBtn = page.locator('[data-testid="theme-option-horizon-light"]');
      await horizonLightBtn.click();
      await expect(html).toHaveAttribute('data-theme', 'horizon-light');

      // Replay tour button check
      const replayBtn = page.locator('[data-testid="navbar-replay-tour-btn"]');
      await expect(replayBtn).toBeVisible();
      await replayBtn.click();

      // Tour should immediately pop back up
      const tour = page.locator('[data-testid="welcome-guide-tour"]');
      await expect(tour).toBeVisible();

      // Skip it
      const skipBtn = page.locator('[data-testid="tour-skip-btn"]');
      await skipBtn.click();
      await expect(tour).not.toBeVisible();
    }
  });

  test('3. Connect Website / Bridge Card with Live Health Test on /download', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('velcine_guide_completed_v1', 'true');
    });

    await page.goto('/download', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    // Verify Connect Bridge card is rendered
    const bridgeCard = page.locator('[data-testid="connect-bridge-card"]');
    await expect(bridgeCard).toBeVisible();

    // Verify input and test button
    const urlInput = page.locator('[data-testid="bridge-url-input"]');
    const testBtn = page.locator('[data-testid="test-bridge-btn"]');
    await expect(urlInput).toBeVisible();
    await expect(testBtn).toBeVisible();

    // Click Test Connection against the active running server
    await testBtn.click();

    // Latency badge should appear showing ONLINE
    const latencyBadge = page.locator('[data-testid="bridge-latency-badge"]');
    await expect(latencyBadge).toBeVisible({ timeout: 5000 });
    await expect(latencyBadge).toContainText('ONLINE');
  });
});
