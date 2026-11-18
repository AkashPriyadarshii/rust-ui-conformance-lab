import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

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
