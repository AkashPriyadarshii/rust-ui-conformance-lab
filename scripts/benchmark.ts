import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn, type ChildProcess } from 'node:child_process';
import { Ajv } from 'ajv';
import { chromium, type Browser, type Page } from '@playwright/test';

// ---------------------------------------------------------------------------
// Types & Interfaces
// ---------------------------------------------------------------------------

export interface StatMetrics {
  count: number;
  min: number;
  max: number;
  mean: number;
  stddev: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  opsPerSec: number;
}

export interface SchemaValidationBenchmark {
  ajvCompilation: StatMetrics;
  individualPlans: Record<string, { planName: string; sizeBytes: number; metrics: StatMetrics }>;
  aggregateBatch: {
    totalPlansPerBatch: number;
    batchMetrics: StatMetrics;
    plansPerSecond: number;
  };
  invalidPlanRejection: StatMetrics;
}

export interface FocusTraversalBenchmark {
  trees: {
    small: { name: string; nodeCount: number; candidateCount: number; focusableCount: number; metrics: StatMetrics };
    medium: { name: string; nodeCount: number; candidateCount: number; focusableCount: number; metrics: StatMetrics };
    deeplyNested: { name: string; nodeCount: number; candidateCount: number; focusableCount: number; metrics: StatMetrics };
  };
}

export interface WasmHandshakeBenchmark {
  frameworks: Record<
    string,
    {
      frameworkName: string;
      port: number;
      coldHandshakeMs: number;
      coldWasmHydrationMs: number;
      warmHandshake: StatMetrics;
      warmWasmHydration: StatMetrics;
    }
  >;
}

export interface StepLatencyBenchmark {
  frameworks: Record<
    string,
    {
      frameworkName: string;
      steps: Record<string, StatMetrics>;
    }
  >;
}

export interface BenchmarkReport {
  timestamp: string;
  version: string;
  environment: {
    nodeVersion: string;
    v8Version: string;
    platform: string;
    arch: string;
    cpus: number;
    cpuModel: string;
    totalMemoryMb: number;
  };
  schemaValidation: SchemaValidationBenchmark;
  focusTraversal: FocusTraversalBenchmark;
  wasmHandshake?: WasmHandshakeBenchmark;
  stepLatency?: StepLatencyBenchmark;
}

// ---------------------------------------------------------------------------
// Statistical Utilities
// ---------------------------------------------------------------------------

export function calculateStats(samples: number[], totalElapsedMs?: number): StatMetrics {
  if (samples.length === 0) {
    return {
      count: 0,
      min: 0,
      max: 0,
      mean: 0,
      stddev: 0,
      p50: 0,
      p90: 0,
      p95: 0,
      p99: 0,
      opsPerSec: 0,
    };
  }

  const sorted = [...samples].sort((a, b) => a - b);
  const count = sorted.length;
  const min = sorted[0];
  const max = sorted[count - 1];
  const sum = sorted.reduce((acc, val) => acc + val, 0);
  const mean = sum / count;

  const variance =
    count > 1
      ? sorted.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (count - 1)
      : 0;
  const stddev = Math.sqrt(variance);

  const p50 = sorted[Math.floor(count * 0.5)];
  const p90 = sorted[Math.floor(count * 0.9)];
  const p95 = sorted[Math.floor(count * 0.95)];
  const p99 = sorted[Math.floor(count * 0.99)];

  const totalTimeSeconds = (totalElapsedMs ?? sum) / 1000;
  const opsPerSec = totalTimeSeconds > 0 ? Math.round((count / totalTimeSeconds) * 10) / 10 : 0;

  return {
    count,
    min: round(min),
    max: round(max),
    mean: round(mean),
    stddev: round(stddev),
    p50: round(p50),
    p90: round(p90),
    p95: round(p95),
    p99: round(p99),
    opsPerSec,
  };
}

function round(val: number, decimals = 3): number {
  if (val === 0) return 0;
  const effDecimals = Math.abs(val) < 0.01 && decimals === 3 ? 4 : decimals;
  const factor = Math.pow(10, effDecimals);
  return Math.round(val * factor) / factor;
}

// ---------------------------------------------------------------------------
// 1. Schema & Plan Validation Throughput
// ---------------------------------------------------------------------------

