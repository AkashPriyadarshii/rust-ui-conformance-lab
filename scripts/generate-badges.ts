import * as fs from 'node:fs';
import * as path from 'node:path';

interface Matrix {
  summary: { totalChecks: number; passed: number; failed: number; passPercentage: number };
  patterns: Record<string, { name: string; total: number; passed: number; score: number | null }>;
}

function colorForScore(score: number): string {
  if (score >= 95) return '#44cc11';
  if (score >= 90) return '#97ca00';
  if (score >= 80) return '#dfb317';
  if (score >= 70) return '#fe7d37';
  return '#e05d44';
}

function textWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    if (/[ijl\s.,':;!]/.test(ch)) width += 4.5;
    else if (/[mwMW@%#]/.test(ch)) width += 9.5;
    else if (/[A-Z]/.test(ch)) width += 7.5;
    else width += 6.5;
  }
  return Math.ceil(width);
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function shield(label: string, message: string, color: string): string {
  const leftWidth = textWidth(label) + 20;
  const rightWidth = textWidth(message) + 20;
  const total = leftWidth + rightWidth;
  const leftCenter = Math.round(leftWidth / 2) * 10;
  const rightCenter = (leftWidth + Math.round(rightWidth / 2)) * 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="20" role="img" aria-label="${escapeXml(label)}: ${escapeXml(message)}">
  <title>${escapeXml(label)}: ${escapeXml(message)}</title>
  <rect width="${leftWidth}" height="20" fill="#555"/>
  <rect x="${leftWidth}" width="${rightWidth}" height="20" fill="${color}"/>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="110" text-rendering="geometricPrecision">
    <text x="${leftCenter}" y="140" transform="scale(.1)">${escapeXml(label)}</text>
    <text x="${rightCenter}" y="140" transform="scale(.1)">${escapeXml(message)}</text>
  </g>
</svg>
`;
}

export function generateBadges(): void {
  const root = process.cwd();
  const matrixPath = path.resolve(root, 'artifacts/conformance-matrix.json');
  const badgesDir = path.resolve(root, 'artifacts/badges');

  if (!fs.existsSync(matrixPath)) {
    console.error(`Missing matrix at ${matrixPath}. Run scripts/extract-matrix.ts first.`);
    process.exit(1);
  }
  fs.mkdirSync(badgesDir, { recursive: true });

  const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf-8')) as Matrix;
  const s = matrix.summary;
  const files: string[] = [];
  const write = (name: string, label: string, message: string, color: string): void => {
    fs.writeFileSync(path.join(badgesDir, name), shield(label, message, color), 'utf-8');
    files.push(name);
  };

  const summary = shield('APG conformance', `${s.passed}/${s.totalChecks} checks`, colorForScore(s.passPercentage));
  fs.writeFileSync(path.join(badgesDir, 'conformance-summary.svg'), summary, 'utf-8');
  fs.writeFileSync(path.join(badgesDir, 'summary.svg'), summary, 'utf-8');
  files.push('conformance-summary.svg', 'summary.svg');

  for (const [id, pattern] of Object.entries(matrix.patterns)) {
    if (pattern.total === 0 || pattern.score === null) continue;
    write(`${id}.svg`, pattern.name, `${pattern.passed}/${pattern.total}`, colorForScore(pattern.score));
  }

  console.log(`Generated ${files.length} badges in ${badgesDir}`);
}

generateBadges();
