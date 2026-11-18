#!/usr/bin/env node

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distSrcCli = path.resolve(__dirname, '../dist/src/cli.js');
const distCli = path.resolve(__dirname, '../dist/cli.js');
const srcCli = path.resolve(__dirname, '../src/cli.ts');

let runCli;

if (fs.existsSync(distSrcCli)) {
  const mod = await import(pathToFileURL(distSrcCli).href);
  runCli = mod.runCli;
} else if (fs.existsSync(distCli)) {
  const mod = await import(pathToFileURL(distCli).href);
  runCli = mod.runCli;
} else if (fs.existsSync(srcCli)) {
  const mod = await import(pathToFileURL(srcCli).href);
  runCli = mod.runCli;
} else {
  console.error('Error: Conformance CLI module not found. Please run "npm run build".');
  process.exit(1);
}

runCli(process.argv.slice(2)).then((code) => {
  process.exit(code);
}).catch((err) => {
  console.error('Fatal CLI Error:', err);
  process.exit(1);
});