export function runSchemaValidationBenchmark(corpusDir: string, schemaPath: string): SchemaValidationBenchmark {
  const schemaRaw = fs.readFileSync(schemaPath, 'utf-8');
  const schemaJson = JSON.parse(schemaRaw) as Record<string, unknown>;

  // 1A. Benchmark Ajv compilation
  const compileSamples: number[] = [];
  const warmupCompileRuns = 10;
  for (let i = 0; i < warmupCompileRuns; i++) {
    const ajv = new Ajv({ allErrors: true, strict: false, logger: false });
    ajv.compile(schemaJson);
  }

  const measuredCompileRuns = 150;
  const startCompileSuite = performance.now();
  for (let i = 0; i < measuredCompileRuns; i++) {
    const t0 = performance.now();
    const ajv = new Ajv({ allErrors: true, strict: false, logger: false });
    ajv.compile(schemaJson);
    const t1 = performance.now();
    compileSamples.push(t1 - t0);
  }
  const endCompileSuite = performance.now();
  const ajvCompilation = calculateStats(compileSamples, endCompileSuite - startCompileSuite);

  // 1B. Benchmark individual plans validation
  const ajv = new Ajv({ allErrors: true, strict: false, logger: false });
  const validate = ajv.compile(schemaJson);

  const planFiles = fs
    .readdirSync(corpusDir)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const individualPlans: SchemaValidationBenchmark['individualPlans'] = {};
  const loadedPlans: Array<{ filename: string; raw: string; json: unknown }> = [];

  for (const filename of planFiles) {
    const filePath = path.join(corpusDir, filename);
    const raw = fs.readFileSync(filePath, 'utf-8');
    const json = JSON.parse(raw);
    loadedPlans.push({ filename, raw, json });

    const samples: number[] = [];
    const warmup = 50;
    for (let i = 0; i < warmup; i++) {
      validate(json);
    }

    const runs = 3000;
    const tStart = performance.now();
    for (let i = 0; i < runs; i++) {
      const t0 = performance.now();
      const valid = validate(json);
      const t1 = performance.now();
      if (!valid) {
        throw new Error(`Plan ${filename} failed validation in benchmark`);
      }
      samples.push(t1 - t0);
    }
    const tEnd = performance.now();

    individualPlans[filename] = {
      planName: filename,
      sizeBytes: Buffer.byteLength(raw, 'utf-8'),
      metrics: calculateStats(samples, tEnd - tStart),
    };
  }

  // 1C. Aggregate batch validation (JSON.parse + validate for all plans)
  const batchSamples: number[] = [];
  const batchRuns = 1000;
  const startBatchSuite = performance.now();
  for (let b = 0; b < batchRuns; b++) {
    const t0 = performance.now();
    for (const item of loadedPlans) {
      const parsed = JSON.parse(item.raw);
      validate(parsed);
    }
    const t1 = performance.now();
    batchSamples.push(t1 - t0);
  }
  const endBatchSuite = performance.now();
  const batchMetrics = calculateStats(batchSamples, endBatchSuite - startBatchSuite);
  const totalPlansValidated = batchRuns * loadedPlans.length;
  const plansPerSecond = round(totalPlansValidated / ((endBatchSuite - startBatchSuite) / 1000), 1);

  // 1D. Invalid plan detection latency
  const invalidPlan = {
    version: '0.1.0',
    fixtures: {},
  };
  const invalidSamples: number[] = [];
  const invalidRuns = 2000;
  const startInvalid = performance.now();
  for (let i = 0; i < invalidRuns; i++) {
    const t0 = performance.now();
    const valid = validate(invalidPlan);
    const t1 = performance.now();
    if (valid) {
      throw new Error('Expected invalid plan to fail validation');
    }
    invalidSamples.push(t1 - t0);
  }
  const endInvalid = performance.now();
  const invalidPlanRejection = calculateStats(invalidSamples, endInvalid - startInvalid);

  return {
    ajvCompilation,
    individualPlans,
    aggregateBatch: {
      totalPlansPerBatch: loadedPlans.length,
      batchMetrics,
      plansPerSecond,
    },
    invalidPlanRejection,
  };
}

// ---------------------------------------------------------------------------
// 2. Focus Traversal & DOM Discovery Benchmark
// ---------------------------------------------------------------------------

