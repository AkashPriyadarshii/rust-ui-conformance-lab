import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');
const artifactsDir = path.resolve(projectRoot, 'artifacts');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const TARGET_PAGES = [
  'index.html',
  'playground/index.html',
  'benchmarks.html',
  'method.html',
  'patterns/accordion.html',
  'patterns/combobox-autocomplete.html',
  'patterns/dialog-modal.html',
  'patterns/menu-actions.html',
  'patterns/pin-otp.html',
  'patterns/tabs-automatic.html',
  'patterns/treeview-navigation.html',
  'patterns/visual-regression.html',
];

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

let server: http.Server;
let baseUrl: string;

test.beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = http.createServer((req, res) => {
      let reqPath = req.url?.split('?')[0] || '/';
      if (reqPath.endsWith('/')) reqPath += 'index.html';
      const filePath = path.join(artifactsDir, reqPath);

      if (!filePath.startsWith(artifactsDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filePath).pipe(res);
    });

    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 8080;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => {
    if (server) {
      server.close(() => resolve());
    } else {
      resolve();
    }
  });
});

test.describe('WCAG 2.1 AA / 2.2 Accessibility Audits', () => {
  for (const pagePath of TARGET_PAGES) {
    for (const theme of ['light', 'dark'] as const) {
      test(`[${theme.toUpperCase()}] ${pagePath} meets WCAG 2.1 AA / 2.2 rules without axe violations`, async ({ browser }) => {
        const context = await browser.newContext({
          colorScheme: theme,
        });
        const page = await context.newPage();

        try {
          await page.goto(`${baseUrl}/${pagePath}`, { waitUntil: 'networkidle' });

          const results = await new AxeBuilder({ page })
            .withTags(WCAG_TAGS)
            .analyze();

          if (results.violations.length > 0) {
            const formatted = results.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              description: v.description,
              nodes: v.nodes.map((n) => ({
                target: n.target,
                summary: n.failureSummary,
              })),
            }));
            console.error(`Violations on ${pagePath} (${theme}):`, JSON.stringify(formatted, null, 2));
          }

          expect(results.violations).toEqual([]);
        } finally {
          await context.close();
        }
      });
    }
  }
});
