import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface PatternDef {
  id: string;
  name: string;
  spec: string;
  fixtureFile: string;
  match: string[];
}

const PATTERNS: PatternDef[] = [
  { id: 'dialog-modal', name: 'Modal dialog', spec: 'https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/', fixtureFile: 'dialog.rs', match: ['dialog'] },
  { id: 'tabs-automatic', name: 'Tabs (automatic activation)', spec: 'https://www.w3.org/WAI/ARIA/apg/patterns/tabs/', fixtureFile: 'tabs.rs', match: ['tab'] },
  { id: 'combobox-autocomplete', name: 'Combobox (autocomplete)', spec: 'https://www.w3.org/WAI/ARIA/apg/patterns/combobox/', fixtureFile: 'combobox.rs', match: ['combobox'] },
  { id: 'menu-actions', name: 'Menu button', spec: 'https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/', fixtureFile: 'menu.rs', match: ['menu'] },
  { id: 'treeview-navigation', name: 'Tree view', spec: 'https://www.w3.org/WAI/ARIA/apg/patterns/treeview/', fixtureFile: 'treeview.rs', match: ['treeview', 'tree view'] },
  { id: 'accordion', name: 'Accordion', spec: 'https://www.w3.org/WAI/ARIA/apg/patterns/accordion/', fixtureFile: 'accordion.rs', match: ['accordion'] },
  { id: 'pin-otp', name: 'Segmented PIN & OTP', spec: 'https://www.w3.org/WAI/ARIA/apg/patterns/', fixtureFile: 'pin_otp.rs', match: ['pin', 'otp'] },
  { id: 'visual-regression', name: 'Visual snapshot regression', spec: 'https://playwright.dev/docs/test-snapshots', fixtureFile: '', match: ['visual'] },
];

const FRAMEWORKS = [
  { id: 'leptos', dir: 'leptos', name: 'Leptos', crate: 'leptos' },
  { id: 'dioxus', dir: 'dioxus', name: 'Dioxus', crate: 'dioxus' },
  { id: 'yew', dir: 'yew', name: 'Yew', crate: 'yew' },
];

interface PwResult { status: string }
interface PwTest { status: string; projectName?: string; results: PwResult[] }
interface PwSpec { title: string; ok: boolean; file?: string; tags?: string[]; tests: PwTest[] }
interface PwSuite { title: string; file?: string; suites?: PwSuite[]; specs?: PwSpec[] }
interface PwReport {
  suites: PwSuite[];
  config?: { projects?: { name: string }[] };
  stats?: { startTime?: string; duration?: number };
}

function collectSpecs(suite: PwSuite, out: PwSpec[] = []): PwSpec[] {
  if (suite.specs) out.push(...suite.specs);
  if (suite.suites) for (const child of suite.suites) collectSpecs(child, out);
  return out;
}

function readCorpus(patternId: string): { cases: string[]; wcag: string[] } {
  const file = path.join(projectRoot, 'corpus', `${patternId}.json`);
  if (!fs.existsSync(file)) return { cases: [], wcag: [] };
  try {
    const plan = JSON.parse(fs.readFileSync(file, 'utf-8')) as {
      wcagCriteria?: string[];
      tests?: { title?: string }[];
    };
    return {
      cases: (plan.tests ?? []).map((t) => t.title ?? 'untitled case'),
      wcag: plan.wcagCriteria ?? [],
    };
  } catch {
    return { cases: [], wcag: [] };
  }
}

function frameworkVersion(dir: string, crate: string): string {
  const file = path.join(projectRoot, 'fixtures', dir, 'Cargo.toml');
  if (!fs.existsSync(file)) return 'unknown';
  const toml = fs.readFileSync(file, 'utf-8');
  const dep = new RegExp(`^${crate}\\s*=\\s*\\{[^}]*version\\s*=\\s*"([^"]+)"`, 'm').exec(toml);
  if (dep) return dep[1];
  const bare = new RegExp(`^${crate}\\s*=\\s*"([^"]+)"`, 'm').exec(toml);
  return bare ? bare[1] : 'unknown';
}

