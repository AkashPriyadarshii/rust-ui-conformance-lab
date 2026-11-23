import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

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

export interface ValidatedRunOptions {
  url: string;
  pattern: string;
  browser: string;
  timeout: number;
  format: 'pretty' | 'json';
  headless: boolean;
}

export type CliParseResult =
  | { kind: 'version'; version: string }
  | { kind: 'help' }
  | { kind: 'list-patterns' }
  | { kind: 'run'; options: ValidatedRunOptions }
  | { kind: 'error'; message: string; exitCode: number; isJson: boolean; showHelp?: boolean };

export function findPackageRoot(start: string): string {
  let dir = start;
  for (;;) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return start;
    dir = parent;
  }
}

export const PACKAGE_ROOT = findPackageRoot(path.dirname(fileURLToPath(import.meta.url)));

export function readPackageVersion(pkgRoot: string = PACKAGE_ROOT): string {
  try {
    const raw = fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf-8');
    const version = (JSON.parse(raw) as { version?: string }).version;
    return version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export const PACKAGE_VERSION = readPackageVersion();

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

export function parseCliArgs(args: string[] = process.argv.slice(2)): CliParseResult {
  const wantsJson = args.includes('--format') && args.includes('json');

  let values: ReturnType<typeof parseArgs>['values'];
  try {
    ({ values } = parseArgs({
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
      strict: true,
      allowPositionals: true,
    }));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      kind: 'error',
      message: `${message}. Run "ruic --help" for usage.`,
      exitCode: 2,
      isJson: wantsJson,
    };
  }

  if (values.version) {
    return { kind: 'version', version: PACKAGE_VERSION };
  }

  if (values.help) {
    return { kind: 'help' };
  }

  if (values['list-patterns']) {
    return { kind: 'list-patterns' };
  }

  const url = typeof values.url === 'string' ? values.url : undefined;
  const pattern = typeof values.pattern === 'string' ? values.pattern : undefined;

  if (!url || !pattern) {
    return {
      kind: 'error',
      message: 'Error: both --url and --pattern are required.\n',
      exitCode: 2,
      isJson: false,
      showHelp: true,
    };
  }

  const browserName = typeof values.browser === 'string' ? values.browser.toLowerCase() : 'chromium';
  const timeoutMs = Number.parseInt(typeof values.timeout === 'string' ? values.timeout : '15000', 10);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return {
      kind: 'error',
      message: `Invalid --timeout "${String(values.timeout)}": pass a positive number of milliseconds.`,
      exitCode: 2,
      isJson: wantsJson,
    };
  }

  const isHeadless = Boolean(values['no-headless'] ? false : (values.headless ?? true));
  const rawFormat = typeof values.format === 'string' ? values.format.toLowerCase() : 'pretty';
  if (rawFormat !== 'pretty' && rawFormat !== 'json') {
    return {
      kind: 'error',
      message: `Invalid --format "${rawFormat}": use pretty or json.`,
      exitCode: 2,
      isJson: wantsJson,
    };
  }

  return {
    kind: 'run',
    options: {
      url,
      pattern,
      browser: browserName,
      timeout: timeoutMs,
      format: rawFormat,
      headless: isHeadless,
    },
  };
}
