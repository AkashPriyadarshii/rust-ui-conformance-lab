import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const bin = path.join(root, 'bin', 'rust-ui-conformance.js');
const foreignCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ruic-'));

function run(args) {
  return spawnSync(process.execPath, [bin, ...args], { cwd: foreignCwd, encoding: 'utf8' });
}

test('lists bundled patterns from any working directory', () => {
  const result = run(['--list-patterns']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /dialog-modal/);
  assert.match(result.stdout, /tabs-automatic/);
  assert.doesNotMatch(result.stdout, /No corpus directory/);
});

test('rejects unknown flags with a usage error', () => {
  const result = run(['--bogus']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Unknown option/);
});

test('rejects a non-numeric timeout with a usage error', () => {
  const result = run(['-u', 'file:///x', '-p', 'dialog-modal', '--timeout', 'abc']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Invalid --timeout/);
});

test('prints version with --version', () => {
  const result = run(['--version']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /rust-ui-conformance v\d+\.\d+\.\d+/);
});

test('prints help with --help', () => {
  const result = run(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /W3C APG & WCAG Conformance Test Runner/);
  assert.match(result.stdout, /--url <URL>/);
  assert.match(result.stdout, /--pattern <id\|path>/);
});

test('requires both --url and --pattern', () => {
  const result = run(['-u', 'http://localhost:8080']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /both --url and --pattern are required/);
});

test('rejects an invalid format flag', () => {
  const result = run(['-u', 'file:///x', '-p', 'dialog-modal', '--format', 'yaml']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Invalid --format/);
});

test('modular args: parseCliArgs parses options and catches errors', async () => {
  const { parseCliArgs } = await import(pathToFileURL(path.join(root, 'dist/src/cli/args.js')).href);
  const versionRes = parseCliArgs(['--version']);
  assert.equal(versionRes.kind, 'version');

  const helpRes = parseCliArgs(['--help']);
  assert.equal(helpRes.kind, 'help');

  const listRes = parseCliArgs(['--list-patterns']);
  assert.equal(listRes.kind, 'list-patterns');

  const validRes = parseCliArgs(['-u', 'http://localhost:8080', '-p', 'dialog-modal', '-b', 'firefox']);
  assert.equal(validRes.kind, 'run');
  if (validRes.kind === 'run') {
    assert.equal(validRes.options.url, 'http://localhost:8080');
    assert.equal(validRes.options.pattern, 'dialog-modal');
    assert.equal(validRes.options.browser, 'firefox');
    assert.equal(validRes.options.timeout, 15000);
    assert.equal(validRes.options.format, 'pretty');
    assert.equal(validRes.options.headless, true);
  }
});

test('modular reporter: formatCompactSummary formats run output', async () => {
  const { formatCompactSummary } = await import(pathToFileURL(path.join(root, 'dist/src/cli/reporter.js')).href);
  const summary = formatCompactSummary({
    pattern: 'dialog-modal',
    patternTitle: 'Modal Dialog',
    targetUrl: 'http://localhost:8080',
    browser: 'chromium',
    passed: true,
    durationMs: 120,
    summary: { total: 3, passed: 3, failed: 0, passPercentage: 100 },
    tests: [],
  });
  assert.match(summary, /\[ruic\] dialog-modal: 3\/3 passed \(100%\) in 120ms \[OK\]/);
});

test('modular orchestrator: pattern and browser resolution', async () => {
  const { resolvePatternPlanPath, getBrowserEngine } = await import(pathToFileURL(path.join(root, 'dist/src/cli/orchestrator.js')).href);
  const planPath = resolvePatternPlanPath('dialog-modal');
  assert.ok(fs.existsSync(planPath));
  assert.match(planPath, /dialog-modal\.json$/);

  assert.doesNotThrow(() => getBrowserEngine('chromium'));
  assert.doesNotThrow(() => getBrowserEngine('firefox'));
  assert.doesNotThrow(() => getBrowserEngine('webkit'));
  assert.throws(() => getBrowserEngine('opera'), /Unsupported browser engine/);
});
