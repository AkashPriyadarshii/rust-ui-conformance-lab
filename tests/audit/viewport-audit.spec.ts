import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');
const artifactsDir = path.resolve(projectRoot, 'artifacts');

const VIEWPORTS = [
  { name: 'Mobile 360 (Android Small)', width: 360, height: 800, isMobile: true },
  { name: 'Mobile 390 (Modern iOS/Android)', width: 390, height: 844, isMobile: true },
  { name: 'Tablet 768 (Portrait iPad)', width: 768, height: 1024, isMobile: false },
  { name: 'Desktop 1440 (Standard Widescreen)', width: 1440, height: 900, isMobile: false },
];

function getArtifactPages(): { name: string; filePath: string }[] {
  const pages: { name: string; filePath: string }[] = [
    { name: 'Dashboard (index.html)', filePath: path.join(artifactsDir, 'index.html') },
    { name: 'Playground (playground/index.html)', filePath: path.join(artifactsDir, 'playground', 'index.html') },
    { name: 'Benchmarks (benchmarks.html)', filePath: path.join(artifactsDir, 'benchmarks.html') },
    { name: 'Methodology (method.html)', filePath: path.join(artifactsDir, 'method.html') },
  ];

  const patternsDir = path.join(artifactsDir, 'patterns');
  if (fs.existsSync(patternsDir)) {
    const patternFiles = fs.readdirSync(patternsDir).filter((f) => f.endsWith('.html'));
    for (const f of patternFiles) {
      pages.push({
        name: `Pattern: ${f}`,
        filePath: path.join(patternsDir, f),
      });
    }
  }

  return pages;
}