export async function runFocusTraversalBenchmark(browser: Browser): Promise<FocusTraversalBenchmark> {
  const page = await browser.newPage();

  // Helper to generate Small DOM (~25 nodes)
  const smallHtml = `
    <!DOCTYPE html>
    <html>
      <body>
        <div id="conformance-root">
          <button id="open-btn">Open Dialog</button>
          <div id="modal-container" role="dialog" aria-modal="true">
            <h2>Add Item</h2>
            <button id="close-btn" aria-label="Close">X</button>
            <form>
              <label>Name: <input id="item-name" type="text" /></label>
              <label>Category: <select id="item-cat"><option>A</option><option>B</option></select></label>
              <label>Notes: <textarea id="item-notes"></textarea></label>
              <input id="item-disabled" type="text" disabled />
              <button id="submit-btn" type="submit">Submit</button>
              <button id="cancel-btn" type="button">Cancel</button>
            </form>
          </div>
          <div id="background-inert" inert>
            <a href="#back">Background Link</a>
            <button>Background Button</button>
          </div>
        </div>
      </body>
    </html>
  `;

  // Helper to generate Medium DOM (~150-200 nodes)
  const mediumItems = Array.from({ length: 15 }, (_, i) => `
    <fieldset class="form-row">
      <legend>Fieldset ${i}</legend>
      <input type="text" id="input-${i}-a" placeholder="Field A" />
      <input type="text" id="input-${i}-b" placeholder="Field B" ${i % 3 === 0 ? 'disabled' : ''} />
      <button type="button" id="btn-${i}" tabindex="${i % 5 === 0 ? 1 : 0}">Action ${i}</button>
      <div ${i % 4 === 0 ? 'inert' : ''} class="sub-block">
        <a href="#link-${i}">Sub Link ${i}</a>
        <input type="text" tabindex="-1" placeholder="Search" />
      </div>
    </fieldset>
  `).join('\n');

  const mediumHtml = `
    <!DOCTYPE html>
    <html>
      <body>
        <div id="conformance-root">
          <nav role="tablist">
            <button role="tab" id="tab-1" tabindex="0">Tab 1</button>
            <button role="tab" id="tab-2" tabindex="-1">Tab 2</button>
            <button role="tab" id="tab-3" tabindex="-1">Tab 3</button>
            <button role="tab" id="tab-4" tabindex="-1">Tab 4</button>
          </nav>
          <div id="modal-container" role="region">
            <header>
              <h1>Workspace Config</h1>
              <button id="help-btn">Help</button>
            </header>
            <main>
              ${mediumItems}
            </main>
          </div>
        </div>
      </body>
    </html>
  `;

  // Helper to generate Deeply Nested DOM (~800-1200 nodes)
  function buildDeepTree(depth: number, breadth: number): string {
    if (depth === 0) {
      return `
        <div class="leaf">
          <button class="leaf-btn">Action</button>
          <input type="text" class="leaf-input" />
          <a href="#leaf">Leaf</a>
        </div>
      `;
    }
    const children = Array.from({ length: breadth }, (_, i) => `
      <div class="branch-level-${depth} branch-${i}" ${i === 1 && depth === 4 ? 'inert' : ''} ${i === 2 && depth === 6 ? 'aria-hidden="true"' : ''}>
        <span class="label">Level ${depth} - ${i}</span>
        ${depth % 3 === 0 ? `<button tabindex="${depth}">Priority ${depth}</button>` : ''}
        ${depth % 4 === 0 ? `<input type="checkbox" />` : ''}
        ${buildDeepTree(depth - 1, breadth)}
      </div>
    `).join('\n');

    return `<div class="node-depth-${depth}">${children}</div>`;
  }

  const deepHtml = `
    <!DOCTYPE html>
    <html>
      <body>
        <div id="conformance-root">
          <div id="modal-container" role="application">
            <header>
              <h1>Deeply Nested Enterprise Hierarchy</h1>
            </header>
            ${buildDeepTree(7, 2)}
          </div>
        </div>
      </body>
    </html>
  `;

  async function benchmarkDom(html: string, name: string) {
    await page.setContent(html);

    const runs = 400;
    const result = await page.evaluate((runs) => {
      const discoverFocusables = (containerSelector: string) => {
        const containerEl = document.querySelector(containerSelector) as HTMLElement | null;
        if (!containerEl) return { candidatesCount: 0, orderedCount: 0, duration: 0 };

        const isVisible = (el: HTMLElement) => {
          return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) &&
            getComputedStyle(el).visibility !== 'hidden' &&
            getComputedStyle(el).display !== 'none';
        };

        const isInert = (el: HTMLElement) => {
          let curr: HTMLElement | null = el;
          while (curr) {
            if (curr.hasAttribute('inert') || (curr as unknown as { inert?: boolean }).inert === true) {
              return true;
            }
            curr = curr.parentElement;
          }
          return false;
        };

        const t0 = performance.now();

        const candidates = Array.from(
          containerEl.querySelectorAll<HTMLElement>(
            'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, object, embed, [contenteditable]:not([contenteditable="false"]), [tabindex]'
          )
        );

        const focusable = candidates.filter((el) => {
          if (el.hasAttribute('disabled') || (el as unknown as { disabled?: boolean }).disabled === true) {
            return false;
          }
          const tabIndexAttr = el.getAttribute('tabindex');
          if (tabIndexAttr !== null && parseInt(tabIndexAttr, 10) < 0) {
            return false;
          }
          if (isInert(el)) return false;
          if (el.getAttribute('aria-hidden') === 'true') return false;
          return isVisible(el);
        });

        const positiveTabIndex = focusable.filter((el) => {
          const ti = el.getAttribute('tabindex');
          return ti !== null && parseInt(ti, 10) > 0;
        });
        positiveTabIndex.sort((a, b) => {
          const aTi = parseInt(a.getAttribute('tabindex') || '0', 10);
          const bTi = parseInt(b.getAttribute('tabindex') || '0', 10);
          return aTi - bTi;
        });

        const zeroTabIndex = focusable.filter((el) => {
          const ti = el.getAttribute('tabindex');
          return ti === null || parseInt(ti, 10) === 0;
        });

        const ordered = [...positiveTabIndex, ...zeroTabIndex];
        ordered.forEach((el, idx) => {
          el.setAttribute('data-conformance-trap-idx', String(idx));
        });

        const t1 = performance.now();
        return {
          candidatesCount: candidates.length,
          orderedCount: ordered.length,
          duration: t1 - t0,
        };
      };

      // Warmup
      for (let i = 0; i < 20; i++) {
        discoverFocusables('#modal-container');
      }

      const durations: number[] = [];
      let lastCounts = { candidatesCount: 0, orderedCount: 0, duration: 0 };
      const totalStart = performance.now();
      for (let i = 0; i < runs; i++) {
        const res = discoverFocusables('#modal-container');
        durations.push(res.duration);
        lastCounts = res;
      }
      const totalEnd = performance.now();
      const nodeCount = document.querySelectorAll('*').length;
      return {
        durations,
        totalElapsed: totalEnd - totalStart,
        nodeCount,
        candidatesCount: lastCounts.candidatesCount,
        orderedCount: lastCounts.orderedCount,
      };
    }, runs);

    const metrics = calculateStats(result.durations, result.totalElapsed);
    return {
      name,
      nodeCount: result.nodeCount,
      candidateCount: result.candidatesCount,
      focusableCount: result.orderedCount,
      metrics,
    };
  }

  const small = await benchmarkDom(smallHtml, 'Small Dialog DOM (~25 nodes)');
  const medium = await benchmarkDom(mediumHtml, 'Medium Form DOM (~200 nodes)');
  const deeplyNested = await benchmarkDom(deepHtml, 'Deeply Nested DOM (~800 nodes, depth 8)');

  await page.close();

  return {
    trees: {
      small,
      medium,
      deeplyNested,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. WASM Fixture Initialization & Step Latency Benchmark
// ---------------------------------------------------------------------------

const FIXTURE_FRAMEWORKS = [
  { id: 'leptos', name: 'Leptos 0.7', port: 8081 },
  { id: 'dioxus', name: 'Dioxus 0.6', port: 8082 },
  { id: 'yew', name: 'Yew 0.21', port: 8083 },
];

export async function checkServerHealth(port: number): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) });
    return res.status === 200;
  } catch {
    return false;
  }
}

