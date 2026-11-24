import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    enginesExecuted?: string[];
  };
  frameworks: Record<string, Framework>;
  patterns: Record<string, Pattern>;
}

interface BenchmarkMetrics {
  count: number;
  min: number;
  max: number;
  mean: number;
  stddev: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  opsPerSec: number;
}

interface BenchmarkData {
  timestamp: string;
  version: string;
  environment: {
    nodeVersion: string;
    v8Version: string;
    platform: string;
    arch: string;
    cpus: number;
    cpuModel: string;
    totalMemoryMb: number;
  };
  schemaValidation: {
    ajvCompilation: BenchmarkMetrics;
    individualPlans: Record<string, { planName: string; sizeBytes: number; metrics: BenchmarkMetrics }>;
    aggregateBatch: {
      totalPlansPerBatch?: number;
      batchMetrics: BenchmarkMetrics;
      plansPerSecond?: number;
      throughputPlansPerSec?: number;
    };
    invalidPlanRejection?: {
      rejectionRate: number;
      metrics: BenchmarkMetrics;
    };
  };
  focusTraversal: {
    trees: Record<string, {
      name: string;
      nodeCount: number;
      candidateCount: number;
      focusableCount: number;
      metrics: BenchmarkMetrics;
    }>;
  };
  wasmHandshake: {
    frameworks: Record<string, {
      frameworkName: string;
      port: number;
      coldHandshakeMs: number;
      coldWasmHydrationMs: number;
      warmHandshake: BenchmarkMetrics;
      warmWasmHydration: BenchmarkMetrics;
    }>;
  };
  stepLatency: {
    frameworks: Record<string, {
      frameworkName: string;
      steps: Record<string, BenchmarkMetrics>;
    }>;
  };
}

const SITE = 'https://rust-ui-conformance.vercel.app';
const REPO = 'https://github.com/AkashPriyadarshii/rust-ui-conformance-lab';
const AUTHOR = 'https://akashpriyadarshi.is-a.dev';
const SUMMARY = 'Declarative W3C APG and WCAG 2.1 AA conformance runs for Leptos, Dioxus and Yew WebAssembly components.';
const DESC = 'Keyboard and screen-reader conformance runs for Rust WebAssembly UI: focus traps, ARIA state and axe WCAG 2.1 AA checked after every APG plan step.';

// Patterns with a live WASM fixture and a replay sequence in the playground.
// Keep in sync with APG_SEQUENCES in playgroundPage().
const PLAYGROUND_PATTERNS: Record<string, string> = {
  'dialog-modal': 'dialog',
  'tabs-automatic': 'tabs',
  'pin-otp': 'pin-otp',
};

const executedEngines = (summary: Matrix['summary']): string[] =>
  summary.enginesExecuted && summary.enginesExecuted.length
    ? summary.enginesExecuted
    : summary.enginesConfigured;

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const fmt = (value: number | null, suffix = ''): string =>
  value === null ? 'n/a' : `${value}${suffix}`;

const formatLatency = (ms: number | undefined | null): string => {
  if (ms === undefined || ms === null || isNaN(ms)) return 'n/a';
  if (ms < 0.001) return `${(ms * 1_000_000).toFixed(0)}ns`;
  if (ms < 1) return `${(ms * 1000).toFixed(1)}µs`;
  if (ms < 10) return `${ms.toFixed(2)}ms`;
  return `${ms.toFixed(1)}ms`;
};

const formatOps = (ops: number | undefined | null): string => {
  if (ops === undefined || ops === null || isNaN(ops)) return 'n/a';
  if (ops >= 1_000_000) return `${(ops / 1_000_000).toFixed(2)}M/s`;
  if (ops >= 1_000) return `${(ops / 1_000).toFixed(1)}k/s`;
  return `${ops.toFixed(0)}/s`;
};

