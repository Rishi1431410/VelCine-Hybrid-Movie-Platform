import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

function getAdminCredentials() {
  const envPath = path.resolve(process.cwd(), '../../.env');
  const rootEnvPath = path.resolve(process.cwd(), '.env');
  const target = fs.existsSync(envPath) ? envPath : rootEnvPath;
  let email = 'admin@velcine.local';
  let password = 'adminpassword123';
  if (fs.existsSync(target)) {
    const lines = fs.readFileSync(target, 'utf8').split('\n');
    for (const l of lines) {
      if (l.startsWith('VELCINE_ADMIN_EMAIL=')) {
        email = l.split('=')[1].trim().replace(/^['"]|['"]$/g, '');
      }
      if (l.startsWith('VELCINE_ADMIN_PASSWORD=')) {
        password = l.split('=')[1].trim().replace(/^['"]|['"]$/g, '');
      }
    }
  }
  return { email, password };
}

test.describe('VelCine Full-Stack Exhaustive Site Crawl & Flow Audit', () => {
  const routes = [
    { path: '/', label: 'Home Page', selector: 'header, [data-testid="navbar"]' },
    { path: '/movies', label: 'Movies Hub', selector: '[data-testid="section-hero"], header' },
    { path: '/tv', label: 'TV Hub', selector: '[data-testid="section-hero"], header' },
    { path: '/anime', label: 'Anime Hub', selector: '[data-testid="section-hero"], header' },
    { path: '/donghua', label: 'Donghua Hub', selector: '[data-testid="section-hero"], header' },
    { path: '/live', label: 'Live TV Hub', selector: 'h1:has-text("VelCine Live TV")' },
    { path: '/movie-map', label: '3D Movie Map', selector: '[data-testid="movie-map-page"], h1:has-text("Movie Map")' },
    { path: '/blend', label: 'Reelipse Blend', selector: '[data-testid="blend-page"], h1' },
    { path: '/browse', label: 'Browse & Explore', selector: '[data-testid="explore-catalog-view"]' },
    { path: '/party', label: 'Watch Party Lobby', selector: 'h1:has-text("Watch Parties")' },
    { path: '/library', label: 'Personal Library', selector: 'h1:has-text("Library")' },
    { path: '/privacy', label: 'Privacy Policy', selector: ':has-text("Privacy Policy")' },
    { path: '/terms', label: 'Terms of Service', selector: ':has-text("Terms of Service")' },
    { path: '/dmca', label: 'DMCA Takedown Notice', selector: ':has-text("Copyright & Takedown Notice")' },
    { path: '/contact', label: 'Contact Support', selector: ':has-text("Report a Broken Stream or Contact Support")' },
    { path: '/faq', label: 'FAQ', selector: ':has-text("Frequently Asked Questions")' },
    { path: '/about', label: 'About Page', selector: ':has-text("About VelCine")' },
    { path: '/login', label: 'Member Login', selector: '[data-testid="auth-page"]' },
    { path: '/signup', label: 'Member Signup', selector: '[data-testid="auth-page"]' },
    { path: '/admin/login', label: 'Admin Login', selector: 'h1:has-text("VelCine Admin Console")' },
  ];

  test('1. Desktop (1280x720) & Mobile (390x844) Viewport Crawl across Core Pages', async ({ page }) => {
    test.setTimeout(120_000);
    const uncaughtErrors: string[] = [];
    page.on('pageerror', (err) => uncaughtErrors.push(err.message));

    // Desktop Crawl
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const r of routes) {
      await page.goto(r.path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(500);
      const locator = page.locator(r.selector).first();
      await expect(locator).toBeVisible({ timeout: 10000 });
    }

    // Mobile Crawl
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileSample = ['/', '/movies', '/live', '/party', '/library', '/contact', '/admin/login'];
    for (const p of mobileSample) {
      await page.goto(p, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(400);
      const matchedRoute = routes.find((r) => r.path === p);
      if (matchedRoute) {
        await expect(page.locator(matchedRoute.selector).first()).toBeVisible({ timeout: 10000 });
      }
    }

    expect(uncaughtErrors).toEqual([]);
  });

  test('2. User Authentication Lifecycle (Signup -> Logout -> Login)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const uniqueEmail = `crawler_${Date.now()}@velcine.test`;
    const password = 'TestUser123!';
    const username = `Explorer_${Date.now().toString().slice(-4)}`;

    // Signup flow
    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="email"]', { timeout: 10000 });

    await page.fill('input[type="email"]', uniqueEmail);
    const usernameInput = page.locator('input[placeholder*="username" i], input[type="text"]').first();
    if (await usernameInput.isVisible()) {
      await usernameInput.fill(username);
    }
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');

    // Confirm navigation to home and presence of user state
    await page.waitForTimeout(2000);
    const token = await page.evaluate(() => localStorage.getItem('velcine_auth_token'));
    expect(token).toBeTruthy();

    // Logout flow
    await page.evaluate(() => {
      localStorage.removeItem('velcine_auth_token');
      localStorage.removeItem('velcine_auth_user');
      window.location.href = '/login';
    });
    await page.waitForTimeout(1000);

    // Login flow
    await page.waitForSelector('input[type="email"]', { timeout: 10000 });
    await page.fill('input[type="email"]', uniqueEmail);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');

    await page.waitForTimeout(2000);
    const restoredToken = await page.evaluate(() => localStorage.getItem('velcine_auth_token'));
    expect(restoredToken).toBeTruthy();
  });

  test('3. Admin RBAC, Multi-Tab Dashboard & Global Announcement Banner', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const { email, password } = getAdminCredentials();

    // 1. Unauthenticated /admin redirects or shows access denied
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    const loginOrDenied = page.locator('h1:has-text("VelCine Admin Console"), h1:has-text("Access Denied"), input[type="password"]');
    await expect(loginOrDenied.first()).toBeVisible({ timeout: 10000 });

    // 2. Login via /admin/login
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');

    // 3. Confirm admin dashboard loaded
    await page.waitForSelector('[data-testid="admin-tab-overview"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="admin-tab-overview"]')).toBeVisible();

    // 4. Click all admin section tabs
    const tabs = [
      'overview',
      'settings',
      'catalog',
      'providers',
      'sources',
      'users',
      'reports',
      'operations',
    ];
    for (const tab of tabs) {
      const tabBtn = page.locator(`[data-testid="admin-tab-${tab}"]`);
      if (await tabBtn.isVisible()) {
        await tabBtn.click();
        await page.waitForTimeout(300);
      }
    }

    // 5. Update global announcement banner in Settings
    const settingsTab = page.locator('[data-testid="admin-tab-settings"]');
    await settingsTab.click();
    await page.waitForTimeout(500);

    const bannerToggle = page.locator('input[type="checkbox"]').first();
    if (await bannerToggle.isVisible() && !(await bannerToggle.isChecked())) {
      await bannerToggle.click();
    }

    const bannerInput = page.locator('textarea, input[placeholder*="announcement" i]').first();
    if (await bannerInput.isVisible()) {
      await bannerInput.fill('QA Pre-Flight Verified: VelCine Full System Active');
      const saveBtn = page.locator('button:has-text("Save Settings"), button:has-text("Save")').first();
      if (await saveBtn.isVisible()) {
        await saveBtn.click();
        await page.waitForTimeout(1000);
      }
    }
  });

  test('4. Media Detail & Cinema Player Shell Verification', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Click Watch Now on Section Hero
    const watchBtn = page.getByTestId('section-hero').getByRole('button', { name: /Watch Now/i });
    if (await watchBtn.isVisible()) {
      await watchBtn.click();
    } else {
      await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded' });
    }

    // Player root and cinema embed iframe must mount
    const playerRoot = page.getByTestId('velcine-player-root');
    await expect(playerRoot).toBeVisible({ timeout: 15000 });
    const heroIframe = playerRoot.getByTestId('cinema-embed-iframe');
    await expect(heroIframe).toBeVisible({ timeout: 10000 });
  });

  test('5. Real Synced Watch Party 2-User Room Verification', async ({ browser }) => {
    const roomCode = `CRAWL-${Date.now().toString().slice(-4)}`;

    // Create room via API first
    const createRes = await fetch('http://127.0.0.1:8080/api/parties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomCode,
        movieTitle: 'Interstellar',
        hostName: 'HostUser',
      }),
    });
    expect(createRes.status).toBe(201);

    // Context 1: Host
    const hostContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const hostPage = await hostContext.newPage();
    await hostPage.goto(`/party/${roomCode}`, { waitUntil: 'domcontentloaded' });
    await hostPage.waitForSelector('[data-testid="party-chat-input"], input[placeholder*="chat" i]', { timeout: 15000 });

    // Context 2: Viewer
    const viewerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const viewerPage = await viewerContext.newPage();
    await viewerPage.goto(`/party/${roomCode}`, { waitUntil: 'domcontentloaded' });
    await viewerPage.waitForSelector('[data-testid="party-chat-input"], input[placeholder*="chat" i]', { timeout: 15000 });

    // Host sends chat message
    const chatInput = hostPage.locator('[data-testid="party-chat-input"], input[placeholder*="chat" i]').first();
    await chatInput.fill('Welcome to the VelCine QA Watch Party!');
    await hostPage.keyboard.press('Enter');

    // Viewer verifies message received
    await viewerPage.waitForSelector(':has-text("Welcome to the VelCine QA Watch Party!")', { timeout: 10000 });
    const receivedMsg = viewerPage.locator(':has-text("Welcome to the VelCine QA Watch Party!")').first();
    await expect(receivedMsg).toBeVisible();

    await hostContext.close();
    await viewerContext.close();
  });

  test('6. Public Legal Forms Submission Check (Contact & DMCA)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });

    // Contact Form Check
    await page.goto('/contact', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="email"]', { timeout: 10000 });
    await page.fill('input[type="email"]', 'qa-tester@velcine.test');
    await page.fill('input[placeholder*="summary" i], input[type="text"]', 'E2E Automated Form Verification');
    await page.fill('textarea', 'Verifying form submission pipeline and ticket resolution.');
    await page.click('button[type="submit"]');

    // Confirm contact success banner
    await page.waitForSelector('[data-testid="contact-success-banner"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="contact-success-banner"]')).toBeVisible();

    // DMCA Form Check
    await page.goto('/dmca', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="email"]', { timeout: 10000 });
    await page.fill('input[type="email"]', 'legal-qa@velcine.test');
    await page.fill('input[placeholder*="Title and URL" i]', 'DMCA Verification Probe — Copyright Notice');
    await page.fill('textarea', 'Automated QA DMCA notice pipeline audit.');

    // Check sworn checkbox
    const swornBox = page.locator('input[type="checkbox"]').first();
    await swornBox.check();
    await page.click('button[type="submit"]');

    // Confirm DMCA success banner
    await page.waitForSelector('[data-testid="dmca-success-banner"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="dmca-success-banner"]')).toBeVisible();
  });
});