export async function ensureFixtureServers(): Promise<{ child?: ChildProcess; cleanup: () => Promise<void> }> {
  const allHealthy = await Promise.all(FIXTURE_FRAMEWORKS.map((f) => checkServerHealth(f.port)));
  if (allHealthy.every(Boolean)) {
    return { cleanup: async () => {} };
  }

  // Spawn serve-fixtures.ts
  const child = spawn('node', ['scripts/serve-fixtures.ts'], {
    stdio: 'ignore',
    detached: false,
    shell: false,
  });

  const timeoutMs = 12_000;
  const start = Date.now();
  let ready = false;

  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 250));
    const statuses = await Promise.all(FIXTURE_FRAMEWORKS.map((f) => checkServerHealth(f.port)));
    if (statuses.every(Boolean)) {
      ready = true;
      break;
    }
  }

  if (!ready) {
    if (process.platform === 'win32' && child.pid) {
      try {
        spawn('taskkill', ['/pid', child.pid.toString(), '/f', '/t']);
      } catch {}
    } else {
      child.kill();
    }
    throw new Error('Fixture servers failed to start within timeout');
  }

  return {
    child,
    cleanup: async () => {
      if (process.platform === 'win32' && child.pid) {
        try {
          spawn('taskkill', ['/pid', child.pid.toString(), '/f', '/t']);
        } catch {}
      } else {
        child.kill();
      }
    },
  };
}