function style(depth: number): string {
  const up = '../'.repeat(depth);
  return `
/* Hallmark v2.0.0 · direction: paper lab report · hierarchy by scale and rules · strict anti-AI-slop */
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
body{margin:0;background:var(--bg);color:var(--ink);font:400 16px/1.55 var(--sans);-webkit-font-smoothing:antialiased}
.wrap{max-width:68rem;margin:0 auto;padding:3rem 1.5rem 5rem}
a{color:var(--accent);text-decoration-thickness:1px;text-underline-offset:2px}
a:hover{text-decoration-style:dotted}
a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:1px}
.skip{position:absolute;left:-9999px}
.skip:focus{left:1rem;top:1rem;background:var(--surface);padding:.6rem .9rem;border:1px solid var(--rule-strong);z-index:99}

.topbar{display:flex;flex-wrap:wrap;gap:.8rem 1.2rem;align-items:center;justify-content:space-between;border-bottom:1px solid var(--rule-strong);padding-bottom:.9rem;margin-bottom:2.5rem}
.brand{font:500 13px/1 var(--mono);color:var(--ink-2);text-decoration:none;display:inline-flex;align-items:center;min-height:44px}
.brand b{color:var(--ink);font-weight:500}
.topnav{display:flex;gap:.4rem .8rem;font:400 13px/1 var(--mono);flex-wrap:wrap;align-items:center}
.topnav a{color:var(--ink-2);text-decoration:none;display:inline-flex;align-items:center;min-height:44px;padding:0 .4rem;box-sizing:border-box}
.topnav a:hover{color:var(--ink)}
.topnav a[aria-current="page"]{color:var(--ink);border-bottom:2px solid var(--accent);padding-bottom:2px}

.dateline{font:400 12.5px/1.5 var(--sans);color:var(--ink-3);margin:0 0 .9rem}
h1{font:600 clamp(1.85rem,4.4vw,2.6rem)/1.08 var(--sans);letter-spacing:-.022em;margin:0 0 .8rem;max-width:34ch;text-wrap:balance;overflow-wrap:break-word}
h2{font:600 1.25rem/1.3 var(--sans);letter-spacing:-.012em;color:var(--ink);margin:0 0 .95rem;text-wrap:balance;overflow-wrap:break-word}
h3{font:500 1.05rem/1.35 var(--sans);margin:0 0 .4rem;overflow-wrap:break-word}
p{margin:0 0 1rem;max-width:68ch;overflow-wrap:break-word}
.lede{font-size:1.06rem;color:var(--ink-2);margin:0 0 1.6rem;overflow-wrap:break-word}
.lede code{font-family:var(--mono);font-size:.92em;color:var(--ink);overflow-wrap:anywhere;word-break:break-word}

.cta{display:flex;flex-wrap:wrap;gap:.6rem;margin:0 0 2.5rem}
.btn{display:inline-flex;align-items:center;justify-content:center;font:500 13px/1 var(--mono);padding:.68rem 1rem;min-height:44px;min-width:44px;border:1px solid var(--ink);color:var(--bg);background:var(--ink);text-decoration:none;border-radius:2px;cursor:pointer;white-space:nowrap;box-sizing:border-box}
.btn:hover{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.btn:active{transform:translateY(1px)}
.btn.ghost{background:transparent;color:var(--ink);border-color:var(--rule-strong)}
.btn.ghost:hover{border-color:var(--accent);color:var(--accent);background:transparent}

.btn-sm{display:inline-flex;align-items:center;justify-content:center;font:500 12px/1 var(--mono);padding:.3rem .65rem;min-height:36px;border:1px solid var(--rule-strong);color:var(--ink);background:transparent;text-decoration:none;border-radius:2px;cursor:pointer;white-space:nowrap;box-sizing:border-box}
.btn-sm:hover{border-color:var(--accent);color:var(--accent)}

kbd{display:inline-block;padding:.18em .45em;font-family:var(--mono);font-size:max(11px,.85em);font-weight:500;line-height:1.25;color:var(--ink);background:var(--raised);border:1px solid var(--rule-strong);border-bottom:2px solid var(--rule-strong);border-radius:2px;box-shadow:inset 0 -1px 0 rgba(0,0,0,.06);white-space:nowrap}

.status-pill{display:inline-flex;align-items:center;gap:.45rem;font:500 12px/1 var(--mono);padding:.35rem .65rem;min-height:36px;border:1px solid var(--rule-strong);border-radius:2px;background:var(--surface);color:var(--ink);box-sizing:border-box}
.status-pill .dot{width:7px;height:7px;border-radius:50%;display:inline-block}
.status-pill.ready .dot{background:var(--pass)}
.status-pill.waiting .dot{background:var(--warn)}
.status-pill.error .dot{background:var(--fail)}
.status-pill.restricted .dot{background:#d97706}

.lab-warning-banner{display:flex;align-items:flex-start;gap:.75rem;background:rgba(217,119,6,.08);border:1px solid rgba(217,119,6,.35);border-left:4px solid #d97706;padding:.75rem 1rem;margin-bottom:1.2rem;font:400 13px/1.4 var(--sans);color:var(--ink);border-radius:2px}
.warning-icon{font-size:16px;color:#d97706;flex-shrink:0;line-height:1.2}

.run{border:1px solid var(--rule);border-top:2px solid var(--ink);display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:0 0 3rem;background:var(--surface)}
.run div{padding:.9rem 1rem;border-right:1px solid var(--rule);min-width:0}
.run div:last-child{border-right:0}
.run dt{font:400 12.5px/1.4 var(--sans);color:var(--ink-3);overflow-wrap:break-word}
.run dd{margin:.45rem 0 0;font:500 clamp(1.2rem,4vw,1.5rem)/1 var(--mono);font-variant-numeric:tabular-nums;overflow-wrap:break-word}
.run dd small{display:block;font:400 11.5px/1.5 var(--sans);color:var(--ink-2);margin-top:.4rem;letter-spacing:0;overflow-wrap:break-word}
.v-pass{color:var(--pass)}.v-fail{color:var(--fail)}.v-warn{color:var(--warn)}

section{margin:0 0 3rem}
.tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border-top:1px solid var(--ink);border-bottom:1px solid var(--ink);max-width:100%;margin:0 0 2rem}
table{border-collapse:collapse;width:100%;min-width:32rem;font:400 13.5px/1.45 var(--mono);font-variant-numeric:tabular-nums}
caption{text-align:left;color:var(--ink-2);font:400 12.5px/1.55 var(--sans);padding:.9rem 0 .2rem;caption-side:bottom}
th,td{text-align:left;padding:.62rem .7rem;border-bottom:1px solid var(--rule);vertical-align:middle}
thead th{font:500 12px/1.4 var(--sans);color:var(--ink-2);border-bottom:1px solid var(--rule-strong);white-space:nowrap;background:var(--bg)}
tbody th{font-weight:400}
tbody th a{display:inline-flex;align-items:center;min-height:44px}
tbody tr:last-child td,tbody tr:last-child th{border-bottom:0}
th:first-child,td:first-child{position:sticky;left:0;background:var(--bg);box-shadow:1px 0 0 var(--rule-strong);z-index:1}
thead th:first-child{z-index:2}
td.n{text-align:right}
.state{font-size:12.5px;white-space:nowrap}
.state.yes{color:var(--pass)}
.state.wip{color:var(--warn)}
.state.no{color:var(--ink-3)}

pre{background:var(--raised);border:1px solid var(--rule);border-left:2px solid var(--accent);border-radius:2px;padding:.9rem 1rem;overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%;box-sizing:border-box;margin:0 0 1.4rem;font:400 12.8px/1.65 var(--mono);color:var(--ink)}
pre b{color:var(--pass);font-weight:400}
code{font-family:var(--mono);font-size:.92em;overflow-wrap:anywhere;word-break:break-word}
.notes{margin:0;padding:0;list-style:none;display:grid;gap:.55rem}
.notes li{padding-left:1.15rem;position:relative;color:var(--ink-2);font-size:14.5px;max-width:68ch;overflow-wrap:break-word}
.notes li::before{content:"";position:absolute;left:0;top:.66em;width:7px;height:1px;background:var(--rule-strong)}
.body-copy{margin:0;max-width:68ch;font-size:16px;line-height:1.62;color:var(--ink-2);overflow-wrap:break-word}
.body-copy:first-of-type{color:var(--ink)}
.faq{margin:0;display:grid;gap:1.2rem;max-width:68ch}
.faq dt{font-weight:600;font-size:15.5px;color:var(--ink);overflow-wrap:break-word}
.faq dd{margin:.35rem 0 0;color:var(--ink-2);font-size:14.5px;line-height:1.6;overflow-wrap:break-word}
.split{display:grid;grid-template-columns:minmax(0,1fr) 16rem;gap:2.5rem;align-items:start}
.split > *{min-width:0}
.rail{border-left:1px solid var(--rule-strong);padding-left:1.1rem;font:400 12px/1.7 var(--mono);color:var(--ink-3);min-width:0}
.rail b{display:block;color:var(--ink-2);font:500 12.5px/1.7 var(--sans);margin-bottom:.3rem}
.rail ul{margin:0 0 1.1rem;padding:0;list-style:none}
.rail li{overflow-wrap:anywhere}
.cards{display:grid;gap:1px;background:var(--rule);border:1px solid var(--rule);grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))}
.card{background:var(--surface);padding:1.1rem 1.2rem;min-width:0}
.card p{font-size:14px;color:var(--ink-2);margin:0;overflow-wrap:break-word}
footer{border-top:1px solid var(--rule-strong);padding-top:1.1rem;display:flex;flex-wrap:wrap;gap:.5rem 1.4rem;align-items:center;font:400 12px/1.7 var(--mono);color:var(--ink-3)}
footer a{color:var(--ink-2);display:inline-flex;align-items:center;min-height:44px;padding:0 .2rem}
.back{font:400 12.5px/1.5 var(--mono);margin:0 0 1.5rem}
.back a{text-decoration:none;display:inline-flex;align-items:center;min-height:44px;padding:0 .2rem}
.meta-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:1px;background:var(--rule);border:1px solid var(--rule);margin:0 0 2rem}
.meta-list div{background:var(--surface);padding:.8rem 1rem;min-width:0}
.meta-list dt{font:400 12px/1.4 var(--sans);color:var(--ink-3)}
.meta-list dd{margin:.35rem 0 0;font:400 13px/1.5 var(--mono);overflow-wrap:break-word}

/* Playground Lab Styling */
.lab-toolbar{display:flex;flex-wrap:wrap;gap:.8rem 1.2rem;align-items:center;justify-content:space-between;border:1px solid var(--rule);border-top:2px solid var(--ink);background:var(--surface);padding:.85rem 1rem;margin-bottom:1.5rem}
.lab-group{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap}
.lab-label{font:500 12px/1 var(--mono);color:var(--ink-3);text-transform:uppercase;letter-spacing:.04em}
.lab-select{font:500 13px/1.3 var(--mono);background:var(--bg);color:var(--ink);border:1px solid var(--rule-strong);padding:.45rem .75rem;min-height:44px;border-radius:2px;outline:none;box-sizing:border-box}
.lab-select:focus{border-color:var(--accent)}
.lab-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:1.8rem;align-items:start}
.lab-grid > *{min-width:0}
.lab-viewport{border:1px solid var(--rule-strong);background:var(--surface);border-radius:2px;overflow:hidden;min-width:0}
.viewport-bar{background:var(--raised);border-bottom:1px solid var(--rule);padding:.5rem .8rem;font:400 12px/1.4 var(--mono);color:var(--ink-2);display:flex;justify-content:space-between;align-items:center;gap:.8rem;min-width:0}
.viewport-url{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink-3);direction:rtl;text-align:left;min-width:0;flex:1 1 auto}
.lab-iframe{width:100%;height:450px;border:0;display:block;background:#fff}
.lab-shortcuts{margin-top:.8rem;font:400 12.5px/1.7 var(--mono);color:var(--ink-3);overflow-wrap:break-word}
.lab-shortcuts b{color:var(--ink-2);font-weight:500;font-family:var(--sans)}
.hud-panel{display:flex;flex-direction:column;gap:1.5rem;min-width:0}
.hud-box{border:1px solid var(--rule);background:var(--surface);padding:.9rem 1rem;min-width:0}
.hud-box :is(h2,h3){font:600 13px/1.2 var(--mono);color:var(--ink);margin:0 0 .75rem;padding-bottom:.4rem;border-bottom:1px solid var(--rule);display:flex;justify-content:space-between;align-items:center}
.hud-row{display:flex;justify-content:space-between;gap:.75rem;font:400 12.5px/1.6 var(--mono);border-bottom:1px solid var(--rule);padding:.3rem 0}
.hud-row:last-child{border-bottom:0}
.hud-key{color:var(--ink-3);flex-shrink:0}
.hud-val{color:var(--ink);font-weight:500;text-align:right;overflow-wrap:anywhere;word-break:break-word}
.keylog-stream{max-height:160px;overflow-y:auto;overflow-x:hidden;font:400 11.5px/1.5 var(--mono);border:1px solid var(--rule);background:var(--raised);padding:.4rem .6rem;display:flex;flex-direction:column;gap:.25rem}
.keylog-entry{display:flex;gap:.6rem;align-items:baseline;border-bottom:1px dotted var(--rule);padding-bottom:.2rem;overflow-wrap:anywhere;word-break:break-word}
.keylog-time{color:var(--ink-3);font-size:11.5px}
.keylog-code{color:var(--ink-2)}
.keylog-target{color:var(--accent);margin-left:auto;font-size:11.5px}
.replayer-steps{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:.45rem}
.replayer-step{border:1px solid var(--rule);background:var(--bg);padding:.55rem .75rem;display:flex;justify-content:space-between;align-items:center;gap:.75rem;font-size:12.5px;min-width:0}
.replayer-step.active{border-color:var(--accent);background:var(--surface)}
.step-title{font-weight:500;color:var(--ink);font-size:12px}
.step-desc{font:400 11.5px/1.4 var(--sans);color:var(--ink-2);margin-top:.15rem}
.step-tag{font:500 11.5px/1 var(--mono);padding:.2rem .45rem;border-radius:2px;white-space:nowrap}
.step-tag.pending{background:var(--raised);color:var(--ink-3)}
.step-tag.running{background:var(--accent-soft);color:var(--accent)}
.step-tag.pass{background:rgba(31,122,77,.12);color:var(--pass)}
.step-tag.fail{background:rgba(163,43,43,.12);color:var(--fail)}

@media (max-width:60rem){
  .lab-grid{grid-template-columns:100%;gap:1.5rem}
}
@media (max-width:52rem){
  .split{grid-template-columns:100%;gap:1.5rem}
  .rail{border-left:0;border-top:1px solid var(--rule);padding:1rem 0 0}
}
@media (max-width:40rem){
  .wrap{padding:1.5rem 1rem 3.5rem}
  .run{grid-template-columns:repeat(2,minmax(0,1fr))}
  .run div:nth-child(2){border-right:0}
  .run div:nth-child(1),.run div:nth-child(2){border-bottom:1px solid var(--rule)}
  .btn-sm{min-height:44px;min-width:44px;padding:.5rem .75rem}
  .status-pill{min-height:44px}
  .lab-group{width:100%}
  .cta{gap:.5rem}
  .cta .btn{flex:1 1 auto;text-align:center}
}
@media print{
  :root{--bg:#fff;--surface:#fff;--raised:#fff;--ink:#111;--ink-2:#333;--ink-3:#555;--rule:#bbb;--rule-strong:#111}
  body{font-size:10.5pt}
  .cta,.topnav,.skip,.lab-toolbar{display:none}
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
  current: 'report' | 'playground' | 'benchmarks' | 'method' | 'pattern' | null;
  body: string;
  jsonLd?: Record<string, unknown>;
  generatedAt?: string;
}

function page(opts: PageOptions): string {
  const up = '../'.repeat(opts.depth);
  const nav = [
    { href: `${up}index.html`, label: 'Report', key: 'report' },
    { href: `${up}playground/index.html`, label: 'Playground', key: 'playground' },
    { href: `${up}benchmarks.html`, label: 'Benchmarks', key: 'benchmarks' },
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
  <header class="topbar">
    <a class="brand" href="${up}index.html">Rust UI <b>Conformance Lab</b></a>
    <nav class="topnav" aria-label="Primary">${nav}</nav>
  </header>
  <main id="main">
${opts.body}
  </main>
  <footer>
    <span>Generated ${escapeHtml(new Date(opts.generatedAt || Date.now()).toISOString().slice(0, 10))}</span>
    <a href="${REPO}">${REPO.replace('https://', '')}</a>
    <a href="${AUTHOR}">akashpriyadarshi.is-a.dev</a>
    <span>MIT OR Apache-2.0</span>
  </footer>
</div>
</body>
</html>
`;
}

