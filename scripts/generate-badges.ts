import * as fs from 'node:fs';
import * as path from 'node:path';

interface EngineScore {
  passed: number;
  total: number;
  score?: number;
}

interface PatternScore {
  name: string;
  wcagMapping?: string[];
  passed: number;
  total: number;
  score: number;
  engines?: Record<string, EngineScore>;
}

interface FrameworkScore {
  name: string;
  version?: string;
  score: number;
  passed: number;
  total: number;
  patterns?: Record<string, PatternScore>;
}

interface ConformanceSummary {
  totalTests: number;
  passedTests: number;
  failedTests: number;
  passPercentage: number;
  status?: string;
}

interface ConformanceMatrix {
  generatedAt?: string;
  version?: string;
  summary: ConformanceSummary;
  frameworks: Record<string, FrameworkScore>;
}

function getColorForScore(score: number): string {
  if (score >= 95.0) return '#44cc11'; // brightgreen
  if (score >= 90.0) return '#97ca00'; // green
  if (score >= 80.0) return '#dfb317'; // yellow
  if (score >= 70.0) return '#fe7d37'; // orange
  return '#e05d44'; // red
}

function estimateTextWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    if (/[ijl\s\.,':;!]/.test(ch)) {
      width += 4.5;
    } else if (/[mwMW@%#]/.test(ch)) {
      width += 9.5;
    } else if (/[A-Z]/.test(ch)) {
      width += 7.5;
    } else {
      width += 6.5;
    }
  }
  return Math.ceil(width);
}

function renderSvgShield(label: string, message: string, color: string): string {
  const pad = 10;
  const labelTextWidth = estimateTextWidth(label);
  const msgTextWidth = estimateTextWidth(message);

  const leftWidth = labelTextWidth + pad * 2;
  const rightWidth = msgTextWidth + pad * 2;
  const totalWidth = leftWidth + rightWidth;

  const leftCenter = Math.round(leftWidth / 2) * 10;
  const rightCenter = (leftWidth + Math.round(rightWidth / 2)) * 10;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${escapeXml(label)}: ${escapeXml(message)}">
  <title>${escapeXml(label)}: ${escapeXml(message)}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${leftWidth}" height="20" fill="#555"/>
    <rect x="${leftWidth}" width="${rightWidth}" height="20" fill="${color}"/>
    <rect width="${totalWidth}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110">
    <text aria-hidden="true" x="${leftCenter}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)">${escapeXml(label)}</text>
    <text x="${leftCenter}" y="140" transform="scale(.1)" fill="#fff">${escapeXml(label)}</text>
    <text aria-hidden="true" x="${rightCenter}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)">${escapeXml(message)}</text>
    <text x="${rightCenter}" y="140" transform="scale(.1)" fill="#fff">${escapeXml(message)}</text>
  </g>
</svg>
`;
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateBadges(): void {
  const rootDir = process.cwd();
  const matrixPath = path.resolve(rootDir, 'artifacts/conformance-matrix.json');
  const badgesDir = path.resolve(rootDir, 'artifacts/badges');

  if (!fs.existsSync(matrixPath)) {
    console.error(`Error: Conformance matrix not found at ${matrixPath}`);
    process.exit(1);
  }

  if (!fs.existsSync(badgesDir)) {
    fs.mkdirSync(badgesDir, { recursive: true });
  }

  const raw = fs.readFileSync(matrixPath, 'utf-8');
  const matrix = JSON.parse(raw) as ConformanceMatrix;

  const generatedFiles: string[] = [];

  // 1. Overall / Summary Badge
  const summaryScore = matrix.summary?.passPercentage ?? 0;
  const summaryColor = getColorForScore(summaryScore);
  const summarySvg = renderSvgShield(
    'W3C APG Conformance',
    `${summaryScore.toFixed(1)}% Pass`,
    summaryColor
  );

  const summaryFile = path.join(badgesDir, 'conformance-summary.svg');
  fs.writeFileSync(summaryFile, summarySvg, 'utf-8');
  generatedFiles.push('conformance-summary.svg');

  // Alias summary.svg
  fs.writeFileSync(path.join(badgesDir, 'summary.svg'), summarySvg, 'utf-8');
  generatedFiles.push('summary.svg');

  // 2. Framework-Specific Badges
  if (matrix.frameworks) {
    for (const [key, fw] of Object.entries(matrix.frameworks)) {
      const color = getColorForScore(fw.score);
      const svg = renderSvgShield(
        `${fw.name} Conformance`,
        `${fw.score.toFixed(1)}% Pass`,
        color
      );

      const fwFile = path.join(badgesDir, `${key}-conformance.svg`);
      fs.writeFileSync(fwFile, svg, 'utf-8');
      generatedFiles.push(`${key}-conformance.svg`);

      // Short alias e.g. leptos.svg
      fs.writeFileSync(path.join(badgesDir, `${key}.svg`), svg, 'utf-8');
      generatedFiles.push(`${key}.svg`);

      // 3. Pattern-Specific Badges if available
      if (fw.patterns) {
        for (const [patKey, pat] of Object.entries(fw.patterns)) {
          const patColor = getColorForScore(pat.score);
          const patSvg = renderSvgShield(
            `${fw.name} ${pat.name}`,
            `${pat.score.toFixed(1)}%`,
            patColor
          );
          const patFile = path.join(badgesDir, `${key}-${patKey}.svg`);
          fs.writeFileSync(patFile, patSvg, 'utf-8');
          generatedFiles.push(`${key}-${patKey}.svg`);
        }
      }
    }
  }

  console.log(`Generated ${generatedFiles.length} SVG badges in ${badgesDir}:`);
  for (const file of generatedFiles) {
    console.log(`  - artifacts/badges/${file}`);
  }
}

// Execute directly if run as CLI script
generateBadges();