export async function runWasmBenchmarks(browser: Browser): Promise<{
  wasmHandshake: WasmHandshakeBenchmark;
  stepLatency: StepLatencyBenchmark;
}> {
  const handshakeFrameworks: WasmHandshakeBenchmark['frameworks'] = {};
  const stepFrameworks: StepLatencyBenchmark['frameworks'] = {};

  for (const fw of FIXTURE_FRAMEWORKS) {
    const context = await browser.newContext();
    const page = await context.newPage();

    // 3A. Handshake Latency (Dialog route)
    const targetUrl = `http://127.0.0.1:${fw.port}/conformance?pattern=dialog`;

    // Cold Run
    const coldNavStart = performance.now();
    await page.goto(targetUrl);
    await page.waitForSelector('#conformance-root[data-conformance-ready="true"]', { timeout: 15_000 });
    const coldHandshakeEnd = performance.now();
    const domReadyTs = await page.evaluate(() => performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart);
    const coldHandshakeMs = round(coldHandshakeEnd - coldNavStart, 2);
    const coldWasmHydrationMs = round(Math.max(0, coldHandshakeMs - domReadyTs), 2);

    // Warm Runs (5 iterations)
    const warmHandshakeSamples: number[] = [];
    const warmHydrationSamples: number[] = [];

    for (let w = 0; w < 5; w++) {
      const t0 = performance.now();
      await page.reload();
      await page.waitForSelector('#conformance-root[data-conformance-ready="true"]', { timeout: 10_000 });
      const t1 = performance.now();
      const domTime = await page.evaluate(() => performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart);
      const totalTime = t1 - t0;
      warmHandshakeSamples.push(totalTime);
      warmHydrationSamples.push(Math.max(0, totalTime - domTime));
    }

    handshakeFrameworks[fw.id] = {
      frameworkName: fw.name,
      port: fw.port,
      coldHandshakeMs,
      coldWasmHydrationMs,
      warmHandshake: calculateStats(warmHandshakeSamples),
      warmWasmHydration: calculateStats(warmHydrationSamples),
    };

    // 3B. Interaction Step Replay Latency
    const openDialogSamples: number[] = [];
    const tabTraverseSamples: number[] = [];
    const escapeCloseSamples: number[] = [];
    const tabNavSamples: number[] = [];
    const tabWrapSamples: number[] = [];

    // Steps on Dialog
    for (let cycle = 0; cycle < 5; cycle++) {
      // Ensure initial closed state
      const trigger = page.locator('[data-conformance-role="trigger"]');
      await trigger.waitFor({ state: 'visible', timeout: 5000 });

      // Step 1: Open Dialog
      const tOpen0 = performance.now();
      await trigger.click();
      const dialog = page.locator('[data-conformance-role="dialog"]');
      await dialog.waitFor({ state: 'visible', timeout: 5000 });
      const firstField = page.locator('[data-conformance-role="first-field"]');
      await firstField.waitFor({ state: 'visible', timeout: 5000 });
      const tOpen1 = performance.now();
      openDialogSamples.push(tOpen1 - tOpen0);

      // Step 2: Tab Press (Focus Trapping to Close button)
      const tTab0 = performance.now();
      await page.keyboard.press('Tab');
      const closeBtn = page.locator('[data-conformance-role="close"]');
      await closeBtn.waitFor({ state: 'visible', timeout: 5000 });
      const tTab1 = performance.now();
      tabTraverseSamples.push(tTab1 - tTab0);

      // Step 3: Escape Close (Focus Restored to Trigger)
      const tEsc0 = performance.now();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden', timeout: 5000 });
      await trigger.waitFor({ state: 'visible', timeout: 5000 });
      const tEsc1 = performance.now();
      escapeCloseSamples.push(tEsc1 - tEsc0);
    }

    // Steps on Tabs
    const tabsUrl = `http://127.0.0.1:${fw.port}/conformance?pattern=tabs`;
    await page.goto(tabsUrl);
    await page.waitForSelector('#conformance-root[data-conformance-ready="true"]', { timeout: 10_000 });

    for (let cycle = 0; cycle < 5; cycle++) {
      const tab1 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-1"]');
      await tab1.click();

      // Step 4: Roving Tab (ArrowRight to Tab 2)
      const tNav0 = performance.now();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(
        () => document.activeElement?.getAttribute('data-conformance-id') === 'tab-2',
        { timeout: 5000 }
      );
      const tNav1 = performance.now();
      tabNavSamples.push(tNav1 - tNav0);

      // Step 5: Wrap-around Navigation (ArrowLeft back to Tab 1, ArrowLeft wraps to Tab 3)
      const tWrap0 = performance.now();
      await page.keyboard.press('ArrowLeft'); // back to tab 1
      await page.keyboard.press('ArrowLeft'); // wraps to tab 3
      await page.waitForFunction(
        () => document.activeElement?.getAttribute('data-conformance-id') === 'tab-3',
        { timeout: 5000 }
      );
      const tWrap1 = performance.now();
      tabWrapSamples.push(tWrap1 - tWrap0);
    }

    stepFrameworks[fw.id] = {
      frameworkName: fw.name,
      steps: {
        'dialog-open-and-focus': calculateStats(openDialogSamples),
        'dialog-tab-trap': calculateStats(tabTraverseSamples),
        'dialog-escape-restore': calculateStats(escapeCloseSamples),
        'tabs-roving-arrow-right': calculateStats(tabNavSamples),
        'tabs-wrap-arrow-left': calculateStats(tabWrapSamples),
      },
    };

    await context.close();
  }

  return {
    wasmHandshake: { frameworks: handshakeFrameworks },
    stepLatency: { frameworks: stepFrameworks },
  };
}

