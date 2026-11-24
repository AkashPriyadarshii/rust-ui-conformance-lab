import { chromium } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

interface Matrix {
  summary: { totalChecks: number; passed: number; failed: number; enginesConfigured: string[] };
  patterns: Record<string, { name: string; total: number; corpusCases: string[] }>;
}

const root = process.cwd();
const matrix = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/conformance-matrix.json'), 'utf-8')) as Matrix;
const fonts = path.join(root, 'artifacts/assets/fonts');
const fontUrl = (file: string) => `url("file:///${path.join(fonts, file).replace(/\\/g, '/')}")`;

const plans = Object.values(matrix.patterns).filter((p) => p.corpusCases.length > 0);
const cases = plans.reduce((sum, p) => sum + p.corpusCases.length, 0);
const patterns = plans.length;
const engines = matrix.summary.enginesConfigured.join(', ');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Plex Sans";src:${fontUrl('plex-sans-var.woff2')} format("woff2");font-weight:400 600;font-display:block}
@font-face{font-family:"Plex Mono";src:${fontUrl('plex-mono-400.woff2')} format("woff2");font-weight:400;font-display:block}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#fbfaf8;background-image:repeating-linear-gradient(135deg,rgba(26,25,24,.022) 0 1px,transparent 1px 7px);color:#1a1918;font-family:"Plex Sans",sans-serif;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between}
.top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #c8c1b3;padding-bottom:14px}
.brand{font:600 20px/1 "Plex Sans";letter-spacing:-.01em}
.meta{font:400 15px/1 "Plex Mono";color:#55524d}
h1{font:600 62px/1.06 "Plex Sans";letter-spacing:-.028em;max-width:19ch;margin-top:44px}
h1 em{font-style:normal;color:#a8401b}
.row{display:flex;gap:56px;align-items:flex-end;justify-content:space-between}
.stats{display:flex;gap:44px}
.stat{border-top:2px solid #1a1918;padding-top:12px;min-width:132px}
.stat b{display:block;font:400 40px/1 "Plex Mono";letter-spacing:-.02em}
.stat span{display:block;margin-top:8px;font:400 14px/1.3 "Plex Sans";color:#55524d}
.foot{font:400 15px/1.5 "Plex Mono";color:#55524d}
</style></head><body>
<div class="top"><span class="brand">Rust UI Conformance Lab</span><span class="meta">W3C APG · WCAG 2.1 AA</span></div>
<h1>Keyboard conformance tests for Rust <em>WebAssembly</em> UI</h1>
<div class="row">
  <div class="stats">
    <div class="stat"><b>${matrix.summary.passed}/${matrix.summary.totalChecks}</b><span>checks passing</span></div>
    <div class="stat"><b>${patterns}</b><span>APG plans</span></div>
    <div class="stat"><b>${cases}</b><span>interaction cases</span></div>
  </div>
  <div class="foot">npx ruic --url localhost:8080<br>--pattern dialog-modal</div>
</div>
</body></html>`;

const outDir = path.join(root, 'artifacts/assets');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'og.html'), html, 'utf-8');

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
await page.goto('file:///' + path.join(outDir, 'og.html').replace(/\\/g, '/'));
await page.waitForFunction(() => document.fonts.status === 'loaded');
const png = await page.screenshot({ type: 'png' });
fs.writeFileSync(path.join(outDir, 'og.png'), png);
await browser.close();
console.log(`Wrote artifacts/assets/og.png (1200x630 @2x, ${Math.round(png.length / 1024)}KB), engines: ${engines}`);
