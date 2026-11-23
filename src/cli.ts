import { parseCliArgs, printHelp } from './cli/args.js';
import { orchestratePlanExecution, listAvailablePatterns } from './cli/orchestrator.js';
import { reportError } from './cli/reporter.js';

export * from './cli/args.js';
export * from './cli/reporter.js';
export * from './cli/orchestrator.js';

export async function runCli(args: string[] = process.argv.slice(2)): Promise<number> {
  const parsed = parseCliArgs(args);

  switch (parsed.kind) {
    case 'version':
      console.log(`rust-ui-conformance v${parsed.version}`);
      return 0;

    case 'help':
      printHelp();
      return 0;

    case 'list-patterns':
      listAvailablePatterns();
      return 0;

    case 'error':
      if (parsed.showHelp) {
        console.error(parsed.message);
        printHelp();
      } else {
        reportError(parsed.message, parsed.isJson);
      }
      return parsed.exitCode;

    case 'run':
      return orchestratePlanExecution(parsed.options);
  }
}

export const main = runCli;

// Direct execution entrypoint
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('src/cli.ts')) {
  runCli().then((code) => {
    process.exit(code);
  });
}
