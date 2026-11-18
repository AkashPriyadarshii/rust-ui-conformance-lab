import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, firefox, webkit, type BrowserType } from '@playwright/test';
import { TestPlanInterpreter } from './runner/interpreter.js';
import type { ConformanceTestPlan, TestCase } from './runner/types.js';

export interface CliOptions {
  url?: string;
  pattern?: string;
  browser?: string;
  timeout?: number;
  format?: 'pretty' | 'json';
  headless?: boolean;
  listPatterns?: boolean;
  help?: boolean;
  version?: boolean;
}

export interface TestResultEntry {
  testId: string;
  title: string;
  status: 'passed' | 'failed';
  durationMs: number;
  error?: string;
}

export interface CliRunOutput {
  pattern: string;
  patternTitle: string;
  targetUrl: string;
  browser: string;
  passed: boolean;
  durationMs: number;
  summary: {
    total: number;
    passed: number;
    failed: number;
    passPercentage: number;
  };
  tests: TestResultEntry[];
}

const PACKAGE_VERSION = '0.1.0';

export function printHelp(): void {
  console.log(`
W3C APG & WCAG Conformance Test Runner for Rust UI Frameworks

Usage:
  rust-ui-conformance --url <URL> --pattern <pattern-id> [options]

Options:
  -u, --url <URL>           Target URL or file path of the component (required)
  -p, --pattern <id|path>   Pattern identifier (e.g. dialog-modal) or JSON file path (required)
  -b, --browser <engine>    Browser engine: chromium | firefox | webkit (default: chromium)
  -t, --timeout <ms>        Readiness and action timeout in milliseconds (default: 15000)
  -f, --format <format>     Output format: pretty | json (default: pretty)
      --headless            Run browser in headless mode (default: true)
      --no-headless         Run browser in headed mode (interactive debug)
      --list-patterns       List all available built-in W3C APG test plans
  -h, --help                Show this help message
  -v, --version             Show CLI version

Examples:
  $ rust-ui-conformance --url http://localhost:8080 --pattern dialog-modal
  $ rust-ui-conformance -u http://127.0.0.1:3000/tabs -p tabs-automatic -b firefox
  $ rust-ui-conformance -u file:///path/to/stub.html -p corpus/dialog-modal.json --format json
`);
}