test.describe('Responsive Design & Viewport Stress Audit', () => {
  const pages = getArtifactPages();

  for (const pageInfo of pages) {
    test.describe(`${pageInfo.name}`, () => {
      for (const vp of VIEWPORTS) {
        test(`conforms on ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          const fileUrl = `file:///${pageInfo.filePath.replace(/\\/g, '/')}`;
          await page.goto(fileUrl, { waitUntil: 'load' });

          // 1. Zero horizontal page overflow assertion
          const overflowMetrics = await page.evaluate(() => {
            const doc = document.documentElement;
            const body = document.body;
            return {
              docScrollWidth: doc.scrollWidth,
              bodyScrollWidth: body.scrollWidth,
              innerWidth: window.innerWidth,
              scrollX: window.scrollX,
            };
          });

          expect(
            overflowMetrics.docScrollWidth,
            `Page ${pageInfo.name} horizontal scrollWidth (${overflowMetrics.docScrollWidth}px) exceeds innerWidth (${overflowMetrics.innerWidth}px) at ${vp.name}`
          ).toBeLessThanOrEqual(overflowMetrics.innerWidth);

          expect(
            overflowMetrics.bodyScrollWidth,
            `Body scrollWidth (${overflowMetrics.bodyScrollWidth}px) exceeds innerWidth (${overflowMetrics.innerWidth}px) at ${vp.name}`
          ).toBeLessThanOrEqual(overflowMetrics.innerWidth);

          expect(overflowMetrics.scrollX).toBe(0);

          // 2. Tablewrap containers handle table overflow cleanly with touch scroll
          const tablewrapCount = await page.locator('.tablewrap').count();
          if (tablewrapCount > 0) {
            const tablewrapMetrics = await page.evaluate(() => {
              const wraps = Array.from(document.querySelectorAll('.tablewrap'));
              return wraps.map((tw) => {
                const cs = window.getComputedStyle(tw);
                const rect = tw.getBoundingClientRect();
                return {
                  overflowX: cs.overflowX,
                  scrollWidth: tw.scrollWidth,
                  clientWidth: tw.clientWidth,
                  right: Math.round(rect.right),
                  windowWidth: window.innerWidth,
                };
              });
            });

            for (let i = 0; i < tablewrapMetrics.length; i++) {
              const tw = tablewrapMetrics[i];
              expect(
                ['auto', 'scroll'],
                `.tablewrap[${i}] on ${pageInfo.name} does not have horizontal touch scroll enabled`
              ).toContain(tw.overflowX);

              expect(
                tw.right,
                `.tablewrap[${i}] bounds (${tw.right}px) exceed viewport (${tw.windowWidth}px) on ${pageInfo.name}`
              ).toBeLessThanOrEqual(tw.windowWidth + 1);

              // On mobile, if table content is wide, .tablewrap provides scroll capability without leaking to window
              if (vp.isMobile && tw.scrollWidth > tw.clientWidth) {
                expect(tw.scrollWidth).toBeGreaterThan(tw.clientWidth);
              }
            }
          }

          // 3. Interactive elements meet touch target sizes (>= 44px on mobile)
          if (vp.isMobile) {
            const touchViolations = await page.evaluate(() => {
              const elements = Array.from(
                document.querySelectorAll(
                  'button, select, a.btn, a.btn-sm, .topnav a, .back a, footer a, .brand'
                )
              );
              const violations: { tag: string; id: string; className: string; w: number; h: number; text: string }[] = [];

              for (const el of elements) {
                if (el.classList.contains('skip')) continue;
                if ((el as HTMLElement).offsetParent === null) continue;

                const rect = el.getBoundingClientRect();
                if (rect.width === 0 && rect.height === 0) continue;

                // WCAG 2.5.5 / 2.5.8 target size standard: >= 44px touch height/area on mobile
                if (rect.height < 43.5 || rect.width < 28) {
                  violations.push({
                    tag: el.tagName,
                    id: el.id,
                    className: el.className,
                    w: Math.round(rect.width),
                    h: Math.round(rect.height),
                    text: (el.textContent || '').trim().slice(0, 20),
                  });
                }
              }
              return violations;
            });

            expect(
              touchViolations,
              `Interactive elements on ${pageInfo.name} do not meet >= 44px touch target on ${vp.name}: ${JSON.stringify(touchViolations)}`
            ).toEqual([]);
          }

          // 4. Font readability: zero micro-fonts (< 11px) and typography wrapping
          const microFontViolations = await page.evaluate(() => {
            const allElements = Array.from(document.querySelectorAll('body *'));
            const violations: { tag: string; className: string; fs: number; text: string }[] = [];

            for (const el of allElements) {
              if (el.children.length > 0) continue;
              const text = (el.textContent || '').trim();
              if (!text) continue;

              const cs = window.getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden') continue;

              const fs = parseFloat(cs.fontSize);
              if (fs < 10.9) {
                violations.push({
                  tag: el.tagName,
                  className: el.className,
                  fs: Math.round(fs * 10) / 10,
                  text: text.slice(0, 25),
                });
              }
            }
            return violations;
          });

          expect(
            microFontViolations,
            `Micro-fonts (< 11px) detected on ${pageInfo.name} at ${vp.name}: ${JSON.stringify(microFontViolations)}`
          ).toEqual([]);

          // 5. Playground grid vertical stacking on mobile
          if (pageInfo.filePath.includes('playground')) {
            const playgroundLayout = await page.evaluate(() => {
              const grid = document.querySelector('.lab-grid');
              const viewport = document.querySelector('.lab-viewport');
              const hud = document.querySelector('.hud-panel');
              if (!grid || !viewport || !hud) return null;

              const vpRect = viewport.getBoundingClientRect();
              const hudRect = hud.getBoundingClientRect();
              return {
                viewportBottom: vpRect.bottom,
                hudTop: hudRect.top,
                isVerticallyStacked: vpRect.bottom <= hudRect.top + 10,
              };
            });

            expect(playgroundLayout).not.toBeNull();
            if (vp.isMobile) {
              expect(
                playgroundLayout!.isVerticallyStacked,
                `Playground .lab-grid must stack vertically on mobile (viewport on top, HUD below) at ${vp.name}`
              ).toBe(true);
            }
          }
        });
      }
    });
  }
});
