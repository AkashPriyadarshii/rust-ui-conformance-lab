import * as fs from 'node:fs';
import * as path from 'node:path';

interface CornerScore {
  total: number;
  passed: number;
  failed: number;
  score: number | null;
}

interface Pattern extends CornerScore {
  name: string;
  w3cSpec: string;
  wcagCriteria: string[];
  corpusCases: string[];
}

interface Framework {
  name: string;
  version: string;
  dir: string;
  target: string;
  implementedPatterns: string[];
}

interface Matrix {
  generatedAt: string;
  version: string;
  source: string;
  summary: {
    totalChecks: number;
    passed: number;
    failed: number;
    passPercentage: number | null;
    status: string;
    runAt: string;
    durationMs: number | null;
    enginesConfigured: string[];
  };
  frameworks: Record<string, Framework>;
  patterns: Record<string, Pattern>;
}

const SITE = 'https://rust-ui-conformance.vercel.app';
const REPO = 'https://github.com/AkashPriyadarshii/rust-ui-conformance-lab';
const AUTHOR = 'https://akashpriyadarshi.is-a.dev';
const SUMMARY = 'Declarative W3C APG and WCAG 2.1 AA conformance runs for Leptos, Dioxus and Yew WebAssembly components.';
const DESC = 'Keyboard and screen-reader conformance runs for Rust WebAssembly UI: focus traps, ARIA state and axe WCAG 2.1 AA checked after every APG plan step.';

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