export function listAvailablePatterns(): void {
  const corpusDir = path.resolve(process.cwd(), 'corpus');
  if (!fs.existsSync(corpusDir)) {
    console.error('No corpus directory found in current working directory.');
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

  // 2. Relative to corpus directory
  const corpusDir = path.resolve(process.cwd(), 'corpus');
  const directCorpus = path.join(corpusDir, `${patternArg}.json`);
  if (fs.existsSync(directCorpus)) {
    return directCorpus;
  }

  // 3. Scan corpus files for matching patternId
  if (fs.existsSync(corpusDir)) {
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

export async function runCli(args: string[] = process.argv.slice(2)): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      url: { type: 'string', short: 'u' },
      pattern: { type: 'string', short: 'p' },
      browser: { type: 'string', short: 'b', default: 'chromium' },
      timeout: { type: 'string', short: 't', default: '15000' },
      format: { type: 'string', short: 'f', default: 'pretty' },
      headless: { type: 'boolean', default: true },
      'no-headless': { type: 'boolean' },
      'list-patterns': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
    strict: false,
    allowPositionals: true,
  });

  if (values.version) {
    console.log(`rust-ui-conformance v${PACKAGE_VERSION}`);
    return 0;
  }

  if (values.help) {
    printHelp();
    return 0;
  }

  if (values['list-patterns']) {
    listAvailablePatterns();
    return 0;
  }

  const url = typeof values.url === 'string' ? values.url : undefined;
  const pattern = typeof values.pattern === 'string' ? values.pattern : undefined;

  if (!url || !pattern) {
    console.error('Error: Both --url and --pattern arguments are required.\n');
    printHelp();
    return 1;
  }

  const browserName = typeof values.browser === 'string' ? values.browser.toLowerCase() : 'chromium';
  const timeoutMs = parseInt(typeof values.timeout === 'string' ? values.timeout : '15000', 10);
  const isHeadless = Boolean(values['no-headless'] ? false : (values.headless ?? true));
  const format = (typeof values.format === 'string' ? values.format.toLowerCase() : 'pretty') === 'json' ? 'json' : 'pretty';

  let planPath: string;
  try {
    planPath = resolvePatternPlanPath(pattern);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (format === 'json') {
      console.log(JSON.stringify({ error: message, passed: false }));
    } else {
      console.error(`Error: ${message}`);
    }
    return 1;
  }

  let browserEngine: BrowserType;
  try {
    browserEngine = getBrowserEngine(browserName);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (format === 'json') {
      console.log(JSON.stringify({ error: message, passed: false }));
    } else {
      console.error(`Error: ${message}`);
    }
    return 1;
  }

  const interpreter = new TestPlanInterpreter(planPath, {
    readyTimeoutMs: timeoutMs,
  });

  const startTime = Date.now();
  const testResults: TestResultEntry[] = [];

  if (format === 'pretty') {
    console.log('============================================================');
    console.log('W3C APG Conformance Test Runner');
    console.log(`Pattern : ${interpreter.plan.title} (${interpreter.plan.patternId})`);
    console.log(`Target  : ${url}`);
    console.log(`Browser : ${browserName} (headless: ${isHeadless})`);
    console.log(`Timeout : ${timeoutMs}ms`);
    console.log('============================================================');
    console.log(`Executing ${interpreter.plan.tests.length} conformance test sequence(s)...\n`);
  }

  let browserInstance = null;
  try {
    browserInstance = await browserEngine.launch({ headless: isHeadless });
    const context = await browserInstance.newContext();
    const page = await context.newPage();

    let currentIndex = 0;
    for (const testCase of interpreter.plan.tests) {
      currentIndex++;
      const testStart = Date.now();
      if (format === 'pretty') {
        process.stdout.write(`  [${currentIndex}/${interpreter.plan.tests.length}] ${testCase.testId}: `);
      }

      try {
        await interpreter.executeTestCase(page, testCase, url);
        const testDuration = Date.now() - testStart;
        testResults.push({
          testId: testCase.testId,
          title: testCase.title,
          status: 'passed',
          durationMs: testDuration,
        });

        if (format === 'pretty') {
          console.log(`\x1b[32mPASS\x1b[0m (${testDuration}ms)`);
        }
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

        if (format === 'pretty') {
          console.log(`\x1b[31mFAIL\x1b[0m (${testDuration}ms)`);
          const indentedError = errMessage
            .split('\n')
            .map((line) => `      ${line}`)
            .join('\n');
          console.log(indentedError);
        }
      }
    }

    await context.close();
  } catch (launchErr: unknown) {
    const message = launchErr instanceof Error ? launchErr.message : String(launchErr);
    if (format === 'json') {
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

  if (format === 'json') {
    const output: CliRunOutput = {
      pattern: interpreter.plan.patternId,
      patternTitle: interpreter.plan.title,
      targetUrl: url,
      browser: browserName,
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
    console.log(JSON.stringify(output, null, 2));
  } else {
    console.log('\n============================================================');
    console.log(`Run Summary: ${isAllPassed ? '\x1b[32mALL TESTS PASSED\x1b[0m' : '\x1b[31mCONFORMANCE FAILURES DETECTED\x1b[0m'}`);
    console.log(`Total: ${totalCount} | Passed: \x1b[32m${passedCount}\x1b[0m | Failed: ${failedCount > 0 ? '\x1b[31m' : '\x1b[32m'}${failedCount}\x1b[0m | Rate: ${passPercentage.toFixed(1)}%`);
    console.log(`Duration: ${totalDuration}ms`);
    console.log('============================================================\n');
  }

  return isAllPassed ? 0 : 1;
}

// Direct execution entrypoint
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('src/cli.ts')) {
  runCli().then((code) => {
    process.exit(code);
  });
}
