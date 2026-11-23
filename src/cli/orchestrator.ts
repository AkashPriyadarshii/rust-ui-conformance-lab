import * as fs from 'node:fs';
import * as path from 'node:path';
import { chromium, firefox, webkit, type BrowserType } from '@playwright/test';
import { TestPlanInterpreter } from '../runner/interpreter.js';
import type { ConformanceTestPlan } from '../runner/types.js';
import { PACKAGE_ROOT, type ValidatedRunOptions } from './args.js';
import {
  reportError,
  printRunHeader,
  printTestStart,
  printTestPass,
  printTestFail,
  printRunSummary,
  type TestResultEntry,
  type CliRunOutput,
} from './reporter.js';

export const CORPUS_DIR = path.join(PACKAGE_ROOT, 'corpus');

export function listAvailablePatterns(): void {
  const corpusDir = CORPUS_DIR;
  if (!fs.existsSync(corpusDir)) {
    console.error(`Error: bundled corpus not found at ${corpusDir}. Reinstall the package.`);
    return;
  }

  const files = fs.readdirSync(corpusDir).filter((f) => f.endsWith('.json'));
  console.log('\nAvailable W3C APG Test Plans:');
  for (const file of files) {
    try {
      const content = JSON.parse(fs.readFileSync(path.join(corpusDir, file), 'utf-8')) as ConformanceTestPlan;
      console.log(`  - ${content.patternId.padEnd(25)} : ${content.title} (${content.tests.length} tests)`);
    } catch {
      console.log(`  - ${file.replace('.json', '')}`);
    }
  }
  console.log('');
}

export function resolvePatternPlanPath(patternArg: string): string {
  // 1. Direct path check
  if (fs.existsSync(patternArg)) {
    return path.resolve(patternArg);
  }

  // 2. Bundled corpus shipped with the package
  const directCorpus = path.join(CORPUS_DIR, `${patternArg}.json`);
  if (fs.existsSync(directCorpus)) {
    return directCorpus;
  }

  // 3. corpus/ inside the current working directory
  const localCorpus = path.resolve(process.cwd(), 'corpus', `${patternArg}.json`);
  if (fs.existsSync(localCorpus)) {
    return localCorpus;
  }

  // 4. Scan bundled and local corpus files for a matching patternId
  for (const corpusDir of [CORPUS_DIR, path.resolve(process.cwd(), 'corpus')]) {
    if (!fs.existsSync(corpusDir)) continue;
    const files = fs.readdirSync(corpusDir).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const fullPath = path.join(corpusDir, file);
      try {
        const raw = fs.readFileSync(fullPath, 'utf-8');
        const plan = JSON.parse(raw) as { patternId?: string };
        if (plan.patternId === patternArg) {
          return fullPath;
        }
      } catch {
        // Continue searching
      }
    }
  }

  throw new Error(
    `Pattern "${patternArg}" not found. Run "rust-ui-conformance --list-patterns" to view available patterns.`
  );
}

export function getBrowserEngine(engineName: string): BrowserType {
  const normalized = engineName.trim().toLowerCase();
  switch (normalized) {
    case 'chromium':
    case 'chrome':
      return chromium;
    case 'firefox':
    case 'gecko':
      return firefox;
    case 'webkit':
    case 'safari':
      return webkit;
    default:
      throw new Error(`Unsupported browser engine: "${engineName}". Allowed values: chromium, firefox, webkit.`);
  }
}

export async function orchestratePlanExecution(options: ValidatedRunOptions): Promise<number> {
  const isJson = options.format === 'json';

  let planPath: string;
  try {
    planPath = resolvePatternPlanPath(options.pattern);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    reportError(message, isJson);
    return 1;
  }

  let browserEngine: BrowserType;
  try {
    browserEngine = getBrowserEngine(options.browser);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    reportError(message, isJson);
    return 1;
  }

  let interpreter: TestPlanInterpreter;
  try {
    interpreter = new TestPlanInterpreter(planPath, {
      readyTimeoutMs: options.timeout,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    reportError(`Cannot load plan "${planPath}": ${message}`, isJson);
    return 2;
  }

  const startTime = Date.now();
  const testResults: TestResultEntry[] = [];

  printRunHeader(
    {
      patternTitle: interpreter.plan.title,
      patternId: interpreter.plan.patternId,
      targetUrl: options.url,
      browser: options.browser,
      isHeadless: options.headless,
      timeoutMs: options.timeout,
      testCount: interpreter.plan.tests.length,
    },
    options.format
  );

  let browserInstance: Awaited<ReturnType<BrowserType['launch']>> | null = null;
  const closeOnSignal = async (signal: string) => {
    if (browserInstance) await browserInstance.close().catch(() => undefined);
    console.error(`\nInterrupted (${signal}).`);
    process.exit(130);
  };
  process.once('SIGINT', () => void closeOnSignal('SIGINT'));
  process.once('SIGTERM', () => void closeOnSignal('SIGTERM'));

  try {
    browserInstance = await browserEngine.launch({ headless: options.headless });
    const context = await browserInstance.newContext();
    const page = await context.newPage();

    let currentIndex = 0;
    for (const testCase of interpreter.plan.tests) {
      currentIndex++;
      const testStart = Date.now();
      printTestStart(currentIndex, interpreter.plan.tests.length, testCase.testId, options.format);

      try {
        await interpreter.executeTestCase(page, testCase, options.url);
        const testDuration = Date.now() - testStart;
        testResults.push({
          testId: testCase.testId,
          title: testCase.title,
          status: 'passed',
          durationMs: testDuration,
        });
        printTestPass(testDuration, options.format);
      } catch (testErr: unknown) {
        const testDuration = Date.now() - testStart;
        const errMessage = testErr instanceof Error ? testErr.message : String(testErr);
        testResults.push({
          testId: testCase.testId,
          title: testCase.title,
          status: 'failed',
          durationMs: testDuration,
          error: errMessage,
        });
        printTestFail(testDuration, errMessage, options.format);
      }
    }

    await context.close();
  } catch (launchErr: unknown) {
    const message = launchErr instanceof Error ? launchErr.message : String(launchErr);
    if (isJson) {
      console.log(JSON.stringify({ error: message, passed: false }));
    } else {
      console.error(`Browser Execution Error: ${message}`);
    }
    return 1;
  } finally {
    if (browserInstance) {
      await browserInstance.close();
    }
  }

  const totalDuration = Date.now() - startTime;
  const passedCount = testResults.filter((r) => r.status === 'passed').length;
  const failedCount = testResults.filter((r) => r.status === 'failed').length;
  const totalCount = testResults.length;
  const passPercentage = totalCount > 0 ? (passedCount / totalCount) * 100 : 0;
  const isAllPassed = failedCount === 0 && totalCount > 0;

  const output: CliRunOutput = {
    pattern: interpreter.plan.patternId,
    patternTitle: interpreter.plan.title,
    targetUrl: options.url,
    browser: options.browser,
    passed: isAllPassed,
    durationMs: totalDuration,
    summary: {
      total: totalCount,
      passed: passedCount,
      failed: failedCount,
      passPercentage: Math.round(passPercentage * 10) / 10,
    },
    tests: testResults,
  };

  printRunSummary(output, options.format);
  return isAllPassed ? 0 : 1;
}