function runStrip(matrix: Matrix): string {
  const s = matrix.summary;
  const engines = executedEngines(s);
  const engineLabel = engines.join(', ') || 'none recorded';
  const durationStr = s.durationMs ? `${(s.durationMs / 1000).toFixed(1)}s` : 'unrecorded';
  return `<dl class="run">
      <div><dt>Checks run</dt><dd>${s.totalChecks}<small>${Object.keys(matrix.patterns).filter((p) => (matrix.patterns[p]?.total ?? 0) > 0).length} patterns exercised</small></dd></div>
      <div><dt>Passed</dt><dd class="v-pass">${s.passed}<small>${fmt(s.passPercentage, '%')} of executed</small></dd></div>
      <div><dt>Failed</dt><dd class="${s.failed > 0 ? 'v-fail' : ''}">${s.failed}<small>${s.failed === 0 ? 'no failures in this run' : 'see pattern pages'}</small></dd></div>
      <div><dt>Engines &amp; Time</dt><dd>${engines.length}<small>${escapeHtml(engineLabel)} · ${durationStr}</small></dd></div>
    </dl>`;
}

function coverageTable(matrix: Matrix): string {
  const fwKeys = Object.keys(matrix.frameworks);
  const head = `<tr><th scope="col">Pattern</th><th scope="col">Corpus</th><th scope="col">Checks</th><th scope="col">Passed</th><th scope="col">Score</th>${fwKeys
    .map((k) => `<th scope="col">${escapeHtml(matrix.frameworks[k].name)}${matrix.frameworks[k].version === 'unknown' ? '' : ` ${matrix.frameworks[k].version}`}</th>`)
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
        <caption>A “fixture” cell indicates a WebAssembly implementation exists in the crate. Each pattern page lists its APG test sequences and run command.</caption>
        <thead>${head}</thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function installSnippet(matrix: Matrix): string {
  const s = matrix.summary;
  return `<pre><code><span style="color:var(--ink-3)"># replay any declarative APG plan against any served WebAssembly component</span>
npx rust-ui-conformance --pattern dialog-modal --url http://localhost:8081

<span style="color:var(--ink-3)"># this report: ${s.passed}/${s.totalChecks} checks, ${s.failed} failures, ${escapeHtml(executedEngines(s).join(', ') || 'no engine')}</span></code></pre>`;
}

function indexPage(matrix: Matrix): string {
  const s = matrix.summary;
  const runDate = new Date(s.runAt).toISOString().slice(0, 16).replace('T', ' ');
  const planCases = Object.values(matrix.patterns).reduce((sum, p) => sum + p.corpusCases.length, 0);

  const body = `    <p class="dateline">Conformance run ${escapeHtml(runDate)} UTC, extracted from ${escapeHtml(matrix.source)}</p>
    <h1>Accessibility conformance testing for Rust WebAssembly UI</h1>
    <p class="lede">Declarative W3C APG plans, replayed in Playwright against Leptos, Dioxus and Yew components.</p>
    <div class="cta">
      <a class="btn" href="playground/index.html">Open Playground</a>
      <a class="btn ghost" href="benchmarks.html">Benchmarks</a>
      <a class="btn ghost" href="method.html">Methodology</a>
      <a class="btn ghost" href="#quickstart">Run CLI</a>
    </div>
    ${runStrip(matrix)}

    <section aria-labelledby="what">
      <h2 id="what">What this is</h2>
      <p class="body-copy">Rust UI Conformance Lab is an automated, cross-framework test suite for Rust WebAssembly components built with Leptos, Dioxus, or Yew. It replays declarative W3C APG interaction plans in Playwright and asserts focus targets, ARIA attribute states, and axe-core WCAG 2.1 AA accessibility checks after every step. The latest run executed ${s.totalChecks} checks over ${planCases} plan cases: ${s.passed} passed, ${s.failed} failed. Every check derives from Playwright execution outputs without synthetic metrics.</p>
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
          <li>${s.totalChecks} checks across ${executedEngines(s).length} executed engine${executedEngines(s).length === 1 ? '' : 's'}</li>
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
          <li>WASM Handshake Protocol</li>
          <li>axe-core WCAG 2.1 AA per step</li>
          <li>Focus state machine verification</li>
        </ul>
      </aside>
    </div>

    <section id="quickstart" aria-labelledby="quickstart-h">
      <h2 id="quickstart-h">Run one plan</h2>
      ${installSnippet(matrix)}
      <p>The runner reads a JSON plan, executes its steps against the browser DOM, and asserts focus, ARIA state and axe violations after each one. You can test live WebAssembly fixtures directly in the <a href="playground/index.html">Interactive Playground</a>.</p>
    </section>

    <section aria-labelledby="why">
      <h2 id="why">Why this exists</h2>
      <div class="cards">
        <div class="card"><h3>Focus is a state machine</h3><p>The runner asserts roving tabindex, focus traps, and Escape handling step by step instead of inspecting a static DOM snapshot.</p></div>
        <div class="card"><h3>Plans, not prose</h3><p>Each pattern is a JSON file validated against schemas/conformance-test-plan.schema.json, pinpointing failures to an exact step.</p></div>
        <div class="card"><h3>Nothing is hand-typed</h3><p>The report, playground, benchmarks, and badges ingest verified execution artifacts directly. No figure is authored by hand.</p></div>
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
      license: ['https://spdx.org/licenses/MIT.html', 'https://spdx.org/licenses/Apache-2.0.html'],
      programmingLanguage: ['TypeScript', 'Rust'],
      author: { '@type': 'Person', '@id': `${AUTHOR}/#person`, name: 'Akash Priyadarshi', url: AUTHOR },
    },
  });
}