function style(depth: number): string {
  const up = '../'.repeat(depth);
  return `
/* Hallmark v2.0.0 · direction: paper lab report (custom) · hierarchy by scale and rules, no tracked caps · critique: numbers must stay believable as the table grows */
@font-face{font-family:"Plex Sans";src:url("${up}assets/fonts/plex-sans-var.woff2") format("woff2");font-weight:400 600;font-display:swap}
@font-face{font-family:"Plex Mono";src:url("${up}assets/fonts/plex-mono-400.woff2") format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Plex Mono";src:url("${up}assets/fonts/plex-mono-500.woff2") format("woff2");font-weight:500;font-display:swap}
:root{
  --bg:#fbfaf8;--surface:#fff;--raised:#f5f3ee;--rule:#e4dfd5;--rule-strong:#c8c1b3;
  --ink:#1a1918;--ink-2:#55524d;--ink-3:#6b6862;--on-accent:#fff;--texture:rgba(26,25,24,.022);
  --accent:#a8401b;--accent-soft:#f6ece7;
  --pass:#1f7a4d;--warn:#8a5a00;--fail:#a32b2b;
  --sans:"Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;
  --mono:"Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
}
@media (prefers-color-scheme:dark){:root{
  --bg:#131211;--surface:#1a1917;--raised:#232119;--rule:#2e2b26;--rule-strong:#3e3a33;
  --ink:#e9e6e0;--ink-2:#a8a49c;--ink-3:#98948c;--on-accent:#131211;--texture:rgba(233,230,224,.018);
  --accent:#e2703a;--accent-soft:#241a15;
  --pass:#54c28d;--warn:#e0a62c;--fail:#f07575;
}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
html,body{overflow-x:clip}
body{margin:0;background:var(--bg);background-image:repeating-linear-gradient(135deg,var(--texture) 0 1px,transparent 1px 7px);color:var(--ink);font:400 16px/1.55 var(--sans);-webkit-font-smoothing:antialiased}
.wrap{max-width:64rem;margin:0 auto;padding:3rem 1.5rem 5rem}
a{color:var(--accent);text-decoration-thickness:1px;text-underline-offset:2px}
a:hover{text-decoration-style:dotted}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:1px}
.skip{position:absolute;left:-9999px}
.skip:focus{left:1rem;top:1rem;background:var(--surface);padding:.6rem .9rem;border:1px solid var(--rule-strong);z-index:9}

.topbar{display:flex;flex-wrap:wrap;gap:1rem 1.5rem;align-items:baseline;justify-content:space-between;border-bottom:1px solid var(--rule-strong);padding-bottom:.9rem;margin-bottom:2.5rem}
.brand{font:500 13px/1 var(--mono);color:var(--ink-2);text-decoration:none}
.brand b{color:var(--ink);font-weight:500}
.topnav{display:flex;gap:1.1rem;font:400 13px/1 var(--mono);flex-wrap:wrap}
.topnav a{color:var(--ink-2);text-decoration:none}
.topnav a:hover{color:var(--ink)}
.topnav a[aria-current="page"]{color:var(--ink);border-bottom:1px solid var(--accent);padding-bottom:4px}

.dateline{font:400 12.5px/1.5 var(--sans);color:var(--ink-3);margin:0 0 .9rem}
h1{font:600 clamp(1.85rem,4.4vw,2.6rem)/1.08 var(--sans);letter-spacing:-.022em;margin:0 0 .8rem;max-width:30ch;text-wrap:balance}
h2{font:600 1.22rem/1.3 var(--sans);letter-spacing:-.012em;color:var(--ink);margin:0 0 .95rem;text-wrap:balance}
h3{font:500 1.06rem/1.35 var(--sans);margin:0 0 .4rem}
p{margin:0 0 1rem;max-width:66ch}
.lede{font-size:1.06rem;color:var(--ink-2);margin:0 0 1.6rem}
.lede code{font-family:var(--mono);font-size:.92em;color:var(--ink)}

.cta{display:flex;flex-wrap:wrap;gap:.6rem;margin:0 0 2.5rem}
.btn{display:inline-block;font:500 13px/1 var(--mono);padding:.7rem 1rem;border:1px solid var(--ink);color:var(--bg);background:var(--ink);text-decoration:none;border-radius:2px}
.btn:hover{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.btn:active{transform:translateY(1px)}
.btn.ghost{background:transparent;color:var(--ink);border-color:var(--rule-strong)}
.btn.ghost:hover{border-color:var(--accent);color:var(--accent);background:transparent}

.run{border:1px solid var(--rule);border-top:2px solid var(--ink);display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:0 0 3rem}
.run div{padding:.9rem 1rem;border-right:1px solid var(--rule)}
.run div:last-child{border-right:0}
.run dt{font:400 12.5px/1.4 var(--sans);color:var(--ink-3)}
.run dd{margin:.45rem 0 0;font:500 1.5rem/1 var(--mono);font-variant-numeric:tabular-nums}
.run dd small{display:block;font:400 11.5px/1.5 var(--sans);color:var(--ink-2);margin-top:.4rem;letter-spacing:0}
.v-pass{color:var(--pass)}.v-fail{color:var(--fail)}.v-warn{color:var(--warn)}

section{margin:0 0 3rem}
.tablewrap{overflow-x:auto;border-top:1px solid var(--ink);border-bottom:1px solid var(--ink)}
table{border-collapse:collapse;width:100%;font:400 13.5px/1.45 var(--mono);font-variant-numeric:tabular-nums}
caption{text-align:left;color:var(--ink-2);font:400 12.5px/1.55 var(--sans);padding:.9rem 0 .2rem;caption-side:bottom}
th,td{text-align:left;padding:.62rem .7rem;border-bottom:1px solid var(--rule);vertical-align:top}
thead th{font:500 12px/1.4 var(--sans);color:var(--ink-3);border-bottom:1px solid var(--rule-strong);white-space:nowrap}
tbody th{font-weight:400}
tbody tr:last-child td,tbody tr:last-child th{border-bottom:0}
th:first-child,td:first-child{position:sticky;left:0;background:var(--bg)}
td.n{text-align:right}
.state{font-size:12.5px;white-space:nowrap}
.state.yes{color:var(--pass)}
.state.wip{color:var(--warn)}
.state.no{color:var(--ink-3)}

pre{background:var(--raised);border:1px solid var(--rule);border-left:2px solid var(--accent);border-radius:2px;padding:.9rem 1rem;overflow-x:auto;margin:0 0 1.4rem;font:400 12.8px/1.65 var(--mono);color:var(--ink)}
pre b{color:var(--pass);font-weight:400}
code{font-family:var(--mono);font-size:.92em}
.notes{margin:0;padding:0;list-style:none;display:grid;gap:.55rem}
.notes li{padding-left:1.15rem;position:relative;color:var(--ink-2);font-size:14.5px;max-width:66ch}
.notes li::before{content:"";position:absolute;left:0;top:.66em;width:7px;height:1px;background:var(--rule-strong)}
.body-copy{margin:0;max-width:68ch;font-size:16.5px;line-height:1.62;color:var(--ink-2)}
.body-copy:first-of-type{color:var(--ink)}
.faq{margin:0;display:grid;gap:1.1rem;max-width:68ch}
.faq dt{font-weight:600;font-size:15.5px;color:var(--ink)}
.faq dd{margin:.35rem 0 0;color:var(--ink-2);font-size:14.5px;line-height:1.6}
.split{display:grid;grid-template-columns:minmax(0,1fr) 15rem;gap:2.5rem;align-items:start}
.rail{border-left:1px solid var(--rule-strong);padding-left:1rem;font:400 12px/1.7 var(--mono);color:var(--ink-3)}
.rail b{display:block;color:var(--ink-2);font:500 12.5px/1.7 var(--sans);margin-bottom:.3rem}
.rail ul{margin:0 0 1.1rem;padding:0;list-style:none}
.rail li{overflow-wrap:anywhere}
.cards{display:grid;gap:1px;background:var(--rule);border:1px solid var(--rule);grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))}
.card{background:var(--surface);padding:1rem 1.1rem}
.card p{font-size:14px;color:var(--ink-2);margin:0}
footer{border-top:1px solid var(--rule-strong);padding-top:1.1rem;display:flex;flex-wrap:wrap;gap:.5rem 1.4rem;font:400 12px/1.7 var(--mono);color:var(--ink-3)}
footer a{color:var(--ink-2)}
.back{font:400 12.5px/1.5 var(--mono);margin:0 0 1.5rem}
.back a{text-decoration:none}
.meta-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:1px;background:var(--rule);border:1px solid var(--rule);margin:0 0 2rem}
.meta-list div{background:var(--surface);padding:.8rem 1rem}
.meta-list dt{font:400 12px/1.4 var(--sans);color:var(--ink-3)}
.meta-list dd{margin:.35rem 0 0;font:400 13px/1.5 var(--mono)}

@media (max-width:52rem){
  .split{grid-template-columns:1fr;gap:1.5rem}
  .rail{border-left:0;border-top:1px solid var(--rule);padding:1rem 0 0}
}
@media (max-width:40rem){
  .wrap{padding:2rem 1rem 3.5rem}
  .run{grid-template-columns:repeat(2,minmax(0,1fr))}
  .run div:nth-child(2){border-right:0}
  .run div:nth-child(1),.run div:nth-child(2){border-bottom:1px solid var(--rule)}
  thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  table,tbody,tr,td,th{display:block;width:100%}
  table caption{display:block;width:100%;margin:0 0 .9rem;text-align:left}
  tbody tr{border-bottom:1px solid var(--rule-strong);padding:.4rem 0}
  tbody tr:last-child{border-bottom:0}
  td,tbody th{border:0;padding:.28rem .2rem;display:flex;justify-content:space-between;gap:1rem;text-align:right}
  td::before,tbody th::before{content:attr(data-label);font:400 12px/1.6 var(--sans);color:var(--ink-3);text-align:left}
  th:first-child,td:first-child{position:static}
  tbody th{font-weight:500;font-size:14.5px;margin-bottom:.2rem}
  tbody th::before{display:none}
  td.n{text-align:right}
}
@media print{
  :root{--bg:#fff;--surface:#fff;--raised:#fff;--ink:#111;--ink-2:#333;--ink-3:#555;--rule:#bbb;--rule-strong:#111}
  body{font-size:10.5pt}
  .cta,.topnav,.skip{display:none}
  a[href^="http"]::after{content:" (" attr(href) ")"}
  a{color:var(--ink);text-decoration:none}
  .run{break-inside:avoid}
  thead{display:table-header-group}
  tbody tr{break-inside:avoid}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;
}

interface PageOptions {
  depth: number;
  title: string;
  description: string;
  canonical: string;
  current: 'report' | 'method' | 'pattern' | null;
  body: string;
  jsonLd?: Record<string, unknown>;
}

function page(opts: PageOptions): string {
  const up = '../'.repeat(opts.depth);
  const nav = [
    { href: `${up}index.html`, label: 'Report', key: 'report' },
    { href: `${up}method.html`, label: 'Method', key: 'method' },
    { href: `${REPO}`, label: 'GitHub', key: 'github' },
  ]
    .map((item) => {
      const current = item.key === opts.current ? ' aria-current="page"' : '';
      const rel = item.href.startsWith('http') ? ' rel="noopener"' : '';
      return `<a href="${item.href}"${current}${rel}>${item.label}</a>`;
    })
    .join('');

  const ld = opts.jsonLd
    ? `<script type="application/ld+json">${JSON.stringify(opts.jsonLd)}</script>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(opts.title)}</title>
