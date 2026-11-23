import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const artifactsDir = path.resolve(projectRoot, 'artifacts');

test('generate-matrix-html generates all required pages and assets', async () => {
  const indexHtml = path.join(artifactsDir, 'index.html');
  const playgroundHtml = path.join(artifactsDir, 'playground/index.html');
  const benchmarksHtml = path.join(artifactsDir, 'benchmarks.html');
  const methodHtml = path.join(artifactsDir, 'method.html');
  const pinOtpHtml = path.join(artifactsDir, 'patterns/pin-otp.html');
  const sitemapXml = path.join(artifactsDir, 'sitemap.xml');
  const robotsTxt = path.join(artifactsDir, 'robots.txt');
  const llmsTxt = path.join(artifactsDir, 'llms.txt');

  assert.ok(fs.existsSync(indexHtml), 'artifacts/index.html must exist');
  assert.ok(fs.existsSync(playgroundHtml), 'artifacts/playground/index.html must exist');
  assert.ok(fs.existsSync(benchmarksHtml), 'artifacts/benchmarks.html must exist');
  assert.ok(fs.existsSync(methodHtml), 'artifacts/method.html must exist');
  assert.ok(fs.existsSync(pinOtpHtml), 'artifacts/patterns/pin-otp.html must exist');
  assert.ok(fs.existsSync(sitemapXml), 'artifacts/sitemap.xml must exist');
  assert.ok(fs.existsSync(robotsTxt), 'artifacts/robots.txt must exist');
  assert.ok(fs.existsSync(llmsTxt), 'artifacts/llms.txt must exist');
});

test('index.html contains complete navigation, pin-otp row, and real execution telemetry', () => {
  const content = fs.readFileSync(path.join(artifactsDir, 'index.html'), 'utf8');

  // Navigation items
  assert.match(content, />Report<\/a>/);
  assert.match(content, />Playground<\/a>/);
  assert.match(content, />Benchmarks<\/a>/);
  assert.match(content, />Method<\/a>/);
  assert.match(content, />GitHub<\/a>/);

  // Conformance matrix includes pin-otp
  assert.match(content, /patterns\/pin-otp\.html/);
  assert.match(content, /Segmented PIN &amp; OTP/);

  // Telemetry strip
  assert.match(content, /class="run"/);
  assert.match(content, /Checks run/);
  assert.match(content, /Passed/);
});

test('playground/index.html contains iframe, activeElement HUD, key logger, and APG replayer', () => {
  const content = fs.readFileSync(path.join(artifactsDir, 'playground/index.html'), 'utf8');

  // Iframe sandbox
  assert.match(content, /id="wasm-frame"/);
  assert.match(content, /class="lab-iframe"/);

  // Controls
  assert.match(content, /id="framework-select"/);
  assert.match(content, /id="pattern-select"/);
  assert.match(content, /id="btn-play"/);
  assert.match(content, /id="btn-step"/);
  assert.match(content, /id="btn-reset"/);
  assert.match(content, /id="handshake-pill"/);

  // ActiveElement HUD
  assert.match(content, /activeElement HUD/);
  assert.match(content, /id="hud-element"/);
  assert.match(content, /id="hud-role"/);
  assert.match(content, /id="hud-tabindex"/);
  assert.match(content, /id="hud-aria"/);

  // Keyboard logger & APG Replayer
  assert.match(content, /id="keylog-stream"/);
  assert.match(content, /id="replayer-steps"/);
  assert.match(content, /kbd/);

  // Cross-origin warning banner
  assert.match(content, /id="cross-origin-warning"/);
  assert.match(content, /class="lab-warning-banner"/);
});

test('benchmarks.html renders all 4 performance telemetry tables from benchmarks.json', () => {
  const content = fs.readFileSync(path.join(artifactsDir, 'benchmarks.html'), 'utf8');

  // 1. Schema validation table
  assert.match(content, /Ajv Schema Compilation &amp; Plan Validation/);
  assert.match(content, /accordion\.json/);
  assert.match(content, /dialog-modal\.json/);

  // 2. Dynamic focus traversal table
  assert.match(content, /Dynamic DOM Focus Traversal/);
  assert.match(content, /Small Dialog DOM/);
  assert.match(content, /Deeply Nested DOM/);

  // 3. WebAssembly hydration latency table
  assert.match(content, /WebAssembly Cold &amp; Warm Hydration Latency/);
  assert.match(content, /Leptos 0\.7/);
  assert.match(content, /Dioxus 0\.6/);
  assert.match(content, /Yew 0\.21/);

  // 4. APG interaction latency table
  assert.match(content, /APG Interaction Step Replay Latency/);
  assert.match(content, /dialog-open-and-focus/);
  assert.match(content, /tabs-roving-arrow-right/);
});

test('pattern detail pages feature Open in Playground action button', () => {
  const pinOtpContent = fs.readFileSync(path.join(artifactsDir, 'patterns/pin-otp.html'), 'utf8');
  assert.match(pinOtpContent, /href="\.\.\/playground\/index\.html\?pattern=pin-otp"/);
  assert.match(pinOtpContent, />Open in Playground<\/a>/);

  const dialogContent = fs.readFileSync(path.join(artifactsDir, 'patterns/dialog-modal.html'), 'utf8');
  assert.match(dialogContent, /href="\.\.\/playground\/index\.html\?pattern=dialog"/);
  assert.match(dialogContent, />Open in Playground<\/a>/);
});
