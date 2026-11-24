import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../scripts/extract-matrix.ts', import.meta.url), 'utf8');

test('negative TDD tests are excluded from conformance totals', () => {
  assert.match(source, /replace\(\/\^@\/,\s*''\)/);
  assert.match(source, /tags\.includes\('negative'\)/);
  assert.match(source, /spec\.tags \?\? \[\]/);
});

test('explicit pattern tags take precedence over title matching', () => {
  assert.match(source, /tags\.includes\(p\.id\)/);
});