// ---------------------------------------------------------------------------
// 4. Formatting & Reporting
// ---------------------------------------------------------------------------

export function formatConsoleTables(report: BenchmarkReport): void {
  console.log('\n================================================================================');
  console.log('            RUST UI CONFORMANCE LAB — PERFORMANCE BENCHMARK SUITE');
  console.log('================================================================================');
  console.log(`Timestamp:   ${report.timestamp}`);
  console.log(`Node / V8:   ${report.environment.nodeVersion} / ${report.environment.v8Version}`);
  console.log(`OS / Arch:   ${report.environment.platform} ${report.environment.arch} (${report.environment.cpus} CPUs, ${report.environment.cpuModel})`);
  console.log('--------------------------------------------------------------------------------\n');

  // Table 1: Schema & Plan Validation
  console.log('1. SCHEMA COMPILATION & CORPUS PLAN VALIDATION THROUGHPUT');
  console.log('--------------------------------------------------------------------------------');
  const schemaRows = [
    {
      Target: 'Ajv Schema Compilation',
      Samples: report.schemaValidation.ajvCompilation.count,
      'Ops/Sec': report.schemaValidation.ajvCompilation.opsPerSec.toLocaleString('en-US'),
      'p50 (ms)': report.schemaValidation.ajvCompilation.p50,
      'p95 (ms)': report.schemaValidation.ajvCompilation.p95,
      'Mean (ms)': report.schemaValidation.ajvCompilation.mean,
    },
    ...Object.values(report.schemaValidation.individualPlans).map((p) => ({
      Target: `Validate: ${p.planName} (${p.sizeBytes} B)`,
      Samples: p.metrics.count,
      'Ops/Sec': p.metrics.opsPerSec.toLocaleString('en-US'),
      'p50 (ms)': p.metrics.p50,
      'p95 (ms)': p.metrics.p95,
      'Mean (ms)': p.metrics.mean,
    })),
    {
      Target: `Batch Parse+Validate (${report.schemaValidation.aggregateBatch.totalPlansPerBatch} plans)`,
      Samples: report.schemaValidation.aggregateBatch.batchMetrics.count,
      'Ops/Sec': `${report.schemaValidation.aggregateBatch.plansPerSecond.toLocaleString('en-US')} plans/s`,
      'p50 (ms)': report.schemaValidation.aggregateBatch.batchMetrics.p50,
      'p95 (ms)': report.schemaValidation.aggregateBatch.batchMetrics.p95,
      'Mean (ms)': report.schemaValidation.aggregateBatch.batchMetrics.mean,
    },
    {
      Target: 'Invalid Plan Rejection',
      Samples: report.schemaValidation.invalidPlanRejection.count,
      'Ops/Sec': report.schemaValidation.invalidPlanRejection.opsPerSec.toLocaleString('en-US'),
      'p50 (ms)': report.schemaValidation.invalidPlanRejection.p50,
      'p95 (ms)': report.schemaValidation.invalidPlanRejection.p95,
      'Mean (ms)': report.schemaValidation.invalidPlanRejection.mean,
    },
  ];
  console.table(schemaRows);

  // Table 2: Focus Traversal & DOM Discovery
  console.log('\n2. DYNAMIC SEQUENTIAL FOCUS TRAP DISCOVERY BENCHMARK');
  console.log('--------------------------------------------------------------------------------');
  const domRows = Object.values(report.focusTraversal.trees).map((t) => ({
    'DOM Scenario': t.name,
    'Total Nodes': t.nodeCount,
    Candidates: t.candidateCount,
    Focusable: t.focusableCount,
    'p50 (ms)': t.metrics.p50,
    'p95 (ms)': t.metrics.p95,
    'Mean (ms)': t.metrics.mean,
    'Traversals/s': t.metrics.opsPerSec.toLocaleString('en-US'),
  }));
  console.table(domRows);

  // Table 3: WASM Fixture Handshake
  if (report.wasmHandshake) {
    console.log('\n3. RUST WASM FIXTURE INITIALIZATION & HANDSHAKE LATENCY');
    console.log('--------------------------------------------------------------------------------');
    const wasmRows = Object.values(report.wasmHandshake.frameworks).map((f) => ({
      Framework: f.frameworkName,
      'Cold TTR (ms)': f.coldHandshakeMs,
      'Cold WASM Init (ms)': f.coldWasmHydrationMs,
      'Warm TTR p50 (ms)': f.warmHandshake.p50,
      'Warm TTR p95 (ms)': f.warmHandshake.p95,
      'Warm WASM Init p50': f.warmWasmHydration.p50,
      'Warm WASM Init p95': f.warmWasmHydration.p95,
    }));
    console.table(wasmRows);
  }

  // Table 4: Step Latency
  if (report.stepLatency) {
    console.log('\n4. APG INTERACTION STEP REPLAY LATENCY');
    console.log('--------------------------------------------------------------------------------');
    const stepRows: Array<Record<string, unknown>> = [];
    for (const fwData of Object.values(report.stepLatency.frameworks)) {
      for (const [stepName, metrics] of Object.entries(fwData.steps)) {
        stepRows.push({
          Framework: fwData.frameworkName,
          'Interaction Step': stepName,
          Runs: metrics.count,
          'p50 (ms)': metrics.p50,
          'p95 (ms)': metrics.p95,
          'Mean (ms)': metrics.mean,
        });
      }
    }
    console.table(stepRows);
  }

  console.log('\n================================================================================\n');
}

