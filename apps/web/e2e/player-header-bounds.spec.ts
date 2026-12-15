import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'Desktop 1280x720', width: 1280, height: 720, isDesktop: true },
  { name: 'Desktop 1440x900', width: 1440, height: 900, isDesktop: true },
  { name: 'Tablet 768x1024', width: 768, height: 1024, isDesktop: false },
  { name: 'Mobile 390x844', width: 390, height: 844, isDesktop: false },
] as const;

test.describe('VelCine Watch / Player Top Bar Bounds & Zero Duplicate Controls', () => {
  for (const vp of VIEWPORTS) {
    test(`zero top-bar clipping or duplicate Up Next on ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/watch/movie/tmdb_157336', { waitUntil: 'domcontentloaded', timeout: 30000 });

      // Wait for player shell to mount
      await page.waitForSelector('[data-testid="player-stage"]', { timeout: 20000 });
      await page.waitForTimeout(800);

      const layoutReport = await page.evaluate((isDesktop) => {
        const vw = window.innerWidth;
        const docOverflow = document.documentElement.scrollWidth - vw;

        if (isDesktop) {
          const topbar = document.querySelector('[data-testid="desktop-player-topbar"]');
          if (!topbar) return { missingTopbar: true, docOverflow, clipped: [], upNextCount: 0 };

          const topbarRect = topbar.getBoundingClientRect();
          const upNextVisible = Array.from(document.querySelectorAll('[data-testid="player-up-next-btn"]')).filter(
            (el) => (el as HTMLElement).offsetParent !== null
          ).length;

          const controls = Array.from(topbar.querySelectorAll('button, select'));
          const clipped: Array<{ testid: string | null; text: string; right: number; vw: number }> = [];
          for (const el of controls) {
            const h = el as HTMLElement;
            if (h.offsetParent === null) continue;
            const r = h.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.left < -1 || r.right > vw + 1 || r.right > topbarRect.right + 1) {
              clipped.push({
                testid: h.getAttribute('data-testid'),
                text: (h.textContent || '').trim().slice(0, 30),
                right: Math.round(r.right),
                vw,
              });
            }
          }
          return { missingTopbar: false, docOverflow, clipped, upNextCount: upNextVisible };
        }

        const mobileControls = Array.from(
          document.querySelectorAll(
            '[data-testid="mobile-player-back-btn"], [data-testid="mobile-player-server-btn"], [data-testid="mobile-player-party-btn"], [data-testid="mobile-player-controls-btn"]'
          )
        );
        const clipped: Array<{ testid: string | null; text: string; right: number; vw: number }> = [];
        for (const el of mobileControls) {
          const h = el as HTMLElement;
          if (h.offsetParent === null) continue;
          const r = h.getBoundingClientRect();
          if (r.left < -1 || r.right > vw + 1) {
            clipped.push({
              testid: h.getAttribute('data-testid'),
              text: (h.textContent || '').trim().slice(0, 30),
              right: Math.round(r.right),
              vw,
            });
          }
        }
        return { missingTopbar: false, docOverflow, clipped, upNextCount: 0 };
      }, vp.isDesktop);

      expect(layoutReport.missingTopbar).toBe(false);
      expect(layoutReport.docOverflow).toBeLessThanOrEqual(1);
      expect(layoutReport.clipped).toEqual([]);
      if (vp.isDesktop) {
        expect(layoutReport.upNextCount).toBeLessThanOrEqual(1);
      }
    });
  }
});