<meta name="description" content="${escapeHtml(opts.description)}" />
<link rel="canonical" href="${opts.canonical}" />
<meta name="color-scheme" content="light dark" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Rust UI Conformance Lab" />
<meta property="og:title" content="${escapeHtml(opts.title)}" />
<meta property="og:description" content="${escapeHtml(opts.description)}" />
<meta property="og:url" content="${opts.canonical}" />
<meta property="og:image" content="${SITE}/assets/og.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Rust UI Conformance Lab: keyboard conformance tests for Rust WebAssembly UI" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:creator" content="@Akash__ydv001" />
<meta name="twitter:image" content="${SITE}/assets/og.png" />
<meta name="twitter:title" content="${escapeHtml(opts.title)}" />
<meta name="twitter:description" content="${escapeHtml(opts.description)}" />
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="${up}assets/apple-touch-icon.png" />
${ld}
<style>${style(opts.depth)}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="wrap">
  <div class="topbar">
    <a class="brand" href="${up}index.html">Rust UI <b>Conformance Lab</b></a>
    <nav class="topnav" aria-label="Primary">${nav}</nav>
  </div>
  <main id="main">
${opts.body}
  </main>
  <footer>
    <span>Generated ${escapeHtml(new Date().toISOString().slice(0, 10))}</span>
    <a href="${REPO}">${REPO.replace('https://', '')}</a>
    <a href="${AUTHOR}">akashpriyadarshi.is-a.dev</a>
    <span>MIT OR Apache-2.0</span>
  </footer>
