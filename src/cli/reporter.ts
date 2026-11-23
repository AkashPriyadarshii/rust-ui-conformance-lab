export type OutputFormat = 'pretty' | 'json' | 'compact' | 'text';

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

export interface RunHeaderInfo {
  patternTitle: string;
  patternId: string;
  targetUrl: string;
  browser: string;
  isHeadless: boolean;
  timeoutMs: number;
  testCount: number;
}

export function reportError(message: string, isJson: boolean, prefix = 'Error: '): void {
  if (isJson) {
    console.log(JSON.stringify({ error: message, passed: false }));
  } else {
    const formatted = message.startsWith('Error:') || message.startsWith('Browser Execution Error:')
      ? message
      : `${prefix}${message}`;
    console.error(formatted);
  }
}

export function printRunHeader(header: RunHeaderInfo, format: OutputFormat): void {
  if (format === 'pretty' || format === 'text') {
    console.log('============================================================');
    console.log('W3C APG Conformance Test Runner');
    console.log(`Pattern : ${header.patternTitle} (${header.patternId})`);
    console.log(`Target  : ${header.targetUrl}`);
    console.log(`Browser : ${header.browser} (headless: ${header.isHeadless})`);
    console.log(`Timeout : ${header.timeoutMs}ms`);
    console.log('============================================================');
    console.log(`Executing ${header.testCount} conformance test sequence(s)...\n`);
  } else if (format === 'compact') {
    console.log(`[ruic] ${header.patternId} (${header.testCount} tests) -> ${header.targetUrl} [${header.browser}]`);
  }
}

export function printTestStart(currentIndex: number, total: number, testId: string, format: OutputFormat): void {
  if (format === 'pretty' || format === 'text') {
    process.stdout.write(`  [${currentIndex}/${total}] ${testId}: `);
  }
}

export function printTestPass(durationMs: number, format: OutputFormat): void {
  if (format === 'pretty' || format === 'text') {
    console.log(`\x1b[32mPASS\x1b[0m (${durationMs}ms)`);
  } else if (format === 'compact') {
    console.log(`  ✔ PASS (${durationMs}ms)`);
  }
}

export function printTestFail(durationMs: number, errMessage: string, format: OutputFormat): void {
  if (format === 'pretty' || format === 'text') {
    console.log(`\x1b[31mFAIL\x1b[0m (${durationMs}ms)`);
    const indentedError = errMessage
      .split('\n')
      .map((line) => `      ${line}`)
      .join('\n');
    console.log(indentedError);
  } else if (format === 'compact') {
    const firstLine = errMessage.split('\n')[0];
    console.log(`  ✖ FAIL (${durationMs}ms): ${firstLine}`);
  }
}

export function formatCompactSummary(output: CliRunOutput): string {
  const statusStr = output.passed ? 'OK' : 'FAILED';
  return `[ruic] ${output.pattern}: ${output.summary.passed}/${output.summary.total} passed (${output.summary.passPercentage}%) in ${output.durationMs}ms [${statusStr}]`;
}

export function printRunSummary(output: CliRunOutput, format: OutputFormat): void {
  if (format === 'json') {
    console.log(JSON.stringify(output, null, 2));
  } else if (format === 'compact') {
    console.log('\n' + formatCompactSummary(output) + '\n');
  } else {
    const isAllPassed = output.passed;
    const { total, passed, failed, passPercentage } = output.summary;

    console.log('\n============================================================');
    console.log(`Run Summary: ${isAllPassed ? '\x1b[32mALL TESTS PASSED\x1b[0m' : '\x1b[31mCONFORMANCE FAILURES DETECTED\x1b[0m'}`);
    console.log(`Total: ${total} | Passed: \x1b[32m${passed}\x1b[0m | Failed: ${failed > 0 ? '\x1b[31m' : '\x1b[32m'}${failed}\x1b[0m | Rate: ${passPercentage.toFixed(1)}%`);
    console.log(`Duration: ${output.durationMs}ms`);
    console.log('============================================================\n');
  }
}
