import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pkgRaw = readFileSync(path.join(projectRoot, 'package.json'), 'utf-8');
const pkg = JSON.parse(pkgRaw);

test('package.json registers npm run bench command', () => {
  assert.equal(pkg.scripts.bench, 'node scripts/benchmark.ts');
});

test('calculateStats statistical metrics derivation', async () => {
  const { calculateStats } = await import('../../dist/scripts/benchmark.js');
  const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const stats = calculateStats(samples, 550);

  assert.equal(stats.count, 10);
  assert.equal(stats.min, 10);
  assert.equal(stats.max, 100);
  assert.equal(stats.mean, 55);
  assert.equal(stats.p50, 60);
  assert.equal(stats.p90, 100);
  assert.equal(stats.p95, 100);
  assert.equal(stats.opsPerSec, 18.2);
});

test('runSchemaValidationBenchmark executes against corpus plans', async () => {
  const { runSchemaValidationBenchmark } = await import('../../dist/scripts/benchmark.js');
  const corpusDir = path.join(projectRoot, 'corpus');
  const schemaPath = path.join(projectRoot, 'schemas', 'conformance-test-plan.schema.json');

  const result = runSchemaValidationBenchmark(corpusDir, schemaPath);

  assert.ok(result.ajvCompilation.count > 0);
  assert.ok(result.ajvCompilation.opsPerSec > 0);
  assert.ok(result.aggregateBatch.plansPerSecond > 0);
  assert.ok(result.individualPlans['dialog-modal.json']);
  assert.ok(result.individualPlans['tabs-automatic.json']);
  assert.equal(result.invalidPlanRejection.count > 0, true);
});