</div>
</body>
</html>
`;
}

const fmt = (value: number | null, suffix = ''): string =>
  value === null ? 'n/a' : `${value}${suffix}`;

function runStrip(matrix: Matrix): string {
  const s = matrix.summary;
  const engines = s.enginesConfigured.length ? s.enginesConfigured.join(', ') : 'none recorded';
  return `<dl class="run">
      <div><dt>Checks run</dt><dd>${s.totalChecks}<small>${Object.keys(matrix.patterns).filter((p) => (matrix.patterns[p]?.total ?? 0) > 0).length} patterns exercised</small></dd></div>
      <div><dt>Passed</dt><dd class="v-pass">${s.passed}<small>${fmt(s.passPercentage, '%')} of executed</small></dd></div>
      <div><dt>Failed</dt><dd class="${s.failed > 0 ? 'v-fail' : ''}">${s.failed}<small>${s.failed === 0 ? 'no failures in this run' : 'see pattern pages'}</small></dd></div>
      <div><dt>Engines</dt><dd>${s.enginesConfigured.length}<small>${escapeHtml(engines)}</small></dd></div>
    </dl>`;
}

function coverageTable(matrix: Matrix): string {
  const fwKeys = Object.keys(matrix.frameworks);
  const head = `<tr><th scope="col">Pattern</th><th scope="col">Corpus</th><th scope="col">Checks</th><th scope="col">Passed</th><th scope="col">Score</th>${fwKeys
    .map((k, i) => `<th scope="col">${escapeHtml(matrix.frameworks[k].name)}${matrix.frameworks[k].version === 'unknown' ? '' : ` ${matrix.frameworks[k].version}`}</th>`)
    .join('')}</tr>`;

  const rows = Object.entries(matrix.patterns)
    .map(([id, p]) => {
      const fwCells = fwKeys
        .map((k) => {
          const fw = matrix.frameworks[k];
          const implemented = fw.implementedPatterns.includes(id);
          const state = implemented ? '<span class="state yes">fixture</span>' : '<span class="state no">none</span>';
          return `<td data-label="${escapeHtml(fw.name)}">${state}</td>`;
        })
        .join('');
      const score = p.score === null ? 'n/a' : `${p.score}%`;
      const scoreClass = p.score === null ? '' : p.score >= 100 ? 'v-pass' : p.score >= 90 ? 'v-warn' : 'v-fail';
      return `<tr>
        <th scope="row" data-label="Pattern"><a href="patterns/${id}.html">${escapeHtml(p.name)}</a></th>
        <td class="n" data-label="Corpus cases">${p.corpusCases.length}</td>
        <td class="n" data-label="Checks">${p.total}</td>
        <td class="n" data-label="Passed">${p.passed}</td>
        <td class="n ${scoreClass}" data-label="Score">${score}</td>
        ${fwCells}
      </tr>`;
    })
    .join('\n');

  return `<div class="tablewrap">
      <table>
        <caption>A “fixture” cell means a Rust implementation of that pattern exists in the crate. It does not mean the browser run drove that build; read Method for what is verified today.</caption>
        <thead>${head}</thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function installSnippet(matrix: Matrix): string {
  const s = matrix.summary;
  return `<pre><code><span style="color:var(--ink-3)"># replay one plan against any served fixture</span>
npx rust-ui-conformance --plan corpus/dialog-modal.json --url http://localhost:8080

<span style="color:var(--ink-3)"># this report: ${s.passed}/${s.totalChecks} checks, ${s.failed} failures, ${escapeHtml(s.enginesConfigured.join(', ') || 'no engine')}</span></code></pre>`;
}