export function generateMarkdownReport(report: BenchmarkReport): string {
  let md = `# Performance Benchmarks — Rust UI Conformance Lab\n\n`;
  md += `**Execution Timestamp**: \`${report.timestamp}\`  \n`;
  md += `**Environment**: Node \`${report.environment.nodeVersion}\` / V8 \`${report.environment.v8Version}\` on \`${report.environment.platform} ${report.environment.arch}\` (${report.environment.cpus} CPUs, ${report.environment.cpuModel})\n\n`;

  md += `## 1. Schema Compilation & Test Plan Validation Throughput\n\n`;
  md += `| Target | Samples | Ops/Sec | p50 Latency (ms) | p95 Latency (ms) | Mean (ms) |\n`;
  md += `|:---|:---:|:---:|:---:|:---:|:---:|\n`;
  md += `| **Ajv Schema Compilation** | ${report.schemaValidation.ajvCompilation.count} | **${report.schemaValidation.ajvCompilation.opsPerSec.toLocaleString('en-US')}** | ${report.schemaValidation.ajvCompilation.p50} | ${report.schemaValidation.ajvCompilation.p95} | ${report.schemaValidation.ajvCompilation.mean} |\n`;

  for (const p of Object.values(report.schemaValidation.individualPlans)) {
    md += `| Validate: \`${p.planName}\` (${p.sizeBytes} B) | ${p.metrics.count} | ${p.metrics.opsPerSec.toLocaleString('en-US')} | ${p.metrics.p50} | ${p.metrics.p95} | ${p.metrics.mean} |\n`;
  }
  md += `| **Batch Parse + Validate (${report.schemaValidation.aggregateBatch.totalPlansPerBatch} plans)** | ${report.schemaValidation.aggregateBatch.batchMetrics.count} | **${report.schemaValidation.aggregateBatch.plansPerSecond.toLocaleString('en-US')} plans/s** | ${report.schemaValidation.aggregateBatch.batchMetrics.p50} | ${report.schemaValidation.aggregateBatch.batchMetrics.p95} | ${report.schemaValidation.aggregateBatch.batchMetrics.mean} |\n`;
  md += `| **Invalid Plan Rejection** | ${report.schemaValidation.invalidPlanRejection.count} | ${report.schemaValidation.invalidPlanRejection.opsPerSec.toLocaleString('en-US')} | ${report.schemaValidation.invalidPlanRejection.p50} | ${report.schemaValidation.invalidPlanRejection.p95} | ${report.schemaValidation.invalidPlanRejection.mean} |\n\n`;

  md += `## 2. Dynamic Sequential Focus Discovery Benchmark\n\n`;
  md += `Dynamic sequential focus traversal evaluated across three synthetic DOM structures using real browser evaluation:\n\n`;
  md += `| Scenario | Total DOM Nodes | Candidate Nodes | Focusable Elements | p50 (ms) | p95 (ms) | Mean (ms) | Traversals/Sec |\n`;
  md += `|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|\n`;
  for (const t of Object.values(report.focusTraversal.trees)) {
    md += `| **${t.name}** | ${t.nodeCount} | ${t.candidateCount} | ${t.focusableCount} | ${t.metrics.p50} | ${t.metrics.p95} | ${t.metrics.mean} | **${t.metrics.opsPerSec.toLocaleString('en-US')}** |\n`;
  }
  md += `\n`;

  if (report.wasmHandshake) {
    md += `## 3. Rust WASM Fixture Initialization & Handshake Latency\n\n`;
    md += `Measured against native Rust WebAssembly applications listening on local ports (Leptos \`:8081\`, Dioxus \`:8082\`, Yew \`:8083\`):\n\n`;
    md += `| Framework | Port | Cold TTR (ms) | Cold WASM Init (ms) | Warm TTR p50 (ms) | Warm TTR p95 (ms) | Warm WASM Init p50 (ms) |\n`;
    md += `|:---|:---:|:---:|:---:|:---:|:---:|:---:|\n`;
    for (const f of Object.values(report.wasmHandshake.frameworks)) {
      md += `| **${f.frameworkName}** | \`${f.port}\` | ${f.coldHandshakeMs} | ${f.coldWasmHydrationMs} | ${f.warmHandshake.p50} | ${f.warmHandshake.p95} | ${f.warmWasmHydration.p50} |\n`;
    }
    md += `\n`;
  }

  if (report.stepLatency) {
    md += `## 4. APG Interaction Step Replay Latency\n\n`;
    md += `| Framework | Interaction Step | Samples | p50 Latency (ms) | p95 Latency (ms) | Mean Latency (ms) |\n`;
    md += `|:---|:---|:---:|:---:|:---:|:---:|\n`;
    for (const fwData of Object.values(report.stepLatency.frameworks)) {
      for (const [stepName, metrics] of Object.entries(fwData.steps)) {
        md += `| **${fwData.frameworkName}** | \`${stepName}\` | ${metrics.count} | ${metrics.p50} | ${metrics.p95} | ${metrics.mean} |\n`;
      }
    }
    md += `\n`;
  }

  md += `> **Methodology**: Throughput and latency metrics derive directly from high-resolution microsecond timers (\`performance.now()\`) across real Playwright Chromium browser executions and Ajv validator compilation loops. Zero arithmetic mock numbers.\n`;

  return md;
}