function implementedPatterns(dir: string): string[] {
  return PATTERNS.filter(
    (p) => p.fixtureFile && fs.existsSync(path.join(projectRoot, 'fixtures', dir, 'src', p.fixtureFile))
  ).map((p) => p.id);
}

export function extractMatrixFromPlaywrightReport() {
  const resultsPath = path.resolve(projectRoot, 'artifacts/conformance-results.json');
  const matrixPath = path.resolve(projectRoot, 'artifacts/conformance-matrix.json');

  if (!fs.existsSync(resultsPath)) {
    throw new Error(
      `Cannot extract conformance matrix: ${resultsPath} not found. Run tests first via npm run test:chromium.`
    );
  }

  const report = JSON.parse(fs.readFileSync(resultsPath, 'utf-8')) as PwReport;
  const specs: PwSpec[] = [];
  for (const suite of report.suites) collectSpecs(suite, specs);

  const tally: Record<string, { total: number; passed: number; failed: number }> = {};
  for (const p of PATTERNS) tally[p.id] = { total: 0, passed: 0, failed: 0 };

  for (const spec of specs) {
    const tags = (spec.tags ?? []).map((t) => t.replace(/^@/, ''));
    if (tags.includes('negative')) continue;

    const tagged = PATTERNS.find((p) => tags.includes(p.id));
    const hay = `${spec.title} ${spec.file ?? ''}`.toLowerCase();
    const match = tagged ?? PATTERNS.find((p) => p.match.some((token) => hay.includes(token))) ?? PATTERNS[PATTERNS.length - 1];
    const bucket = tally[match.id];
    bucket.total++;
    spec.ok ? bucket.passed++ : bucket.failed++;
  }

  const counted = specs.filter((s) => !(s.tags ?? []).map((t) => t.replace(/^@/, '')).includes('negative'));
  const total = counted.length;
  const passed = counted.filter((s) => s.ok).length;
  const failed = total - passed;

  const patterns = Object.fromEntries(
    PATTERNS.map((p) => {
      const t = tally[p.id];
      const corpus = readCorpus(p.id);
      return [
        p.id,
        {
          name: p.name,
          w3cSpec: p.spec,
          wcagCriteria: corpus.wcag,
          corpusCases: corpus.cases,
          total: t.total,
          passed: t.passed,
          failed: t.failed,
          score: t.total > 0 ? Number(((t.passed / t.total) * 100).toFixed(1)) : null,
        },
      ];
    })
  );

  const frameworks = Object.fromEntries(
    FRAMEWORKS.map((fw) => [
      fw.id,
      {
        name: fw.name,
        version: frameworkVersion(fw.dir, fw.crate),
        dir: `fixtures/${fw.dir}`,
        target: 'wasm32-unknown-unknown',
        implementedPatterns: implementedPatterns(fw.dir),
      },
    ])
  );

  const engines = [...new Set(specs.flatMap((s) => s.tests.map((t) => t.projectName).filter((name): name is string => !!name)))];
  const runAt = report.stats?.startTime ?? new Date().toISOString();

  const matrix = {
    generatedAt: new Date().toISOString(),
    version: '2.0.0',
    source: 'artifacts/conformance-results.json',
    summary: {
      totalChecks: total,
      playwrightTests: total,
      passed,
      failed,
      passPercentage: total > 0 ? Number(((passed / total) * 100).toFixed(1)) : null,
      status: failed === 0 ? 'passing' : 'failing',
      runAt,
      durationMs: report.stats?.duration ?? null,
      enginesConfigured: engines,
      enginesExecuted: engines,
    },
    frameworks,
    patterns,
  };

  fs.writeFileSync(matrixPath, JSON.stringify(matrix, null, 2), 'utf-8');
  console.log(`Extracted ${matrixPath}`);
  console.log(`  ${passed}/${total} Playwright tests in ${new Date(runAt).toISOString()} | engines executed: ${engines.join(', ') || 'none'}`);
  return matrix;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  extractMatrixFromPlaywrightReport();
}