function indexPage(matrix: Matrix): string {
  const s = matrix.summary;
  const runDate = new Date(s.runAt).toISOString().slice(0, 16).replace('T', ' ');
  const planCases = Object.values(matrix.patterns).reduce((sum, p) => sum + p.corpusCases.length, 0);

  const body = `    <p class="dateline">Conformance run ${escapeHtml(runDate)} UTC, extracted from ${escapeHtml(matrix.source)}</p>
    <h1>Accessibility conformance testing for Rust WebAssembly UI</h1>
    <p class="lede">Declarative W3C APG plans, replayed in Playwright against Leptos, Dioxus and Yew components.</p>
    <div class="cta">
      <a class="btn" href="#quickstart">Run it</a>
      <a class="btn ghost" href="method.html">How it is measured</a>
    </div>
    ${runStrip(matrix)}

    <section aria-labelledby="what">
      <h2 id="what">What this is</h2>
      <p class="body-copy">Rust UI Conformance Lab is an open-source test runner for Rust WebAssembly interfaces built with Leptos, Dioxus or Yew. It replays declarative W3C APG interaction plans in Playwright and asserts focus, ARIA state and axe WCAG 2.1 AA results after every step. The last run executed ${s.totalChecks} checks over ${planCases} plan cases: ${s.passed} passed, ${s.failed} failed. It does not score a crate for a pattern that has no fixture, and it states which limits remain.</p>
    </section>

    <div class="split">
      <section aria-labelledby="coverage">
        <h2 id="coverage">Pattern coverage</h2>
        ${coverageTable(matrix)}
      </section>
      <aside class="rail" aria-label="Provenance">
        <b>Source</b>
        <ul>
          <li>${escapeHtml(matrix.source)}</li>
          <li>${s.totalChecks} checks from ${s.enginesConfigured.length} configured engine${s.enginesConfigured.length === 1 ? '' : 's'}</li>
          <li>${escapeHtml(runDate)} UTC</li>
        </ul>
        <b>Frameworks</b>
        <ul>
          ${Object.values(matrix.frameworks)
            .map((fw) => `<li>${escapeHtml(fw.name)} ${escapeHtml(fw.version)}, ${fw.implementedPatterns.length} fixture${fw.implementedPatterns.length === 1 ? '' : 's'}</li>`)
            .join('\n          ')}
        </ul>
        <b>Method</b>
        <ul>
          <li>Playwright replay of APG sequences</li>
          <li>axe-core WCAG 2.1 AA per step</li>
          <li>focus state machine asserted</li>
        </ul>
      </aside>
    </div>

    <section id="quickstart" aria-labelledby="quickstart-h">
      <h2 id="quickstart-h">Run one plan</h2>
      ${installSnippet(matrix)}
      <p>The runner reads a JSON plan, walks its steps, and asserts focus, ARIA state and axe violations after each one. Start with <a href="patterns/dialog-modal.html">modal dialog</a>, the only pattern with fixtures in all three crates.</p>
    </section>

    <section aria-labelledby="why">
      <h2 id="why">Why this exists</h2>
      <div class="cards">
        <div class="card"><h3>Focus is a state machine</h3><p>Roving tabindex, focus traps and Escape handling are asserted step by step, not sniffed from a DOM snapshot.</p></div>
        <div class="card"><h3>Plans, not prose</h3><p>Each pattern is a JSON file validated against a schema, so a failure points at a specific step instead of a vague complaint.</p></div>
        <div class="card"><h3>Nothing is hand-typed</h3><p>The report, the badges and the PR summary all read the same extracted results file. No figure on this site is authored by a human.</p></div>
      </div>
    </section>`;

  return page({
    depth: 0,
    title: 'Rust UI Conformance Lab · W3C APG tests for WASM',
    description: DESC,
    canonical: `${SITE}/`,
    current: 'report',
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'SoftwareSourceCode',
      name: 'Rust UI Conformance Lab',
      description: SUMMARY,
      codeRepository: REPO,
      license: 'https://spdx.org/licenses/MIT.html OR https://spdx.org/licenses/Apache-2.0.html',
      programmingLanguage: ['TypeScript', 'Rust'],
      author: { '@type': 'Person', '@id': `${AUTHOR}/#person`, name: 'Akash Priyadarshi', url: AUTHOR },
    },
  });
}

