import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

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

function createStaticServer(root: string): Promise<{ server: http.Server; port: number; stop: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = req.url?.split('?')[0] || '/';
      if (reqPath.endsWith('/')) reqPath += 'index.html';
      const filePath = path.join(root, reqPath);

      if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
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
      resolve({
        server,
        port,
        stop: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

export const TARGET_PAGES = [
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

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface AuditSummary {
  page: string;
  theme: 'light' | 'dark';
  violations: any[];
  incomplete: any[];
  passesCount: number;
}

export async function runA11yAudit(): Promise<{ summaries: AuditSummary[]; totalViolations: number; totalIncomplete: number }> {
  const { port, stop } = await createStaticServer(artifactsDir);
  const baseUrl = `http://127.0.0.1:${port}`;

  const browser = await chromium.launch({ headless: true });
  const summaries: AuditSummary[] = [];
  let totalViolations = 0;
  let totalIncomplete = 0;

  try {
    for (const theme of ['light', 'dark'] as const) {
      const context = await browser.newContext({
        colorScheme: theme,
      });
      const page = await context.newPage();

      for (const relPath of TARGET_PAGES) {
        const url = `${baseUrl}/${relPath}`;
        await page.goto(url, { waitUntil: 'networkidle' });

        const axeResults = await new AxeBuilder({ page })
          .withTags(WCAG_TAGS)
          .analyze();

        const summary: AuditSummary = {
          page: relPath,
          theme,
          violations: axeResults.violations,
          incomplete: axeResults.incomplete,
          passesCount: axeResults.passes.length,
        };
        summaries.push(summary);

        totalViolations += axeResults.violations.length;
        totalIncomplete += axeResults.incomplete.length;
      }

      await context.close();
    }
  } finally {
    await browser.close();
    await stop();
  }

  return { summaries, totalViolations, totalIncomplete };
}

async function main() {
  console.log('Running comprehensive WCAG 2.1 AA / 2.2 accessibility audit...');
  const { summaries, totalViolations, totalIncomplete } = await runA11yAudit();

  for (const s of summaries) {
    const icon = s.violations.length === 0 ? '✓' : '✗';
    console.log(`[${s.theme.toUpperCase()}] ${icon} ${s.page}: ${s.violations.length} violations, ${s.incomplete.length} incomplete, ${s.passesCount} rules passed`);
    if (s.violations.length > 0) {
      for (const v of s.violations) {
        console.log(`   VIOLATION: [${v.id}] ${v.help} (Impact: ${v.impact})`);
        for (const n of v.nodes) {
          console.log(`     Target: ${n.target.join(' ')}`);
          console.log(`     Summary: ${n.failureSummary}`);
        }
      }
    }
    if (s.incomplete.length > 0) {
      for (const inc of s.incomplete) {
        console.log(`   INCOMPLETE: [${inc.id}] ${inc.help} (${inc.nodes.length} nodes)`);
      }
    }
  }

  console.log('\n==================================================');
  console.log(`Total Violations: ${totalViolations}`);
  console.log(`Total Incomplete: ${totalIncomplete}`);
  console.log('==================================================');

  if (totalViolations > 0) {
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Audit failed with error:', err);
    process.exit(1);
  });
}
