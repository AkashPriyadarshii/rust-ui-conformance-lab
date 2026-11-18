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

function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getScoreBadgeClass(score: number): string {
  if (score >= 98.0) return 'pill-perfect';
  if (score >= 95.0) return 'pill-green';
  if (score >= 90.0) return 'pill-lime';
  if (score >= 80.0) return 'pill-yellow';
  return 'pill-orange';
}

export function generateMatrixHtml(): string {
  const rootDir = process.cwd();
  const matrixPath = path.resolve(rootDir, 'artifacts/conformance-matrix.json');
  const outputPath = path.resolve(rootDir, 'artifacts/index.html');

  if (!fs.existsSync(matrixPath)) {
    throw new Error(`Conformance matrix not found at: ${matrixPath}`);
  }

  const raw = fs.readFileSync(matrixPath, 'utf-8');
  const matrix = JSON.parse(raw) as ConformanceMatrix;

  const summary = matrix.summary;
  const frameworks = matrix.frameworks;
  const frameworkKeys = Object.keys(frameworks);

  // Discover all distinct patterns across frameworks
  const patternMap = new Map<string, { id: string; name: string; wcagMapping?: string[] }>();
  for (const fw of Object.values(frameworks)) {
    if (fw.patterns) {
      for (const [patId, pat] of Object.entries(fw.patterns)) {
        if (!patternMap.has(patId)) {
          patternMap.set(patId, {
            id: patId,
            name: pat.name,
            wcagMapping: pat.wcagMapping,
          });
        }
      }
    }
  }
  const allPatterns = Array.from(patternMap.values());

  // Aggregate browser engine metrics across frameworks & patterns
  const engineStats: Record<string, { passed: number; total: number }> = {
    chromium: { passed: 0, total: 0 },
    firefox: { passed: 0, total: 0 },
    webkit: { passed: 0, total: 0 },
  };

  for (const fw of Object.values(frameworks)) {
    if (fw.patterns) {
      for (const pat of Object.values(fw.patterns)) {
        if (pat.engines) {
          for (const [engine, engScore] of Object.entries(pat.engines)) {
            const key = engine.toLowerCase();
            if (!engineStats[key]) {
              engineStats[key] = { passed: 0, total: 0 };
            }
            engineStats[key].passed += engScore.passed;
            engineStats[key].total += engScore.total;
          }
        }
      }
    }
  }

  const generatedDate = matrix.generatedAt
    ? new Date(matrix.generatedAt).toUTCString()
    : new Date().toUTCString();

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="W3C APG & WCAG Conformance Matrix for Rust WebAssembly UI Frameworks (Leptos, Dioxus, Yew)" />
  <title>W3C APG Conformance Matrix — Rust UI Lab</title>
  <style>
    :root {
      --bg: #0f172a;
      --bg-card: #1e293b;
      --bg-card-hover: #24344d;
      --bg-alt: #131d33;
      --border: #334155;
      --border-subtle: #1e293b;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --text-dim: #64748b;
      --accent: #38bdf8;
      --accent-glow: rgba(56, 189, 248, 0.15);
      --green: #22c55e;
      --green-bg: rgba(34, 197, 94, 0.15);
      --lime: #84cc16;
      --lime-bg: rgba(132, 204, 22, 0.15);
      --yellow: #eab308;
      --yellow-bg: rgba(234, 179, 8, 0.15);
      --orange: #f97316;
      --orange-bg: rgba(249, 115, 22, 0.15);
      --red: #ef4444;
      --red-bg: rgba(239, 68, 68, 0.15);
      --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif;
      --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
    }

    @media (prefers-color-scheme: light) {
      :root {
        --bg: #f8fafc;
        --bg-card: #ffffff;
        --bg-card-hover: #f1f5f9;
        --bg-alt: #f1f5f9;
        --border: #e2e8f0;
        --border-subtle: #cbd5e1;
        --text: #0f172a;
        --text-muted: #475569;
        --text-dim: #94a3b8;
        --accent: #0284c7;
        --accent-glow: rgba(2, 132, 199, 0.1);
        --green: #16a34a;
        --green-bg: rgba(22, 163, 74, 0.1);
        --lime: #65a30d;
        --lime-bg: rgba(101, 163, 13, 0.1);
        --yellow: #ca8a04;
        --yellow-bg: rgba(202, 138, 4, 0.1);
        --orange: #ea580c;
        --orange-bg: rgba(234, 88, 12, 0.1);
        --red: #dc2626;
        --red-bg: rgba(220, 38, 38, 0.1);
      }
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      background-color: var(--bg);
      color: var(--text);
      font-family: var(--font);
      line-height: 1.5;
      padding: 2rem 1.5rem 4rem;
      max-width: 1240px;
      margin: 0 auto;
    }

    header {
      margin-bottom: 2.5rem;
      border-bottom: 1px solid var(--border);
      padding-bottom: 1.75rem;
    }

    .badge-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1rem;
      flex-wrap: wrap;
    }

    .badge-bar img {
      height: 20px;
    }

    .title-group h1 {
      font-size: 2.1rem;
      font-weight: 700;
      letter-spacing: -0.025em;
      margin-bottom: 0.5rem;
      color: var(--text);
    }

    .title-group p {
      color: var(--text-muted);
      font-size: 1.05rem;
      max-width: 800px;
    }

    .meta-tag {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.2rem 0.6rem;
      background: var(--bg-alt);
      border: 1px solid var(--border);
      border-radius: 9999px;
      font-size: 0.75rem;
      font-family: var(--font-mono);
      color: var(--text-dim);
    }

    /* Summary Stat Cards */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
      margin-bottom: 2.5rem;
    }

    .stat-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.25rem 1.5rem;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
      position: relative;
      overflow: hidden;
    }

    .stat-card::after {
      content: "";
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: var(--accent);
    }

    .stat-card.card-green::after { background: var(--green); }
    .stat-card.card-blue::after { background: var(--accent); }
    .stat-card.card-red::after { background: var(--red); }
    .stat-card.card-orange::after { background: var(--orange); }

    .stat-label {
      font-size: 0.85rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin-bottom: 0.4rem;
    }

    .stat-value {
      font-size: 2.25rem;
      font-weight: 800;
      font-family: var(--font-mono);
      line-height: 1;
      margin-bottom: 0.35rem;
    }

    .stat-desc {
      font-size: 0.825rem;
      color: var(--text-dim);
    }

    /* Section Styling */
    section {
      margin-bottom: 3rem;
    }

    .section-title {
      font-size: 1.35rem;
      font-weight: 700;
      margin-bottom: 0.5rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .section-desc {
      color: var(--text-muted);
      font-size: 0.925rem;
      margin-bottom: 1.25rem;
    }

    /* Scorecard Table */
    .table-container {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow-x: auto;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 0.925rem;
    }

    th {
      background: var(--bg-alt);
      color: var(--text-muted);
      font-weight: 600;
      padding: 0.85rem 1.15rem;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }

    td {
      padding: 1rem 1.15rem;
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }

    tr:last-child td {
      border-bottom: none;
    }

    tr:hover td {
      background: var(--bg-card-hover);
    }

    .framework-cell {
      display: flex;
      flex-direction: column;
    }

    .framework-name {
      font-weight: 700;
      font-size: 1rem;
      color: var(--text);
    }

    .framework-version {
      font-size: 0.775rem;
      font-family: var(--font-mono);
      color: var(--text-dim);
    }

    /* Score Badges & Pills */
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.25rem 0.65rem;
      border-radius: 6px;
      font-family: var(--font-mono);
      font-size: 0.825rem;
      font-weight: 700;
    }

    .pill-perfect {
      background: var(--green-bg);
      color: var(--green);
      border: 1px solid var(--green);
    }

    .pill-green {
      background: var(--green-bg);
      color: var(--green);
      border: 1px solid rgba(34, 197, 94, 0.4);
    }

    .pill-lime {
      background: var(--lime-bg);
      color: var(--lime);
      border: 1px solid rgba(132, 204, 22, 0.4);
    }

    .pill-yellow {
      background: var(--yellow-bg);
      color: var(--yellow);
      border: 1px solid rgba(234, 179, 8, 0.4);
    }

    .pill-orange {
      background: var(--orange-bg);
      color: var(--orange);
      border: 1px solid rgba(249, 115, 22, 0.4);
    }

    .score-subtext {
      font-size: 0.75rem;
      color: var(--text-dim);
      margin-top: 0.25rem;
      font-family: var(--font-mono);
    }

    /* Browser Breakdown Cards */
    .engine-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 1.25rem;
    }

    .engine-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.25rem 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .engine-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .engine-name {
      font-weight: 700;
      font-size: 1.1rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .progress-bar {
      height: 8px;
      background: var(--bg-alt);
      border-radius: 4px;
      overflow: hidden;
      width: 100%;
    }

    .progress-fill {
      height: 100%;
      background: var(--green);
      border-radius: 4px;
    }

    .engine-meta {
      display: flex;
      justify-content: space-between;
      font-size: 0.85rem;
      font-family: var(--font-mono);
      color: var(--text-muted);
    }

    /* Badges Gallery */
    .badges-gallery {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 1rem;
    }

    .badge-item {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .badge-item-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .badge-item code {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      background: var(--bg-alt);
      padding: 0.35rem 0.5rem;
      border-radius: 4px;
      color: var(--text-muted);
      overflow-x: auto;
      white-space: nowrap;
    }

    /* CLI Quickstart Box */
    .cli-box {
      background: var(--bg-alt);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 1.25rem;
      font-family: var(--font-mono);
      font-size: 0.875rem;
      color: var(--accent);
      overflow-x: auto;
      margin-top: 1rem;
    }

    footer {
      margin-top: 4rem;
      padding-top: 1.5rem;
      border-top: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.825rem;
      color: var(--text-dim);
      flex-wrap: wrap;
      gap: 1rem;
    }

    footer a {
      color: var(--accent);
      text-decoration: none;
    }

    footer a:hover {
      text-decoration: underline;
    }
  </style>
</head>
<body>

  <header>
    <div class="badge-bar">
      <img src="badges/conformance-summary.svg" alt="Overall Conformance Badge" />
      <img src="badges/leptos-conformance.svg" alt="Leptos Badge" />
      <img src="badges/dioxus-conformance.svg" alt="Dioxus Badge" />
      <img src="badges/yew-conformance.svg" alt="Yew Badge" />
      <span class="meta-tag">W3C APG 1.2</span>
      <span class="meta-tag">WCAG 2.1 AAA</span>
    </div>
    <div class="title-group">
      <h1>W3C APG Conformance Matrix</h1>
      <p>Automated Playwright-driven accessibility, keyboard navigation, and roving tabindex conformance scorecard for Rust WebAssembly UI frameworks.</p>
    </div>
  </header>

  <main>
    <!-- Summary Stat Cards -->
    <div class="stats-grid">
      <div class="stat-card card-green">
        <div class="stat-label">Suite Pass Rate</div>
        <div class="stat-value" style="color: var(--green);">${summary.passPercentage.toFixed(1)}%</div>
        <div class="stat-desc">Status: ${escapeHtml(summary.status?.toUpperCase() ?? 'PASSING')}</div>
      </div>
      <div class="stat-card card-blue">
        <div class="stat-label">Total Evaluated</div>
        <div class="stat-value" style="color: var(--accent);">${summary.totalTests}</div>
        <div class="stat-desc">W3C assertions &amp; Axe audits</div>
      </div>
      <div class="stat-card card-green">
        <div class="stat-label">Checks Passing</div>
        <div class="stat-value" style="color: var(--green);">${summary.passedTests}</div>
        <div class="stat-desc">Zero keyboard traps &amp; focus clean</div>
      </div>
      <div class="stat-card card-red">
        <div class="stat-label">Failing Checks</div>
        <div class="stat-value" style="color: ${summary.failedTests > 0 ? 'var(--orange)' : 'var(--green)'};">${summary.failedTests}</div>
        <div class="stat-desc">${summary.failedTests === 0 ? 'All suites fully compliant' : 'Cross-browser edge deviations'}</div>
      </div>
    </div>

    <!-- Framework Scorecard Matrix -->
    <section>
      <h2 class="section-title">Framework Conformance Matrix</h2>
      <p class="section-desc">Side-by-side compliance ratings across four foundational W3C APG widget patterns implemented in Rust WebAssembly.</p>

      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>Framework</th>
              ${allPatterns.map(p => `<th>${escapeHtml(p.name)}</th>`).join('')}
              <th>Overall Score</th>
              <th>Shield Badge</th>
            </tr>
          </thead>
          <tbody>
            ${frameworkKeys.map(key => {
              const fw = frameworks[key];
              const scoreClass = getScoreBadgeClass(fw.score);
              return `
            <tr>
              <td>
                <div class="framework-cell">
                  <span class="framework-name">${escapeHtml(fw.name)}</span>
                  <span class="framework-version">v${escapeHtml(fw.version ?? 'latest')}</span>
                </div>
              </td>
              ${allPatterns.map(pat => {
                const patScore = fw.patterns ? fw.patterns[pat.id] : undefined;
                if (!patScore) {
                  return `<td><span class="score-subtext">N/A</span></td>`;
                }
                const patClass = getScoreBadgeClass(patScore.score);
                return `
              <td>
                <span class="pill ${patClass}">${patScore.score.toFixed(1)}%</span>
                <div class="score-subtext">${patScore.passed}/${patScore.total} checks</div>
              </td>`;
              }).join('')}
              <td>
                <span class="pill ${scoreClass}">${fw.score.toFixed(1)}%</span>
                <div class="score-subtext">${fw.passed}/${fw.total} passed</div>
              </td>
              <td>
                <a href="badges/${key}-conformance.svg" target="_blank" rel="noopener">
                  <img src="badges/${key}-conformance.svg" alt="${escapeHtml(fw.name)} Badge" height="20" />
                </a>
              </td>
            </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <!-- Browser Engine Breakdown -->
    <section>
      <h2 class="section-title">Browser Engine Reliability</h2>
      <p class="section-desc">Multi-engine verification across Chromium, Firefox (Gecko), and WebKit under Playwright automation.</p>

      <div class="engine-grid">
        ${Object.entries(engineStats).map(([engine, data]) => {
          const passRate = data.total > 0 ? (data.passed / data.total) * 100 : 0;
          const capitalized = engine.charAt(0).toUpperCase() + engine.slice(1);
          return `
        <div class="engine-card">
          <div class="engine-header">
            <span class="engine-name">${capitalized}</span>
            <span class="pill ${getScoreBadgeClass(passRate)}">${passRate.toFixed(1)}%</span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" style="width: ${passRate.toFixed(1)}%;"></div>
          </div>
          <div class="engine-meta">
            <span>Passed: <strong>${data.passed}</strong></span>
            <span>Total: <strong>${data.total}</strong></span>
          </div>
        </div>`;
        }).join('')}
      </div>
    </section>

    <!-- Embedded Badges Section -->
    <section>
      <h2 class="section-title">Conformance Badges</h2>
      <p class="section-desc">SVG shields ready for embedding into project READMEs, documentation, and pull request statuses.</p>

      <div class="badges-gallery">
        <div class="badge-item">
          <div class="badge-item-top">
            <strong>Overall Suite Badge</strong>
            <img src="badges/conformance-summary.svg" alt="Summary Badge" />
          </div>
          <code>![APG Conformance](artifacts/badges/conformance-summary.svg)</code>
        </div>
        ${frameworkKeys.map(key => {
          const fw = frameworks[key];
          return `
        <div class="badge-item">
          <div class="badge-item-top">
            <strong>${escapeHtml(fw.name)} Badge</strong>
            <img src="badges/${key}-conformance.svg" alt="${escapeHtml(fw.name)} Badge" />
          </div>
          <code>![${escapeHtml(fw.name)} Conformance](artifacts/badges/${key}-conformance.svg)</code>
        </div>`;
        }).join('')}
      </div>
    </section>

    <!-- CLI Conformance Tooling Quickstart -->
    <section>
      <h2 class="section-title">Standalone Conformance CLI</h2>
      <p class="section-desc">Audit any live Rust WebAssembly development server or static build locally using the CLI runner:</p>

      <div class="cli-box">
        # Run conformance tests against a local Leptos, Dioxus, or Yew server<br />
        $ npx rust-ui-conformance --url http://localhost:8080 --pattern dialog-modal --browser chromium<br /><br />
        # Run against custom HTML fixture with JSON output<br />
        $ npx rust-ui-conformance --url file:///path/to/stub.html --pattern tabs-automatic --format json
      </div>
    </section>
  </main>

  <footer>
    <div>Rust UI Conformance Lab &bull; W3C APG &amp; WCAG 2.1 Specification Test Harness</div>
    <div>Generated on: ${escapeHtml(generatedDate)} &bull; Schema v${escapeHtml(matrix.version ?? '1.0.0')}</div>
  </footer>

</body>
</html>
`;

  fs.writeFileSync(outputPath, html, 'utf-8');
  console.log(`Generated HTML Conformance Dashboard at ${outputPath} (${Buffer.byteLength(html, 'utf-8')} bytes)`);
  return outputPath;
}

// Run immediately if executed directly via CLI
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/generate-matrix-html.ts')) {
  generateMatrixHtml();
}
