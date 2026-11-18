import * as fs from 'node:fs';
import * as path from 'node:path';

interface Matrix {
  generatedAt: string;
  summary: {
    totalChecks: number;
    passed: number;
    failed: number;
    passPercentage: number;
    status: string;
    runAt: string;
    durationMs: number;
    enginesConfigured: string[];
  };
  frameworks: Record<string, { name: string; version: string; implementedPatterns: string[] }>;
  patterns: Record<
    string,
    { name: string; w3cSpec: string; wcagCriteria: string[]; corpusCases: number; total: number; passed: number; failed: number; score: number | null }
  >;
}

function cell(value: string | number): string {
  return String(value).replace(/\|/g, '\\|');
}

export function generatePrSummary(): void {
  const root = process.cwd();
  const matrixPath = path.resolve(root, 'artifacts/conformance-matrix.json');
  const outPath = path.resolve(root, 'artifacts/pr-summary.md');

  if (!fs.existsSync(matrixPath)) {
    console.error(`Missing matrix at ${matrixPath}. Run scripts/extract-matrix.ts first.`);
    process.exit(1);
  }

  const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf-8')) as Matrix;
  const s = matrix.summary;
  const verdict = s.failed === 0 ? 'All checks passed' : `${s.failed} check(s) failed`;
  const lines: string[] = [];

  lines.push('## Rust UI Conformance', '');
  lines.push(`**${verdict}** (${s.passed}/${s.totalChecks} checks, ${s.passPercentage}%)`);
  lines.push('');
  lines.push(`Run \`${s.runAt}\`, ${(s.durationMs / 1000).toFixed(1)}s, engines configured: ${s.enginesConfigured.join(', ')}.`);
  lines.push('');
  lines.push('| Pattern | Corpus cases | Checks | Passed | Score | ' + Object.values(matrix.frameworks).map((f) => `${cell(f.name)} ${cell(f.version)}`).join(' | ') + ' |');
  lines.push('| --- | --- | --- | --- | --- | ' + Object.values(matrix.frameworks).map(() => '---').join(' | ') + ' |');

  for (const [id, p] of Object.entries(matrix.patterns)) {
    const fixtureCells = Object.values(matrix.frameworks).map((f) => (f.implementedPatterns.includes(id) ? 'fixture' : 'none'));
    const score = p.score === null ? 'n/a' : `${p.score}%`;
    lines.push(`| ${cell(p.name)} | ${p.corpusCases} | ${p.total} | ${p.passed} | ${score} | ${fixtureCells.join(' | ')} |`);
  }

  lines.push('');
  lines.push('`fixture` means the crate contains an implementation of that pattern, not that the browser run drove that build.');
  lines.push('');
  lines.push('Full report: https://akashpriyadarshii.github.io/rust-ui-conformance-lab/');
  lines.push('');

  fs.writeFileSync(outPath, lines.join('\n'), 'utf-8');
  console.log(`Wrote ${outPath}`);
}

generatePrSummary();