// ---------------------------------------------------------------------------
// Main Benchmark Runner
// ---------------------------------------------------------------------------

export async function runBenchmarks(): Promise<BenchmarkReport> {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const corpusDir = path.join(projectRoot, 'corpus');
  const schemaPath = path.join(projectRoot, 'schemas', 'conformance-test-plan.schema.json');
  const artifactsDir = path.join(projectRoot, 'artifacts');

  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }

  const cpus = os.cpus();
  const environment = {
    nodeVersion: process.version,
    v8Version: process.versions.v8,
    platform: process.platform,
    arch: process.arch,
    cpus: cpus.length,
    cpuModel: cpus[0]?.model || 'Unknown',
    totalMemoryMb: Math.round(os.totalmem() / (1024 * 1024)),
  };

  console.log('[benchmark] Starting Schema & Plan Validation benchmark...');
  const schemaValidation = runSchemaValidationBenchmark(corpusDir, schemaPath);

  console.log('[benchmark] Launching Chromium for DOM Discovery & WASM Fixture benchmarks...');
  const browser = await chromium.launch({ headless: true });

  let focusTraversal: FocusTraversalBenchmark;
  let wasmHandshake: WasmHandshakeBenchmark | undefined;
  let stepLatency: StepLatencyBenchmark | undefined;

  try {
    console.log('[benchmark] Executing Dynamic Sequential Focus Discovery benchmark...');
    focusTraversal = await runFocusTraversalBenchmark(browser);

    console.log('[benchmark] Checking WASM Fixture servers...');
    let serverCleanup: (() => Promise<void>) | null = null;
    try {
      const serverSetup = await ensureFixtureServers();
      serverCleanup = serverSetup.cleanup;

      console.log('[benchmark] Running WASM Fixture Handshake & Step Latency benchmarks...');
      const wasmResults = await runWasmBenchmarks(browser);
      wasmHandshake = wasmResults.wasmHandshake;
      stepLatency = wasmResults.stepLatency;
    } catch (err) {
      console.warn(`[benchmark] WASM Fixture benchmarks skipped or encountered an error: ${(err as Error).message}`);
    } finally {
      if (serverCleanup) {
        await serverCleanup();
      }
    }
  } finally {
    await browser.close();
  }

  const report: BenchmarkReport = {
    timestamp: new Date().toISOString(),
    version: '0.1.0',
    environment,
    schemaValidation,
    focusTraversal,
    wasmHandshake,
    stepLatency,
  };

  // Write outputs
  const jsonPath = path.join(artifactsDir, 'benchmarks.json');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`[benchmark] Saved JSON results to: ${jsonPath}`);

  const mdReport = generateMarkdownReport(report);
  const mdPath = path.join(artifactsDir, 'benchmarks.md');
  fs.writeFileSync(mdPath, mdReport, 'utf-8');
  console.log(`[benchmark] Saved Markdown report to: ${mdPath}`);

  formatConsoleTables(report);

  return report;
}

// ---------------------------------------------------------------------------
// Direct Execution CLI Entry
// ---------------------------------------------------------------------------

const isMainModule =
  process.argv[1] &&
  (process.argv[1] === fileURLToPath(import.meta.url) ||
    process.argv[1].endsWith('benchmark.ts') ||
    process.argv[1].endsWith('benchmark.js'));

if (isMainModule) {
  runBenchmarks().catch((err) => {
    console.error('[benchmark] Fatal error during benchmarking:', err);
    process.exit(1);
  });
}