function playgroundPage(): string {
  const body = `    <p class="dateline">Interactive WASM Lab</p>
    <h1>WebAssembly Component Playground</h1>
    <p class="lede">Live testing sandbox for Leptos, Dioxus, and Yew WebAssembly fixtures with real-time DOM activeElement inspection, keyboard telemetry, and step-by-step APG replayer.</p>

    <div class="lab-toolbar">
      <div class="lab-group">
        <label class="lab-label" for="framework-select">Framework</label>
        <select id="framework-select" class="lab-select">
          <option value="leptos" selected>Leptos 0.7 (WASM)</option>
          <option value="dioxus">Dioxus 0.6 (WASM)</option>
          <option value="yew">Yew 0.21 (WASM)</option>
        </select>

        <label class="lab-label" for="pattern-select">Pattern</label>
        <select id="pattern-select" class="lab-select">
          <option value="dialog" selected>Modal Dialog (APG 1.2)</option>
          <option value="tabs">Tabs (Automatic Activation)</option>
          <option value="pin-otp">Segmented PIN &amp; OTP (HTML stub)</option>
        </select>
      </div>

      <div class="lab-group">
        <button class="btn" id="btn-play">▶ Play Sequence</button>
        <button class="btn ghost" id="btn-step">⏭ Step</button>
        <button class="btn ghost" id="btn-reset">↺ Reset</button>
        <div class="status-pill ready" id="handshake-pill">
          <span class="dot"></span>
          <span id="handshake-text">WASM Ready</span>
        </div>
      </div>
    </div>

    <div id="cross-origin-warning" class="lab-warning-banner" style="display:none;" role="alert">
      <span class="warning-icon" aria-hidden="true">⚠</span>
      <div>
        <strong>Cross-Origin / Security Sandbox Active:</strong>
        <span> Direct DOM inspection and keystroke telemetry are restricted across different origins. Serve on the same origin (e.g. <code>http://127.0.0.1:8080/playground/index.html</code>) to enable full activeElement HUD telemetry and APG sequence verification.</span>
      </div>
    </div>

    <div class="lab-grid">
      <div>
        <div class="lab-viewport">
          <div class="viewport-bar">
            <span id="viewport-label">SANDBOX VIEWPORT</span>
            <span class="viewport-url" id="viewport-url">../fixtures/leptos/index.html?pattern=dialog</span>
            <button class="btn ghost btn-sm" id="btn-reload-frame">Reload</button>
          </div>
          <iframe id="wasm-frame" class="lab-iframe" src="../fixtures/leptos/index.html?pattern=dialog" title="Rust WebAssembly Component Sandbox"></iframe>
        </div>

        <div class="lab-shortcuts">
          <b>Keyboard Controls:</b> <kbd>Tab</kbd> advance focus · <kbd>Shift</kbd>+<kbd>Tab</kbd> retreat · <kbd>Escape</kbd> dismiss · <kbd>ArrowRight (→)</kbd> / <kbd>ArrowLeft (←)</kbd> rove tabs · <kbd>0</kbd>–<kbd>9</kbd> input digit · <kbd>Backspace</kbd> delete
        </div>

        <p id="fixture-note" style="display:none;margin-top:.8rem;font:400 12.5px/1.6 var(--mono);color:var(--ink-3)">PIN &amp; OTP replays a static HTML reference fixture (<code>tests/stubs/compliant-pin-otp.html</code>), not a framework WASM build. The framework selector does not apply.</p>

        <div style="margin-top:1.5rem">
          <h2 style="font-size:1.1rem;margin-bottom:.5rem">WASM Handshake Protocol</h2>
          <p style="font-size:14px;color:var(--ink-2)">Every fixture root exposes <code>#conformance-root[data-conformance-ready="true"]</code> once runtime memory is initialized and reactive closures are bound. The test runner observes this handshake before emitting keystrokes.</p>
        </div>
      </div>

      <div class="hud-panel">
        <div class="hud-box">
          <h2>
            <span>activeElement HUD</span>
            <small style="font-weight:400;color:var(--ink-3);font-size:11.5px" id="hud-poll-status">polling 60ms</small>
          </h2>
          <div class="hud-row"><span class="hud-key">Element</span><span class="hud-val" id="hud-element">BODY</span></div>
          <div class="hud-row"><span class="hud-key">Role</span><span class="hud-val" id="hud-role">none</span></div>
          <div class="hud-row"><span class="hud-key">tabindex</span><span class="hud-val" id="hud-tabindex">none</span></div>
          <div class="hud-row"><span class="hud-key">ARIA State</span><span class="hud-val" id="hud-aria">none</span></div>
          <div class="hud-row"><span class="hud-key">Text / Value</span><span class="hud-val" id="hud-text">none</span></div>
        </div>

        <div class="hud-box">
          <h2>
            <span>Keystroke Stream (<span id="keylog-count">0</span>)</span>
            <button class="btn ghost btn-sm" id="btn-clear-log">Clear</button>
          </h2>
          <div class="keylog-stream" id="keylog-stream">
            <div class="keylog-entry"><span class="keylog-time">00:00.000</span><span>Logger initialized. Interact with the sandbox above.</span></div>
          </div>
        </div>

        <div class="hud-box">
          <h2>
            <span>APG Step Replayer</span>
            <small style="font-weight:400;color:var(--ink-3);font-size:11.5px" id="replayer-status">Ready</small>
          </h2>
          <ol class="replayer-steps" id="replayer-steps"></ol>
        </div>
      </div>
    </div>

    <script>
      (function() {
        function escapeHtml(s) {
          return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        }

        const frame = document.getElementById('wasm-frame');
        const fwSelect = document.getElementById('framework-select');
        const patSelect = document.getElementById('pattern-select');
        const urlDisplay = document.getElementById('viewport-url');
        const handshakePill = document.getElementById('handshake-pill');
        const handshakeText = document.getElementById('handshake-text');
        const fixtureNote = document.getElementById('fixture-note');
        const warningBanner = document.getElementById('cross-origin-warning');
        const btnPlay = document.getElementById('btn-play');
        const btnStep = document.getElementById('btn-step');
        const btnReset = document.getElementById('btn-reset');
        const btnReload = document.getElementById('btn-reload-frame');
        const btnClearLog = document.getElementById('btn-clear-log');
        const keylogStream = document.getElementById('keylog-stream');
        const keylogCount = document.getElementById('keylog-count');
        const stepsList = document.getElementById('replayer-steps');
        const replayerStatus = document.getElementById('replayer-status');

        const hudElement = document.getElementById('hud-element');
        const hudRole = document.getElementById('hud-role');
        const hudTabindex = document.getElementById('hud-tabindex');
        const hudAria = document.getElementById('hud-aria');
        const hudText = document.getElementById('hud-text');

        let keyEventCounter = 0;
        let currentStepIndex = 0;
        let isPlaying = false;
        let isStepping = false;
        let playTimer = null;
        let startTime = Date.now();
        let fixtureLoadStartedAt = Date.now();
        let handshakeReady = false;

        const APG_SEQUENCES = {
          dialog: [
            { id: 1, title: 'Trigger Dialog', desc: 'Click trigger to open modal and shift focus inside', target: '[data-conformance-role="open-button"], #open-dialog-btn, button[aria-haspopup="dialog"]', action: 'click', expectFocus: '[data-conformance-role="dialog"] input, [data-conformance-role="dialog"] button, #dialog-first-input, #dialog-close-btn' },
            { id: 2, title: 'Forward Tab Cycle', desc: 'Tab forward to next focusable element inside boundary', action: 'key', key: 'Tab', code: 'Tab', keyCode: 9, expectFocus: '[data-conformance-role="dialog"] *' },
            { id: 3, title: 'Boundary Focus Wrap', desc: 'Tab wraps inside modal without leaking to body', action: 'key', key: 'Tab', code: 'Tab', keyCode: 9, expectFocus: '[data-conformance-role="dialog"] *' },
            { id: 4, title: 'Escape Dismissal', desc: 'Press Escape to dismiss modal and restore focus to trigger', action: 'key', key: 'Escape', code: 'Escape', keyCode: 27, expectFocus: '[data-conformance-role="open-button"], #open-dialog-btn, button[aria-haspopup="dialog"]' }
          ],
          tabs: [
            { id: 1, title: 'Focus First Tab', desc: 'Select initial tab with aria-selected="true" and tabindex="0"', target: '[role="tab"]:first-child, [data-conformance-role="tab"]:first-child', action: 'focus', expectFocus: '[role="tab"]:first-child' },
            { id: 2, title: 'Rove Forward', desc: 'Press ArrowRight to select tab 2 with roving tabindex', action: 'key', key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, expectFocus: '[role="tab"]:nth-child(2)' },
            { id: 3, title: 'Rove End', desc: 'Press ArrowRight to select tab 3', action: 'key', key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, expectFocus: '[role="tab"]:nth-child(3)' },
            { id: 4, title: 'Wrap Around', desc: 'Press ArrowRight at end of tablist to wrap back to first tab', action: 'key', key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, expectFocus: '[role="tab"]:first-child' },
            { id: 5, title: 'Wrap Backward', desc: 'Press ArrowLeft to wrap backward to last tab', action: 'key', key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37, expectFocus: '[role="tab"]:last-child' }
          ],
          'pin-otp': [
            { id: 1, title: 'Input Slot 0', desc: 'Focus slot 0 and type digit 1 to advance focus to slot 1', target: '[data-slot-index="0"], [data-conformance-role="pin-slot"]:first-child', action: 'key_digit', digit: '1', expectFocus: '[data-slot-index="1"]' },
            { id: 2, title: 'Input Slot 1', desc: 'Type digit 2 in slot 1 to advance focus to slot 2', action: 'key_digit', digit: '2', expectFocus: '[data-slot-index="2"]' },
            { id: 3, title: 'Input Slot 2', desc: 'Type digit 3 in slot 2 to advance focus to slot 3', action: 'key_digit', digit: '3', expectFocus: '[data-slot-index="3"]' },
            { id: 4, title: 'Backspace Retreat', desc: 'Press Backspace on slot 3 to retreat focus to slot 2', action: 'key', key: 'Backspace', code: 'Backspace', keyCode: 8, expectFocus: '[data-slot-index="2"]' }
          ]
        };

        function setCrossOriginRestricted(restricted, err) {
          if (restricted) {
            if (warningBanner) warningBanner.style.display = 'flex';
            handshakePill.className = 'status-pill restricted';
            handshakeText.textContent = 'Telemetry Restricted';
            hudElement.textContent = 'restricted (cross-origin)';
            hudRole.textContent = 'n/a';
            hudTabindex.textContent = 'n/a';
            hudAria.textContent = 'n/a';
            hudText.textContent = 'n/a';
            if (err) {
              console.warn('Cross-origin frame inspection restricted:', err.message || err);
            }
          } else {
            if (warningBanner) warningBanner.style.display = 'none';
          }
        }

        function getFixtureUrl() {
          const fw = fwSelect.value;
          const pat = patSelect.value;
          if (pat === 'pin-otp') {
            return '../fixtures/pin-otp/index.html?pattern=pin-otp';
          }
          return '../fixtures/' + fw + '/index.html?pattern=' + pat;
        }

        function loadFixture() {
          const url = getFixtureUrl();
          const isPinOtp = patSelect.value === 'pin-otp';
          if (fixtureNote) fixtureNote.style.display = isPinOtp ? 'block' : 'none';
          fwSelect.disabled = isPinOtp;
          urlDisplay.textContent = url;
          handshakeReady = false;
          fixtureLoadStartedAt = Date.now();
          handshakePill.className = 'status-pill waiting';
          handshakeText.textContent = 'Instantiating WASM...';
          frame.src = url;
          currentStepIndex = 0;
          renderSteps();
        }

        function reloadFrame() {
          handshakeReady = false;
          fixtureLoadStartedAt = Date.now();
          handshakePill.className = 'status-pill waiting';
          handshakeText.textContent = 'Reloading WASM...';
          currentStepIndex = 0;
          renderSteps();
          try {
            if (frame.contentWindow && frame.contentWindow.location) {
              frame.contentWindow.location.reload();
              return;
            }
          } catch(e) {}
          frame.src = getFixtureUrl();
        }

        function renderSteps() {
          const steps = APG_SEQUENCES[patSelect.value] || [];
          stepsList.innerHTML = '';
          steps.forEach(function(s, idx) {
            const li = document.createElement('li');
            li.className = 'replayer-step' + (idx === currentStepIndex ? ' active' : '');
            li.id = 'step-item-' + idx;
            li.innerHTML = '<div><div class="step-title">Step ' + s.id + ': ' + escapeHtml(s.title) + '</div><div class="step-desc">' + escapeHtml(s.desc) + '</div></div><span class="step-tag pending" id="step-tag-' + idx + '">Pending</span>';
            stepsList.appendChild(li);
          });
          replayerStatus.textContent = 'Step 0/' + steps.length;
        }

        function logKeystroke(e) {
          keyEventCounter++;
          keylogCount.textContent = keyEventCounter;
          const now = Date.now() - startTime;
          const mm = String(Math.floor(now / 60000)).padStart(2, '0');
          const ss = String(Math.floor((now % 60000) / 1000)).padStart(2, '0');
          const ms = String(now % 1000).padStart(3, '0');

          const entry = document.createElement('div');
          entry.className = 'keylog-entry';
          const prevented = e.defaultPrevented ? ' [prevented]' : '';
          const targetStr = e.target && e.target.tagName ? e.target.tagName.toLowerCase() + (e.target.id ? '#' + e.target.id : '') : 'unknown';
          entry.innerHTML = '<span class="keylog-time">' + mm + ':' + ss + '.' + ms + '</span><kbd>' + escapeHtml(e.key) + '</kbd><span class="keylog-code">' + escapeHtml(e.code) + prevented + '</span><span class="keylog-target">' + escapeHtml(targetStr) + '</span>';

          keylogStream.appendChild(entry);
          keylogStream.scrollTop = keylogStream.scrollHeight;
        }

        function updateHud() {
          try {
            let doc = null;
            try {
              doc = frame.contentDocument || (frame.contentWindow ? frame.contentWindow.document : null);
            } catch (secErr) {
              setCrossOriginRestricted(true, secErr);
              return;
            }
            if (!doc) return;
            setCrossOriginRestricted(false);
            const el = doc.activeElement;
            if (!el) return;

            let tagDesc = el.tagName.toLowerCase();
            if (el.id) tagDesc += '#' + el.id;
            if (el.className && typeof el.className === 'string') tagDesc += '.' + el.className.trim().split(/\\s+/)[0];

            hudElement.textContent = tagDesc;
            hudRole.textContent = el.getAttribute('role') || el.getAttribute('data-conformance-role') || (el.tagName === 'BUTTON' ? 'button' : el.tagName === 'INPUT' ? 'textbox' : 'none');
            hudTabindex.textContent = el.hasAttribute('tabindex') ? el.getAttribute('tabindex') : (['A','BUTTON','INPUT','SELECT','TEXTAREA'].includes(el.tagName) ? '0 (implicit)' : 'none');

            const ariaAttrs = [];
            for (let i = 0; i < el.attributes.length; i++) {
              const a = el.attributes[i];
              if (a.name.startsWith('aria-')) {
                ariaAttrs.push(a.name + '="' + a.value + '"');
              }
            }
            hudAria.textContent = ariaAttrs.length ? ariaAttrs.join(', ') : 'none';

            let val = el.value !== undefined ? el.value : el.textContent;
            val = (val || '').trim();
            if (val.length > 25) val = val.slice(0, 25) + '…';
            hudText.textContent = val || '(empty)';
          } catch(err) {
            setCrossOriginRestricted(true, err);
          }
        }

        function checkHandshake() {
          try {
            let doc = null;
            try {
              doc = frame.contentDocument;
            } catch (secErr) {
              setCrossOriginRestricted(true, secErr);
              return;
            }
            if (!doc) return;
            const root = doc.querySelector('#conformance-root[data-conformance-ready="true"]');
            if (root) {
              handshakeReady = true;
              handshakePill.className = 'status-pill ready';
              handshakeText.textContent = patSelect.value === 'pin-otp'
                ? 'Fixture Ready (#conformance-root)'
                : 'WASM Ready (#conformance-root)';
            } else if (!handshakeReady && Date.now() - fixtureLoadStartedAt > 12000) {
              handshakePill.className = 'status-pill error';
              handshakeText.textContent = 'WASM Load Failed / Timeout';
            }
          } catch(e) {
            setCrossOriginRestricted(true, e);
          }
        }

        function attachFrameListeners() {
          try {
            let win = null;
            let doc = null;
            try {
              win = frame.contentWindow;
              doc = frame.contentDocument;
            } catch (secErr) {
              setCrossOriginRestricted(true, secErr);
              return;
            }
            if (!win || !doc) return;

            try {
              win.removeEventListener('keydown', logKeystroke, true);
              win.removeEventListener('focusin', updateHud, true);
              win.removeEventListener('focusout', updateHud, true);
            } catch (e) {}

            win.addEventListener('keydown', logKeystroke, true);
            win.addEventListener('focusin', updateHud, true);
            win.addEventListener('focusout', updateHud, true);

            setCrossOriginRestricted(false);
            checkHandshake();
            updateHud();
          } catch(err) {
            setCrossOriginRestricted(true, err);
          }
        }

        frame.addEventListener('load', attachFrameListeners);
        if (frame.contentDocument && frame.contentDocument.readyState === 'complete') {
          attachFrameListeners();
        }

        setInterval(function() {
          checkHandshake();
          updateHud();
        }, 60);

        async function executeStep(stepIndex) {
          const steps = APG_SEQUENCES[patSelect.value] || [];
          if (stepIndex >= steps.length) return false;

          const s = steps[stepIndex];
          const tag = document.getElementById('step-tag-' + stepIndex);
          const item = document.getElementById('step-item-' + stepIndex);

          document.querySelectorAll('.replayer-step').forEach(function(el) {
            el.classList.remove('active');
          });
          if (item) item.classList.add('active');
          if (tag) {
            tag.className = 'step-tag running';
            tag.textContent = 'Running...';
          }

          try {
            let doc = null;
            let win = null;
            try {
              doc = frame.contentDocument;
              win = frame.contentWindow;
            } catch (secErr) {
              setCrossOriginRestricted(true, secErr);
              throw new Error('Frame restricted by cross-origin security');
            }

            if (!doc || !win) throw new Error('Frame unavailable');

            const t0 = performance.now();

            if (s.action === 'click') {
              const targetEl = doc.querySelector(s.target);
              if (targetEl) targetEl.click();
              else throw new Error('Target not found: ' + s.target);
            } else if (s.action === 'focus') {
              const targetEl = doc.querySelector(s.target);
              if (targetEl) targetEl.focus();
              else throw new Error('Target not found: ' + s.target);
            } else if (s.action === 'key') {
              const active = doc.activeElement || doc.body;
              const evDown = new win.KeyboardEvent('keydown', { key: s.key, code: s.code, keyCode: s.keyCode, which: s.keyCode, bubbles: true, cancelable: true });
              active.dispatchEvent(evDown);
              const evUp = new win.KeyboardEvent('keyup', { key: s.key, code: s.code, keyCode: s.keyCode, which: s.keyCode, bubbles: true });
              active.dispatchEvent(evUp);

              if (!evDown.defaultPrevented && s.key === 'Tab') {
                const focusables = Array.from(doc.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]'))
                  .filter(function(el) {
                    return !el.closest('[inert]') && !el.closest('[aria-hidden="true"]');
                  });
                const curIdx = focusables.indexOf(active);
                if (curIdx !== -1) {
                  const nextIdx = s.shiftKey ? (curIdx - 1 + focusables.length) % focusables.length : (curIdx + 1) % focusables.length;
                  focusables[nextIdx].focus();
                }
              }
            } else if (s.action === 'key_digit') {
              if (s.target) {
                const targetEl = doc.querySelector(s.target);
                if (targetEl) targetEl.focus();
              }
              const active = doc.activeElement;
              if (active) {
                active.value = s.digit;
                active.dispatchEvent(new win.Event('input', { bubbles: true }));
                active.dispatchEvent(new win.KeyboardEvent('keydown', { key: s.digit, code: 'Digit' + s.digit, keyCode: 48 + parseInt(s.digit, 10), bubbles: true }));
              }
            }

            await new Promise(function(r) { setTimeout(r, 120); });
            updateHud();

            const tElapsed = (performance.now() - t0).toFixed(1);
            let pass = true;
            if (s.expectFocus) {
              const active = doc.activeElement;
              try {
                pass = active ? active.matches(s.expectFocus) : false;
              } catch (e) {
                pass = false;
              }
            }

            if (tag) {
              if (pass) {
                tag.className = 'step-tag pass';
                tag.textContent = 'PASS (' + tElapsed + 'ms)';
              } else {
                tag.className = 'step-tag fail';
                tag.textContent = 'FAIL (focus mismatch)';
              }
            }
            currentStepIndex = stepIndex + 1;
            replayerStatus.textContent = 'Step ' + currentStepIndex + '/' + steps.length;
            return pass;
          } catch(err) {
            if (tag) {
              tag.className = 'step-tag fail';
              tag.textContent = 'FAIL';
            }
            replayerStatus.textContent = 'Step failed: ' + (err && err.message ? err.message : 'error');
            return false;
          }
        }

        function stopPlayback() {
          isPlaying = false;
          if (playTimer) {
            clearTimeout(playTimer);
            playTimer = null;
          }
          btnPlay.textContent = '▶ Play Sequence';
        }

        async function playNextStep() {
          if (!isPlaying) return;
          const steps = APG_SEQUENCES[patSelect.value] || [];
          if (currentStepIndex >= steps.length) {
            stopPlayback();
            return;
          }
          const success = await executeStep(currentStepIndex);
          if (!success || !isPlaying) {
            stopPlayback();
            return;
          }
          if (currentStepIndex < steps.length && isPlaying) {
            playTimer = setTimeout(playNextStep, 600);
          } else {
            stopPlayback();
          }
        }

        btnStep.addEventListener('click', function() {
          if (isPlaying) stopPlayback();
          if (isStepping) return;
          const steps = APG_SEQUENCES[patSelect.value] || [];
          if (steps.length === 0) return;
          if (currentStepIndex >= steps.length) {
            currentStepIndex = 0;
            renderSteps();
          }
          isStepping = true;
          executeStep(currentStepIndex).catch(function(err) {
            console.warn('Step execution error:', err);
          }).finally(function() {
            isStepping = false;
          });
        });

        btnPlay.addEventListener('click', function() {
          if (isPlaying) {
            stopPlayback();
            return;
          }
          const steps = APG_SEQUENCES[patSelect.value] || [];
          if (steps.length === 0) return;
          if (currentStepIndex >= steps.length) {
            currentStepIndex = 0;
            renderSteps();
          }
          isPlaying = true;
          btnPlay.textContent = '⏹ Stop';
          playNextStep().catch(function(err) {
            console.warn('Play sequence error:', err);
            stopPlayback();
          });
        });

        btnReset.addEventListener('click', function() {
          stopPlayback();
          currentStepIndex = 0;
          renderSteps();
          reloadFrame();
        });

        btnReload.addEventListener('click', function() {
          stopPlayback();
          reloadFrame();
        });

        btnClearLog.addEventListener('click', function() {
          keylogStream.innerHTML = '';
          keyEventCounter = 0;
          keylogCount.textContent = '0';
        });

        // Parse initial URL query params
        const urlParams = new URLSearchParams(window.location.search);
        const reqFw = urlParams.get('framework');
        if (reqFw === 'leptos' || reqFw === 'dioxus' || reqFw === 'yew') {
          fwSelect.value = reqFw;
        }
        if (urlParams.get('pattern')) {
          const p = urlParams.get('pattern');
          if (p === 'dialog-modal' || p === 'dialog') patSelect.value = 'dialog';
          else if (p === 'tabs-automatic' || p === 'tabs') patSelect.value = 'tabs';
          else if (p === 'pin-otp') patSelect.value = 'pin-otp';
        }

        fwSelect.addEventListener('change', function() {
          stopPlayback();
          loadFixture();
        });
        patSelect.addEventListener('change', function() {
          stopPlayback();
          loadFixture();
        });

        loadFixture();
      })();
    </script>
`;

  return page({
    depth: 1,
    title: 'Interactive WASM Lab · Rust UI Conformance Lab',
    description: 'Sandboxed same-origin testbed for Leptos, Dioxus, and Yew WebAssembly components. Features live DOM activeElement inspection, keyboard telemetry, and step-by-step APG replayer.',
    canonical: `${SITE}/playground/index.html`,
    current: 'playground',
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Rust WebAssembly Component Playground',
      description: 'Interactive sandbox for Leptos, Dioxus, and Yew WebAssembly fixtures with activeElement inspection and APG step replay.',
      author: { '@type': 'Person', '@id': `${AUTHOR}/#person`, name: 'Akash Priyadarshi', url: AUTHOR },
    },
  });
}

