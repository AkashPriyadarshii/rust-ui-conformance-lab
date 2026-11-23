import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../src/runner/visual-diff.ts', import.meta.url), 'utf8');

test('missing snapshot fails instead of silently passing', () => {
  assert.match(source, /throw new Error\(`Missing visual baseline/);
  assert.doesNotMatch(source, /\) \{\s*return;\s*\}/);
});