function patternPage(matrix: Matrix, id: string): string {
  const p = matrix.patterns[id];
  const fwRows = Object.values(matrix.frameworks)
    .map((fw) => {
      const implemented = fw.implementedPatterns.includes(id);
      const state = implemented ? '<span class="state yes">fixture present</span>' : '<span class="state no">no fixture</span>';
      return `<tr><th scope="row" data-label="Framework">${escapeHtml(fw.name)} ${escapeHtml(fw.version)}</th><td data-label="State">${state}</td><td data-label="Crate" class="n"><code>${escapeHtml(fw.dir)}</code></td></tr>`;
    })
    .join('\n        ');

  const cases = p.corpusCases.length
    ? `<ol class="notes">${p.corpusCases.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ol>`
    : '<p>No plan authored yet for this pattern.</p>';

  const wcag = p.wcagCriteria.length
    ? p.wcagCriteria.map((c) => `<a href="https://www.w3.org/WAI/WCAG21/Understanding/">SC ${escapeHtml(c)}</a>`).join(', ')
    : 'not mapped';

  const body = `    <p class="back"><a href="../index.html">All patterns</a></p>
    <p class="dateline">Pattern ${escapeHtml(id)}</p>
    <h1>${escapeHtml(p.name)}</h1>
    <p class="lede">${p.total > 0 ? `${p.passed} of ${p.total} checks passed in the last run.` : 'This pattern is declared but has no executed checks yet.'} ${p.corpusCases.length} plan case${p.corpusCases.length === 1 ? '' : 's'} authored.</p>

    <dl class="meta-list">
      <div><dt>Checks</dt><dd>${p.total}</dd></div>
      <div><dt>Passed</dt><dd class="${p.total > 0 && p.failed === 0 ? 'v-pass' : p.failed > 0 ? 'v-fail' : ''}">${p.passed}</dd></div>
      <div><dt>Failed</dt><dd>${p.failed}</dd></div>
      <div><dt>Score</dt><dd>${fmt(p.score, '%')}</dd></div>
    </dl>

    <div class="split">
      <div>
        <section aria-labelledby="plan">
          <h2 id="plan">What the plan asserts</h2>
          ${cases}
        </section>
        <section aria-labelledby="run">
          <h2 id="run">Run this plan</h2>
          <pre><code>npx rust-ui-conformance --plan corpus/${escapeHtml(id)}.json \\
  --url http://localhost:8080</code></pre>
          <p>Specification: <a href="${p.w3cSpec}" rel="noopener">${escapeHtml(p.w3cSpec.replace('https://www.w3.org/WAI/ARIA/apg/patterns/', 'APG '))}</a>. WCAG criteria: ${wcag}</p>
        </section>
      </div>
      <aside class="rail" aria-label="Fixtures">
        <b>Fixtures</b>
        <ul>
          ${Object.values(matrix.frameworks)
            .map((fw) => `<li>${escapeHtml(fw.name)}: ${fw.implementedPatterns.includes(id) ? 'present' : 'absent'}</li>`)
            .join('\n          ')}
        </ul>
        <b>Corpus</b>
        <ul><li>corpus/${escapeHtml(id)}.json</li></ul>
      </aside>
    </div>

    <section aria-labelledby="fixtures-h">
      <h2 id="fixtures-h">Framework fixtures</h2>
      <div class="tablewrap">
        <table>
          <thead><tr><th scope="col">Framework</th><th scope="col">State</th><th scope="col">Crate</th></tr></thead>
          <tbody>
        ${fwRows}
          </tbody>
        </table>
      </div>
    </section>`;

  return page({
    depth: 1,
    title: `${p.name} conformance · Rust UI Conformance Lab`,
    description: `W3C APG ${p.name} plan, executed checks and fixture status for Leptos, Dioxus and Yew.`,
    canonical: `${SITE}/patterns/${id}.html`,
    current: 'pattern',
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: `${p.name} conformance`,
      about: p.w3cSpec,
      isPartOf: { '@type': 'WebSite', name: 'Rust UI Conformance Lab', url: `${SITE}/` },
      author: { '@type': 'Person', '@id': `${AUTHOR}/#person`, name: 'Akash Priyadarshi' },
    },
  });
}