function benchmarksPage(matrix: Matrix, b: BenchmarkData): string {
  const env = b.environment;
  const benchDate = new Date(b.timestamp).toISOString().slice(0, 16).replace('T', ' ');

  // 1. Schema Validation Table
  const ajv = b.schemaValidation.ajvCompilation;
  const planRows = Object.values(b.schemaValidation.individualPlans)
    .map((p) => `<tr>
      <th scope="row" data-label="Test Plan"><code>${escapeHtml(p.planName)}</code></th>
      <td class="n" data-label="Size">${p.sizeBytes.toLocaleString()} B</td>
      <td class="n" data-label="Throughput">${formatOps(p.metrics.opsPerSec)}</td>
      <td class="n" data-label="p50">${formatLatency(p.metrics.p50)}</td>
      <td class="n" data-label="p90">${formatLatency(p.metrics.p90)}</td>
      <td class="n" data-label="p95">${formatLatency(p.metrics.p95)}</td>
    </tr>`)
    .join('\n');

  // 2. Focus Traversal Table
  const treeRows = Object.entries(b.focusTraversal.trees)
    .map(([key, t]) => `<tr>
      <th scope="row" data-label="DOM Tree">${escapeHtml(t.name)}</th>
      <td class="n" data-label="Total Nodes">${t.nodeCount.toLocaleString()}</td>
      <td class="n" data-label="Candidates">${t.candidateCount}</td>
      <td class="n" data-label="Focusable">${t.focusableCount}</td>
      <td class="n" data-label="Throughput">${formatOps(t.metrics.opsPerSec)}</td>
      <td class="n" data-label="p50">${formatLatency(t.metrics.p50)}</td>
      <td class="n" data-label="p95">${formatLatency(t.metrics.p95)}</td>
    </tr>`)
    .join('\n');

  // 3. WASM Hydration Latency Table
  const wasmRows = Object.entries(b.wasmHandshake.frameworks)
    .map(([key, f]) => `<tr>
      <th scope="row" data-label="Framework">${escapeHtml(f.frameworkName)}</th>
      <td class="n" data-label="Cold Handshake">${formatLatency(f.coldHandshakeMs)}</td>
      <td class="n" data-label="Cold Hydration">${formatLatency(f.coldWasmHydrationMs)}</td>
      <td class="n" data-label="Warm Handshake p50">${formatLatency(f.warmHandshake.p50)}</td>
      <td class="n" data-label="Warm Hydration p50">${formatLatency(f.warmWasmHydration.p50)}</td>
      <td class="n" data-label="Warm p95">${formatLatency(f.warmHandshake.p95)}</td>
    </tr>`)
    .join('\n');

  // 4. APG Interaction Latency Table
  const stepFwKeys = Object.keys(b.stepLatency.frameworks);
  const stepRows: string[] = [];
  if (stepFwKeys.length > 0) {
    const fwFirst = b.stepLatency.frameworks[stepFwKeys[0]];
    const stepNames = Object.keys(fwFirst.steps);

    for (const sName of stepNames) {
      for (const fwKey of stepFwKeys) {
        const fwObj = b.stepLatency.frameworks[fwKey];
        const step = fwObj.steps[sName];
        if (!step) continue;
        stepRows.push(`<tr>
          <th scope="row" data-label="Step"><code>${escapeHtml(sName)}</code> (${escapeHtml(fwObj.frameworkName)})</th>
          <td class="n" data-label="Throughput">${formatOps(step.opsPerSec)}</td>
          <td class="n" data-label="p50">${formatLatency(step.p50)}</td>
          <td class="n" data-label="p90">${formatLatency(step.p90)}</td>
          <td class="n" data-label="p95">${formatLatency(step.p95)}</td>
          <td class="n" data-label="Min">${formatLatency(step.min)}</td>
          <td class="n" data-label="Max">${formatLatency(step.max)}</td>
        </tr>`);
      }
    }
  }

  const batchRate = b.schemaValidation.aggregateBatch.plansPerSecond ?? b.schemaValidation.aggregateBatch.throughputPlansPerSec ?? 0;

  const fwList = Object.values(b.wasmHandshake.frameworks);
  const fastestHydration = fwList.reduce(
    (best, cur) => (cur.warmWasmHydration.p50 < best.warmWasmHydration.p50 ? cur : best),
    fwList[0]
  );
  const fastestWarmHydrationMs = formatLatency(fastestHydration?.warmWasmHydration.p50);
  const fastestWarmFwName = fastestHydration?.frameworkName.split(' ')[0] ?? 'Yew';

  const body = `    <p class="dateline">Measured ${escapeHtml(benchDate)} UTC · Node ${escapeHtml(env.nodeVersion)} · ${escapeHtml(env.cpuModel)}</p>
    <h1>Performance &amp; Latency Telemetry</h1>
    <p class="lede">Empirical throughput and microsecond latency measurements across Ajv schema validation, DOM focus traversal, Rust WASM hydration, and APG step replay.</p>

    <div class="cta">
      <a class="btn" href="playground/index.html">Interactive Playground</a>
      <a class="btn ghost" href="index.html">Conformance Report</a>
      <a class="btn ghost" href="method.html">Methodology</a>
    </div>

    <dl class="run">
      <div><dt>Ajv Compilation</dt><dd>${formatOps(ajv.opsPerSec)}<small>${formatLatency(ajv.p50)} p50 compilation</small></dd></div>
      <div><dt>Batch Validation</dt><dd class="v-pass">${formatOps(batchRate)}<small>${b.schemaValidation.aggregateBatch.totalPlansPerBatch} bundled plans/s</small></dd></div>
      <div><dt>Focus Traversal</dt><dd>${formatOps(b.focusTraversal.trees.small?.metrics.opsPerSec || 0)}<small>small DOM (~25 nodes)</small></dd></div>
      <div><dt>WASM Hydration</dt><dd class="v-pass">${fastestWarmHydrationMs}<small>fastest warm p50 (${escapeHtml(fastestWarmFwName)})</small></dd></div>
    </dl>

    <section aria-labelledby="bench-schema">
      <h2 id="bench-schema">1. Ajv Schema Compilation &amp; Plan Validation</h2>
      <p class="body-copy">Validating test plans before execution guarantees test integrity. Compiled against <code>schemas/conformance-test-plan.schema.json</code>. Schema compilation achieves ${ajv.opsPerSec} ops/sec (p50: ${formatLatency(ajv.p50)}, p95: ${formatLatency(ajv.p95)}). Aggregate batch validation processes ${Math.round(batchRate).toLocaleString()} plans/s.</p>

      <div class="tablewrap">
        <table>
          <caption>Measured throughput and percentiles across individual W3C APG corpus plans.</caption>
          <thead>
            <tr>
              <th scope="col">Test Plan</th>
              <th scope="col" class="n">Size</th>
              <th scope="col" class="n">Throughput</th>
              <th scope="col" class="n">p50</th>
              <th scope="col" class="n">p90</th>
              <th scope="col" class="n">p95</th>
            </tr>
          </thead>
          <tbody>${planRows}</tbody>
        </table>
      </div>
    </section>

    <section aria-labelledby="bench-focus">
      <h2 id="bench-focus">2. Dynamic DOM Focus Traversal</h2>
      <p class="body-copy">Measures the throughput of the focus engine auto-discovery algorithm traversing synthetic DOM structures, strictly filtering out inert subtrees, hidden ancestors, and zero-box elements in compliance with HTML tabindex ordering.</p>

      <div class="tablewrap">
        <table>
          <caption>Sequential focusable element auto-discovery throughput across varying DOM scales.</caption>
          <thead>
            <tr>
              <th scope="col">DOM Scale &amp; Structure</th>
              <th scope="col" class="n">Total Nodes</th>
              <th scope="col" class="n">Candidates</th>
              <th scope="col" class="n">Focusable</th>
              <th scope="col" class="n">Throughput</th>
              <th scope="col" class="n">p50</th>
              <th scope="col" class="n">p95</th>
            </tr>
          </thead>
          <tbody>${treeRows}</tbody>
        </table>
      </div>
    </section>

    <section aria-labelledby="bench-wasm">
      <h2 id="bench-wasm">3. WebAssembly Cold &amp; Warm Hydration Latency</h2>
      <p class="body-copy">Handshake latency measures the round-trip from browser navigation to the appearance of <code>#conformance-root[data-conformance-ready="true"]</code>. Hydration latency isolates WASM module initialization and reactive DOM binding.</p>

      <div class="tablewrap">
        <table>
          <caption>Time-to-ready and WASM hydration latency across Leptos 0.7, Dioxus 0.6, and Yew 0.21.</caption>
          <thead>
            <tr>
              <th scope="col">Framework &amp; Version</th>
              <th scope="col" class="n">Cold Handshake</th>
              <th scope="col" class="n">Cold Hydration</th>
              <th scope="col" class="n">Warm Handshake (p50)</th>
              <th scope="col" class="n">Warm Hydration (p50)</th>
              <th scope="col" class="n">Warm (p95)</th>
            </tr>
          </thead>
          <tbody>${wasmRows}</tbody>
        </table>
      </div>
    </section>

    <section aria-labelledby="bench-steps">
      <h2 id="bench-steps">4. APG Interaction Step Replay Latency</h2>
      <p class="body-copy">Measures the execution latency of individual APG plan steps replayed inside live headless Chromium sessions against native Rust WebAssembly components.</p>

      <div class="tablewrap">
        <table>
          <caption>Measured latency and operations per second per interaction step.</caption>
          <thead>
            <tr>
              <th scope="col">Step &amp; Framework</th>
              <th scope="col" class="n">Throughput</th>
              <th scope="col" class="n">p50</th>
              <th scope="col" class="n">p90</th>
              <th scope="col" class="n">p95</th>
              <th scope="col" class="n">Min</th>
              <th scope="col" class="n">Max</th>
            </tr>
          </thead>
          <tbody>${stepRows.join('\n')}</tbody>
        </table>
      </div>
    </section>

    <aside class="rail" style="border-left:0;border-top:1px solid var(--rule-strong);padding:1.5rem 0;margin-top:2rem" aria-label="Data Provenance">
      <b>Data Provenance</b>
      <p style="font-size:13px;color:var(--ink-2);margin:.4rem 0">All figures extracted directly from <code>artifacts/benchmarks.json</code> generated by <code>scripts/benchmark.ts</code>. Zero synthetic figures.</p>
    </aside>
`;

  return page({
    depth: 0,
    title: 'Performance & Latency Telemetry · Rust UI Conformance Lab',
    description: 'Measured throughput and latency for Ajv schema validation, DOM focus traversal, Rust WASM hydration, and APG step replay across Leptos, Dioxus, and Yew.',
    canonical: `${SITE}/benchmarks.html`,
    current: 'benchmarks',
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: 'Rust UI Conformance Lab Performance & Latency Telemetry',
      description: 'Measured throughput and latency for Ajv schema validation, DOM focus traversal, Rust WASM hydration, and APG step replay.',
      author: { '@type': 'Person', '@id': `${AUTHOR}/#person`, name: 'Akash Priyadarshi', url: AUTHOR },
    },
  });
}

