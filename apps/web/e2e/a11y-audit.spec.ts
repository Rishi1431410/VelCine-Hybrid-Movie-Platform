import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('VelCine Automated WCAG 2.1 AA Accessibility Audit', () => {
  const auditPages = [
    { name: 'Home Page', path: '/' },
    { name: 'Live TV Page', path: '/live' },
    { name: 'Admin Login Page', path: '/admin/login' },
    { name: 'Privacy Policy Page', path: '/privacy' },
    { name: 'Contact & Reporting Page', path: '/contact' },
  ];

  for (const p of auditPages) {
    test(`Accessibility scan on ${p.name} (${p.path})`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(p.path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);

      const accessibilityScanResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .exclude('iframe') // Third-party YouTube/Cinema player iframes managed externally
        .analyze();

      const criticalViolations = accessibilityScanResults.violations.filter(
        (v) => v.impact === 'critical'
      );

      if (criticalViolations.length > 0) {
        console.error(`Critical a11y violations found on ${p.path}:`, JSON.stringify(criticalViolations, null, 2));
      }

      expect(criticalViolations).toEqual([]);
    });
  }
});