function methodPage(matrix: Matrix): string {
  const s = matrix.summary;
  const body = `    <p class="dateline">Method</p>
    <h1>How these numbers are produced</h1>
    <p class="lede">A test plan is data. The runner replays it in a real browser, asserts what the APG requires after every step, and the report is generated from the Playwright JSON report. Nothing is measured by hand.</p>

    <div class="split">
      <div>
        <section aria-labelledby="pipeline">
          <h2 id="pipeline">Pipeline</h2>
          <pre><code>corpus/*.json  →  Ajv schema check  →  Playwright replay
                                   ├─ focus state machine
                                   ├─ ARIA state assertions
                                   └─ axe-core (WCAG 2.1 AA)
results.json   →  extract-matrix.ts  →  matrix.json
matrix.json    →  report, badges, PR summary</code></pre>
        </section>

        <section aria-labelledby="verified">
          <h2 id="verified">What is verified today</h2>
          <ul class="notes">
            <li>${s.totalChecks} checks executed in the last run, ${s.passed} passed, ${s.failed} failed.</li>
            <li>Engines configured: ${escapeHtml(s.enginesConfigured.join(', ') || 'none')}. A green run in one engine is not a claim about the others.</li>
            <li>Plans are validated against <code>schemas/conformance-test-plan.schema.json</code> before execution.</li>
            <li>Click, keyboard and focus assertions come from the plan, so a failure names the step.</li>
          </ul>
        </section>

        <section aria-labelledby="limits">
          <h2 id="limits">What is not verified</h2>
          <ul class="notes">
            <li>Most suites currently drive HTML stubs rather than compiled crate output. Fixture presence in the coverage table means Rust code exists, not that the browser ran it.</li>
            <li>Patterns without a fixture in a crate show “none” for that crate. They are not scored.</li>
            <li>Automated checks cannot replace a manual screen reader pass. A green report is not a conformance certificate.</li>
          </ul>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq">Questions the report answers</h2>
          <dl class="faq">
            <dt>Does a passing run mean my component is accessible?</dt>
            <dd>No. It means the executed plan steps passed: focus targets, ARIA state and axe WCAG 2.1 A/AA rules at those steps. Automated checks miss screen reader semantics and reading order, so a passing run is evidence, not a certificate.</dd>
            <dt>Does the suite test compiled WebAssembly builds?</dt>
            <dd>Not yet. The browser suite drives HTML stubs that mirror each pattern. The Rust fixtures compile for wasm32-unknown-unknown in CI, and linking a served build into the browser run is the next step.</dd>
            <dt>Which browsers are covered?</dt>
            <dd>Chromium and Firefox gate CI. WebKit runs as a non-blocking job: it passes on ubuntu-24.04 but fails focus assertions on the macOS and Windows runners, and the cause is not established yet. A report is only green for the engines it actually ran.</dd>
            <dt>Where do the numbers come from?</dt>
            <dd>From artifacts/conformance-results.json, written by Playwright, and extracted into a matrix by scripts/extract-matrix.ts. The page, the badges and the PR summary all read that one matrix.</dd>
          </dl>
        </section>

        <section aria-labelledby="repro">
          <h2 id="repro">Reproduce</h2>
          <pre><code>npm run typecheck
npm run test:chromium        <span style="color:var(--ink-3)"># writes artifacts/conformance-results.json</span>
node scripts/extract-matrix.ts
npm run build:html
npm run build:badges</code></pre>
        </section>
      </div>
      <aside class="rail" aria-label="Run detail">
        <b>Last run</b>
        <ul>
          <li>${escapeHtml(new Date(s.runAt).toISOString().slice(0, 16).replace('T', ' '))} UTC</li>
          <li>${s.totalChecks} checks</li>
          <li>${s.failed} failures</li>
        </ul>
        <b>Repository</b>
        <ul><li><a href="${REPO}">${REPO.replace('https://', '')}</a></li></ul>
        <b>License</b>
        <ul><li>MIT OR Apache-2.0</li></ul>
      </aside>
    </div>`;

  return page({
    depth: 0,
    title: 'Method · how Rust UI Conformance Lab measures accessibility conformance',
    description: 'Schema validation, Playwright replay, focus state machine and axe-core: how each figure on the conformance report is produced, and what remains unverified.',
    canonical: `${SITE}/method.html`,
    current: 'method',
    body,
    jsonLd: {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Does a passing run mean my component is accessible?","acceptedAnswer":{"@type":"Answer","text":"No. It means the executed plan steps passed: focus targets, ARIA state and axe WCAG 2.1 A/AA rules at those steps. Automated checks miss screen reader semantics and reading order, so a passing run is evidence, not a certificate."}},{"@type":"Question","name":"Does the suite test compiled WebAssembly builds?","acceptedAnswer":{"@type":"Answer","text":"Not yet. The browser suite drives HTML stubs that mirror each pattern. The Rust fixtures compile for wasm32-unknown-unknown in CI, and linking a served build into the browser run is the next step."}},{"@type":"Question","name":"Which browsers are covered?","acceptedAnswer":{"@type":"Answer","text":"The runner supports chromium, firefox and webkit. A report is only green for the engines it actually ran, and the run line names them."}},{"@type":"Question","name":"Where do the numbers come from?","acceptedAnswer":{"@type":"Answer","text":"From artifacts/conformance-results.json, written by Playwright, and extracted into a matrix by scripts/extract-matrix.ts. The page, the badges and the PR summary all read that one matrix."}}]},
  });
}

function favicon(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#1a1918"/><rect x="6" y="8" width="20" height="2.4" fill="#f5f3ee"/><rect x="6" y="14.8" width="13" height="2.4" fill="#c2542a"/><rect x="6" y="21.6" width="17" height="2.4" fill="#f5f3ee"/></svg>`;
}

function robots(): string {
  const aiBots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-Web', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'CCBot'];
  return [
    'User-agent: *',
    'Allow: /',
    '',
    ...aiBots.map((bot) => `User-agent: ${bot}\nAllow: /`),
    '',
    `Sitemap: ${SITE}/sitemap.xml`,
    '',
  ].join('\n');
}

function llms(matrix: Matrix): string {
  const s = matrix.summary;
  const planCount = Object.values(matrix.patterns).filter((p) => p.corpusCases.length > 0).length;
  const caseCount = Object.values(matrix.patterns).reduce((sum, p) => sum + p.corpusCases.length, 0);
  const patternLines = Object.entries(matrix.patterns).map(
    ([id, p]) =>
      '- [' + p.name + '](' + SITE + '/patterns/' + id + '.html): ' + p.corpusCases.length + ' plan cases, ' + p.passed + '/' + p.total + ' checks passed, spec ' + p.w3cSpec
  );
  const lines = [
    '# Rust UI Conformance Lab',
    '',
    '> Open-source keyboard and screen-reader conformance runner for Rust WebAssembly UI built with Leptos, Dioxus or Yew. It replays declarative W3C APG interaction plans in Playwright and asserts focus, ARIA state and axe WCAG 2.1 AA results after each step.',
    '',
    'Last run: ' + s.passed + '/' + s.totalChecks + ' checks passed, ' + s.failed + ' failed. Engines configured: ' + s.enginesConfigured.join(', ') + '. Run at ' + s.runAt + '.',
    '',
    '## Start',
    '',
    '- Run against your app: npx ruic --url http://localhost:8080 --pattern dialog-modal',
    '- List plans: npx ruic --list-patterns',
    '- Source: ' + REPO,
    '- Report: ' + SITE + '/',
    '- Method and limits: ' + SITE + '/method.html',
    '',
    '## What is verified',
    '',
    '- ' + s.totalChecks + ' Playwright checks over ' + caseCount + ' corpus cases in ' + planCount + ' APG plans.',
    '- Focus targets, focus traps, Escape handling and ARIA state come from the plan, so a failure names the step.',
    '- axe-core runs with tags wcag2a, wcag2aa, wcag21a, wcag21aa at each step.',
    '- Plans are validated against schemas/conformance-test-plan.schema.json before execution.',
    '',
    '## What is not verified',
    '',
    '- The browser suite drives HTML stubs, not compiled WASM bundles. Fixtures compile for wasm32-unknown-unknown in CI; linking a served build into the browser run is next.',
    '- Patterns without a fixture in a crate are not scored for that crate.',
    '- Automated checks do not replace a manual screen reader pass. A green run is evidence, not a certificate.',
    '- Chromium and Firefox gate CI. WebKit runs non-blocking: it passes on ubuntu-24.04 but fails focus assertions on macOS and Windows runners for an unestablished reason.',
    '',
    '## Patterns',
    '',
    ...patternLines,
    '',
    '## License',
    '',
    'MIT OR Apache-2.0.',
    '',
  ];
  return lines.join('\n');
}

function sitemap(matrix: Matrix): string {
  const urls = [`${SITE}/`, `${SITE}/method.html`, ...Object.keys(matrix.patterns).map((id) => `${SITE}/patterns/${id}.html`)];
  const today = new Date().toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`;
}

export function generateMatrixHtml(): string {
  const rootDir = process.cwd();
  const matrixPath = path.resolve(rootDir, 'artifacts/conformance-matrix.json');
  const outDir = path.resolve(rootDir, 'artifacts');

  if (!fs.existsSync(matrixPath)) {
    throw new Error(
      `Conformance matrix not found at ${matrixPath}. Run "node scripts/extract-matrix.ts" after a test run.`
    );
  }

  const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf-8')) as Matrix;

  fs.mkdirSync(path.join(outDir, 'patterns'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), indexPage(matrix), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'method.html'), methodPage(matrix), 'utf-8');
  for (const id of Object.keys(matrix.patterns)) {
    fs.writeFileSync(path.join(outDir, 'patterns', `${id}.html`), patternPage(matrix, id), 'utf-8');
  }
  fs.writeFileSync(path.join(outDir, 'favicon.svg'), favicon(), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemap(matrix), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'robots.txt'), robots(), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'llms.txt'), llms(matrix), 'utf-8');

  const outputs = ['index.html', 'method.html', 'favicon.svg', 'sitemap.xml', 'robots.txt', 'llms.txt', ...Object.keys(matrix.patterns).map((id) => `patterns/${id}.html`)];
  console.log(`Generated ${outputs.length} files in ${outDir}`);
  console.log(`  ${matrix.summary.passed}/${matrix.summary.totalChecks} checks · ${matrix.summary.failed} failures`);
  return matrixPath;
}

if (process.argv[1] && process.argv[1].endsWith('generate-matrix-html.ts')) {
  generateMatrixHtml();
}