function methodPage(matrix: Matrix): string {
  const s = matrix.summary;
  const engines = executedEngines(s);
  const engineList = engines.length ? engines.join(', ') : 'none recorded';
  const body = `    <p class="dateline">Methodology &amp; Architecture</p>
    <h1>How accessibility conformance is measured</h1>
    <p class="lede">A test plan is declarative data. The runner executes it against a real browser, asserts what the W3C APG requires after every step, and publishes the Playwright results directly. Nothing is measured by hand.</p>

    <div class="split">
      <div>
        <section aria-labelledby="pipeline">
          <h2 id="pipeline">The TDD Conformance Pipeline</h2>
          <pre><code>corpus/*.json  →  Ajv schema check  →  Playwright replay
                                   ├─ focus state machine
                                   ├─ compound ARIA state assertions
                                   └─ axe-core (WCAG 2.1 AA)
results.json   →  extract-matrix.ts  →  conformance-matrix.json
matrix.json    →  report, playground, benchmarks, badges</code></pre>
          <p class="body-copy">The core design tenet of the lab is Test-Driven Conformance (TDD). Every pattern is defined in a declarative JSON test plan under <code>corpus/</code> that strictly adheres to <code>schemas/conformance-test-plan.schema.json</code>. Under TDD law, negative stubs demonstrating missing focus traps or absent ARIA attributes must fail before compliant fixtures pass.</p>
        </section>

        <section aria-labelledby="handshake">
          <h2 id="handshake">The WASM Handshake Protocol</h2>
          <p class="body-copy">Unlike traditional HTML applications where DOM elements are interactive immediately upon parser tokenization, WebAssembly components have an asynchronous initialization boundary. The browser must fetch the <code>.wasm</code> module, compile bytecode, instantiate memory, execute initialization routines, and bind reactive signals to DOM nodes.</p>
          <p class="body-copy">To eliminate test flakes caused by race conditions, every fixture crate implements the WASM Handshake Protocol by exposing:</p>
          <pre><code>&lt;div id="conformance-root" data-conformance-ready="true"&gt;
  &lt;!-- Native Leptos, Dioxus, or Yew reactive component tree --&gt;
&lt;/div&gt;</code></pre>
          <p class="body-copy">The test runner blocks interaction until the browser exposes this attribute. Active element assertions use <code>expect.poll</code> to observe focus settling across animation frames without arbitrary timeouts.</p>
        </section>

        <section aria-labelledby="multi-browser">
          <h2 id="multi-browser">Multi-Browser Parity</h2>
          <p class="body-copy">This published report covers ${escapeHtml(engineList)}. The CI workflow additionally runs Firefox and WebKit, but those runs are not merged into the figures on this page.</p>
          <ul class="notes">
            <li><b>Chromium (Blink)</b>: Baseline for every number in this report; runs the full fixture suite and visual regression tests.</li>
            <li><b>Firefox (Gecko)</b>: Blocking CI job on ubuntu-24.04, validating focus management and roving tabindex. Results are not merged into this artifact yet.</li>
            <li><b>WebKit (Safari)</b>: Non-blocking CI job (<code>continue-on-error</code>). Platform differences in key events on macOS and Windows runners require special handling.</li>
          </ul>
        </section>

        <section aria-labelledby="provenance">
          <h2 id="provenance">Verifiable CI Provenance</h2>
          <p class="body-copy">An immutable pipeline generates all metrics and reports. Playwright outputs <code>artifacts/conformance-results.json</code>, which <code>scripts/extract-matrix.ts</code> parses into <code>artifacts/conformance-matrix.json</code>. The matrix report, interactive playground, benchmark tables, and SVG badges ingest this single file directly. There is zero human data entry.</p>
        </section>

        <section aria-labelledby="repro">
          <h2 id="repro">Reproduce Locally</h2>
          <pre><code>npm run build:fixtures       <span style="color:var(--ink-3)"># compiles Leptos, Dioxus, Yew WASM</span>
npm run test:chromium        <span style="color:var(--ink-3)"># executes full Playwright suite</span>
node scripts/extract-matrix.ts
npm run build:html           <span style="color:var(--ink-3)"># generates dashboard and playground</span>
npm run bench                <span style="color:var(--ink-3)"># measures validation & traversal latency</span></code></pre>
        </section>
      </div>

      <aside class="rail" aria-label="Run detail">
        <b>Last Run</b>
        <ul>
          <li>${escapeHtml(new Date(s.runAt).toISOString().slice(0, 16).replace('T', ' '))} UTC</li>
          <li>${s.totalChecks} checks executed</li>
          <li>${s.failed} failures</li>
          <li>${s.passPercentage}% pass rate</li>
        </ul>
        <b>Engines in this run</b>
        <ul>
          ${engines.map((e) => `<li>${escapeHtml(e)}</li>`).join('\n          ')}
        </ul>
        <b>Repository</b>
        <ul><li><a href="${REPO}">${REPO.replace('https://', '')}</a></li></ul>
        <b>License</b>
        <ul><li>MIT OR Apache-2.0</li></ul>
      </aside>
    </div>`;

  return page({
    depth: 0,
    title: 'Methodology · Rust UI Conformance Lab',
    description: 'Schema validation, Playwright replay, focus state machine, WASM handshake protocol, and axe-core: how every figure is verified.',
    canonical: `${SITE}/method.html`,
    current: 'method',
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: 'Rust UI Conformance Lab Testing Methodology',
      description: 'Formal specification for WebAssembly UI accessibility conformance testing and the WASM Handshake Protocol.',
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

  const planExists = fs.existsSync(path.resolve(process.cwd(), 'corpus', `${id}.json`));
  const specLabel = p.w3cSpec.includes('w3.org/WAI/ARIA/apg') ? 'W3C APG Spec ↗' : 'Reference ↗';
  const apgSlug = p.w3cSpec.replace('https://www.w3.org/WAI/ARIA/apg/patterns/', '').replace(/\/$/, '');
  const specText = p.w3cSpec.includes('w3.org/WAI/ARIA/apg') ? (apgSlug ? `APG ${apgSlug}` : 'W3C APG Patterns') : p.w3cSpec;
  const runBlock = planExists
    ? `<pre><code>npx rust-ui-conformance --pattern ${escapeHtml(id)} \\
  --url http://localhost:8081${id === 'tabs-automatic' ? '?pattern=tabs' : ''}</code></pre>`
    : '<p>No corpus plan is authored for this pattern yet, so there is nothing to replay.</p>';

  // Only patterns with a live fixture and a playground sequence get the sandbox CTA.
  const playgroundPatternQuery = PLAYGROUND_PATTERNS[id];
  const playgroundCta = playgroundPatternQuery
    ? `<a class="btn" href="../playground/index.html?pattern=${escapeHtml(playgroundPatternQuery)}">Open in Playground</a>`
    : planExists
      ? '<a class="btn" href="#run">Run this plan</a>'
      : '';
  const cta = [playgroundCta, `<a class="btn ghost" href="${escapeHtml(p.w3cSpec)}" target="_blank" rel="noopener">${specLabel}</a>`]
    .filter(Boolean)
    .join('\n      ');

  const body = `    <p class="back"><a href="../index.html">← All patterns</a></p>
    <p class="dateline">Pattern ${escapeHtml(id)}</p>
    <h1>${escapeHtml(p.name)}</h1>
    <p class="lede">${p.total > 0 ? `${p.passed} of ${p.total} checks passed in the last run.` : 'This pattern is declared but has no executed checks yet.'} ${p.corpusCases.length} plan case${p.corpusCases.length === 1 ? '' : 's'} authored.</p>

    <div class="cta">
      ${cta}
    </div>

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
          ${runBlock}
          <p>Specification: <a href="${p.w3cSpec}" rel="noopener">${escapeHtml(specText)}</a>. WCAG criteria: ${wcag}</p>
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
        <ul><li>${planExists ? `corpus/${escapeHtml(id)}.json` : 'no plan authored'}</li></ul>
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
      author: { '@type': 'Person', '@id': `${AUTHOR}/#person`, name: 'Akash Priyadarshi', url: AUTHOR },
    },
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
      '- [' + p.name + '](' + SITE + '/patterns/' + id + '.html): ' + p.corpusCases.length + ' plan ' + (p.corpusCases.length === 1 ? 'case' : 'cases') + ', ' + p.passed + '/' + p.total + ' checks passed, spec ' + p.w3cSpec
  );
  const lines = [
    '# Rust UI Conformance Lab',
    '',
    '> Open-source keyboard and screen-reader conformance runner for Rust WebAssembly UI built with Leptos, Dioxus or Yew. It replays declarative W3C APG interaction plans in Playwright and asserts focus, ARIA state and axe WCAG 2.1 AA results after each step.',
    '',
    'Last run: ' + s.passed + '/' + s.totalChecks + ' checks passed, ' + s.failed + ' failed. Engines configured: ' + s.enginesConfigured.join(', ') + '. Run at ' + s.runAt + '.',
    '',
    '## Author & Project',
    '',
    '- Author: Akash Priyadarshi (https://akashpriyadarshi.is-a.dev)',
    '- GitHub: ' + REPO,
    '- Canonical Domain: ' + SITE,
    '- Live Site: ' + SITE,
    '',
    '## Navigation',
    '',
    '- Conformance Report: ' + SITE + '/',
    '- Interactive Playground: ' + SITE + '/playground/index.html',
    '- Performance Telemetry: ' + SITE + '/benchmarks.html',
    '- Testing Methodology: ' + SITE + '/method.html',
    '- Source: ' + REPO,
    '',
    '## Start',
    '',
    '- Run against your app: npx ruic --url http://localhost:8081 --pattern dialog-modal',
    '- List plans: npx ruic --list-patterns',
    '',
    '## What is verified',
    '',
    '- ' + s.totalChecks + ' Playwright checks over ' + caseCount + ' corpus cases in ' + planCount + ' APG plans.',
    '- Focus targets, focus traps, Escape handling and ARIA state come from the plan, so a failure names the step.',
    '- axe-core runs with tags wcag2a, wcag2aa, wcag21a, wcag21aa at each step.',
    '- Plans are validated against schemas/conformance-test-plan.schema.json before execution.',
    '- WASM Handshake Protocol (#conformance-root[data-conformance-ready="true"]) ensures runtime readiness.',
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
  const urls = [
    `${SITE}/`,
    `${SITE}/playground/index.html`,
    `${SITE}/benchmarks.html`,
    `${SITE}/method.html`,
    ...Object.keys(matrix.patterns).map((id) => `${SITE}/patterns/${id}.html`)
  ];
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
  const benchPath = path.resolve(rootDir, 'artifacts/benchmarks.json');
  const outDir = path.resolve(rootDir, 'artifacts');

  if (!fs.existsSync(matrixPath)) {
    throw new Error(
      `Conformance matrix not found at ${matrixPath}. Run "node scripts/extract-matrix.ts" after a test run.`
    );
  }

  const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf-8')) as Matrix;

  let benchmarks: BenchmarkData | null = null;
  if (fs.existsSync(benchPath)) {
    try {
      benchmarks = JSON.parse(fs.readFileSync(benchPath, 'utf-8')) as BenchmarkData;
    } catch(e) {
      console.warn(`Could not parse benchmarks.json at ${benchPath}:`, e);
    }
  }

  // Ensure artifacts/fixtures/pin-otp/index.html exists for Playground
  const pinOtpStubSource = path.resolve(rootDir, 'tests/stubs/compliant-pin-otp.html');
  const pinOtpFixtureDir = path.resolve(outDir, 'fixtures/pin-otp');
  const pinOtpFixtureTarget = path.join(pinOtpFixtureDir, 'index.html');
  if (fs.existsSync(pinOtpStubSource)) {
    fs.mkdirSync(pinOtpFixtureDir, { recursive: true });
    fs.copyFileSync(pinOtpStubSource, pinOtpFixtureTarget);
  }

  // Ensure WASM framework fixtures exist and index.html files have valid relative URLs
  for (const fw of ['leptos', 'dioxus', 'yew']) {
    const srcDist = path.resolve(rootDir, `fixtures/${fw}/dist`);
    const targetDir = path.resolve(outDir, `fixtures/${fw}`);
    if (fs.existsSync(srcDist)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
      fs.mkdirSync(targetDir, { recursive: true });
      fs.cpSync(srcDist, targetDir, { recursive: true });
    }
    const fwArtifactHtml = path.join(targetDir, 'index.html');
    if (fs.existsSync(fwArtifactHtml)) {
      let html = fs.readFileSync(fwArtifactHtml, 'utf-8');
      const original = html;
      html = html.replace(/snippets\\[^"'\s>]+/g, (m) => m.replace(/\\/g, '/'));
      html = html.replace(/(['"])\/(conformance-fixture-[^'"]+)(['"])/g, '$1./$2$3');
      html = html.replace(/(['"])\/(snippets\/[^'"]+)(['"])/g, '$1./$2$3');
      if (html !== original) {
        fs.writeFileSync(fwArtifactHtml, html, 'utf-8');
      }
    }
  }

  fs.mkdirSync(path.join(outDir, 'patterns'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'playground'), { recursive: true });

  fs.writeFileSync(path.join(outDir, 'index.html'), indexPage(matrix), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'playground/index.html'), playgroundPage(), 'utf-8');
  if (benchmarks) {
    fs.writeFileSync(path.join(outDir, 'benchmarks.html'), benchmarksPage(matrix, benchmarks), 'utf-8');
  }
  fs.writeFileSync(path.join(outDir, 'method.html'), methodPage(matrix), 'utf-8');
  for (const id of Object.keys(matrix.patterns)) {
    fs.writeFileSync(path.join(outDir, 'patterns', `${id}.html`), patternPage(matrix, id), 'utf-8');
  }
  fs.writeFileSync(path.join(outDir, 'favicon.svg'), favicon(), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemap(matrix), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'robots.txt'), robots(), 'utf-8');
  fs.writeFileSync(path.join(outDir, 'llms.txt'), llms(matrix), 'utf-8');

  const outputs = [
    'index.html',
    'playground/index.html',
    'benchmarks.html',
    'method.html',
    'favicon.svg',
    'sitemap.xml',
    'robots.txt',
    'llms.txt',
    ...Object.keys(matrix.patterns).map((id) => `patterns/${id}.html`)
  ];
  console.log(`Generated ${outputs.length} files in ${outDir}`);
  console.log(`  ${matrix.summary.passed}/${matrix.summary.totalChecks} checks · ${matrix.summary.failed} failures`);
  return matrixPath;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateMatrixHtml();
}
