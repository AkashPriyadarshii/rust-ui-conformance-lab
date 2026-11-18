# Rust UI Conformance Lab

[![Conformance suite](https://github.com/AkashPriyadarshii/rust-ui-conformance-lab/actions/workflows/conformance.yml/badge.svg)](https://github.com/AkashPriyadarshii/rust-ui-conformance-lab/actions/workflows/conformance.yml)
[![APG conformance](artifacts/badges/conformance-summary.svg)](https://rust-ui-conformance.vercel.app/)
[![W3C APG 1.2](https://img.shields.io/badge/W3C%20APG-1.2-lightgrey.svg)](https://www.w3.org/WAI/ARIA/apg/)
[![WCAG 2.1 AA](https://img.shields.io/badge/WCAG-2.1%20AA-lightgrey.svg)](https://www.w3.org/TR/WCAG21/)
[![npm](https://img.shields.io/npm/v/rust-ui-conformance-lab.svg)](https://www.npmjs.com/package/rust-ui-conformance-lab)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](#license)

Keyboard and screen-reader behaviour tests for Rust WebAssembly UI components. Point it at a Leptos, Dioxus or Yew app that is already running and it replays a W3C APG interaction plan step by step: focus targets, focus traps, Escape handling, ARIA state, then an axe WCAG 2.1 A/AA scan at each step. Failures name the step, not the file.

![The published report: 41 checks, 41 passed, engine list and per-pattern coverage](docs/assets/report.png)

**[Read the latest run →](https://rust-ui-conformance.vercel.app/)** · **[How the numbers are produced →](https://rust-ui-conformance.vercel.app/method.html)**

## Quickstart

![ruic listing the bundled plans and running the dialog plan: 3 checks, 3 passed](docs/assets/demo.gif)

Requires Node 23.6 or newer (the scripts run TypeScript directly).

```bash
# install the runner
npm i -D rust-ui-conformance-lab

# against your own dev server
npx ruic --url http://localhost:8080 --pattern dialog-modal

# list the bundled plans
npx ruic --list-patterns

# machine-readable output
npx ruic --url http://localhost:8080 --pattern tabs-automatic --format json --browser firefox
```

The `--list-patterns` output looks like this (all six bundled plans are listed):

```text
Available W3C APG Test Plans:
  - dialog-modal            : W3C APG Modal Dialog Pattern Conformance (3 tests)
  - tabs-automatic          : W3C APG Tabs with Automatic Activation Conformance (1 tests)
  ...
```

`rust-ui-conformance` is also a binary name if `ruic` clashes with something in your project. From a clone, `npm run cli -- ...` takes the same flags.

From a clone:

```bash
git clone https://github.com/AkashPriyadarshii/rust-ui-conformance-lab
cd rust-ui-conformance-lab
npm install
npx playwright install chromium firefox webkit
npm run test:chromium        # 41 checks against the stub corpus
npm run build:html           # rebuild the report in artifacts/
```

The target must expose `#conformance-root[data-conformance-ready="true"]` once the WASM app has mounted. Every fixture in `fixtures/` does this, and the runner waits on it instead of sleeping.

## How it works

```mermaid
flowchart LR
  A[corpus/*.json<br/>APG plan] --> B[src/runner/interpreter.ts<br/>drives the page]
  B --> C[focus-engine.ts<br/>focus + ARIA assertions]
  B --> D[axe-audit.ts<br/>WCAG 2.1 A/AA]
  C --> E[artifacts/conformance-results.json]
  D --> E
  E --> F[scripts/extract-matrix.ts]
  F --> G[scripts/generate-matrix-html.ts<br/>site, badges, PR summary]
```

A plan is data: steps with an action and an expected visible, focus or ARIA state. The runner executes the steps in order and fails the step, not the file. Nothing on the published site is typed by hand; `npm run build:html` renders it from the last Playwright run.

## What a plan looks like

A plan is JSON, one file per APG pattern, validated against `schemas/conformance-test-plan.schema.json`:

```json
{
  "patternId": "dialog-modal",
  "wcagCriteria": ["2.1.1", "2.1.2", "2.4.3", "4.1.2"],
  "fixtures": { "route": "/conformance?pattern=dialog-modal" },
  "tests": [
    {
      "testId": "dialog-focus-trap",
      "sequence": [
        { "step": 2, "action": { "type": "key_press", "key": "Tab" }, "expected": { "focus": "[data-testid=close]" } }
      ]
    }
  ]
}
```

Steps assert a focus target, a visible/hidden state, or an ARIA attribute after each action. `src/runner/focus-engine.ts` walks the tab order; `src/runner/axe-audit.ts` audits the same step with axe-core tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`.

## Scope, stated honestly

Verified today: 41 browser checks over 6 APG plans (dialog, tabs, combobox, menu button, tree view, accordion), each check asserting focus, state and axe results, driven by hand-written HTML stubs that mirror every pattern in `tests/stubs/`.

Not verified yet: the browser suite does not load a built WASM bundle. `fixtures/{leptos,dioxus,yew}` implement the dialog and tabs patterns and CI only runs `cargo check --target wasm32-unknown-unknown`. Tree view, accordion and combobox have plans but no fixture in any crate, so the report prints `none` for them. The published page states the same thing; it is generated from `artifacts/conformance-results.json`, never edited by hand.

Chromium and Firefox gate CI. WebKit runs as a non-blocking job: it passes on `ubuntu-24.04` (39 passed, 2 skipped) but fails focus assertions on the macOS and Windows runners, and the cause is not established yet. A report is green only for the engines in its run line.

## CLI

The binary is `ruic` (`npm run cli --` from a clone). It runs one plan against any page that mounts the WASM handshake (`#conformance-root[data-conformance-ready="true"]`).

| Flag | Meaning |
| --- | --- |
| `-u, --url` | Page to drive, `http(s)://` or `file://` |
| `-p, --pattern` | ID from `--list-patterns`, or a path to your own plan JSON |
| `-b, --browser` | `chromium` (default), `firefox`, `webkit` |
| `-t, --timeout` | Handshake timeout in ms (default `15000`) |
| `-f, --format` | `pretty` (default) or `json` |
| `--headless` / `--no-headless` | Headless by default; `--no-headless` watches the run |
| `--list-patterns` | Print every bundled plan |
| `-h, --help`, `-v, --version` | Usage and version |

The binary resolves the bundled corpus from the package, so it runs from any directory, and a plan whose `patternId` matches is found even when the file name differs. Exit codes: `0` every check passed, `1` a check or the browser failed, `2` usage error or a plan that cannot load, `130` interrupted.

## Repository layout

```
corpus/       APG plans as JSON (6 patterns, 12 cases)
schemas/      JSON schema the plans are validated against
src/cli.ts    the ruic binary
src/runner/   interpreter, focus state machine, axe audit
fixtures/     Leptos 0.7, Dioxus 0.6, Yew 0.21 reference apps
tests/        Playwright suite over the stub corpus, plus node:test CLI checks
scripts/      matrix extraction, SVG badges, static report generator
artifacts/    report site, badges, extracted results (committed)
```

Pipeline, one file in and one file out:

```mermaid
flowchart LR
  A["corpus/*.json"] --> B["schema validation"]
  B --> C["Playwright interpreter"]
  C --> D["axe-core per step"]
  C --> E["artifacts/conformance-results.json"]
  E --> F["extract-matrix.ts"]
  F --> G["badges/*.svg"]
  F --> H["index, method, per-pattern pages"]
  F --> I["PR summary, og.png, llms.txt"]
```

Every published number comes from `artifacts/conformance-results.json`. `scripts/extract-matrix.ts` reads it, `scripts/generate-matrix-html.ts` renders the site, `scripts/generate-badges.ts` renders the shields. `npm run build:html` rewrites all thirteen files, and nothing on the site is typed by hand.

## Docs

- [Method](https://rust-ui-conformance.vercel.app/method.html)
- [Blueprint](docs/BLUEPRINT.md)
- [ADR-001 declarative corpus](docs/adr/ADR-001-declarative-corpus.md) · [ADR-002 dual-mode auditing](docs/adr/ADR-002-dual-mode-accessibility-auditing.md) · [ADR-003 DOM markers](docs/adr/ADR-003-framework-agnostic-dom-markers.md)

## Contributing

Maintained by [Akash Priyadarshi](https://akashpriyadarshi.is-a.dev). Issues and PRs are welcome; the open `good first issue` tickets are the intended starting points. See [CONTRIBUTING.md](CONTRIBUTING.md) for the local gate (`npm run typecheck`, `npm run test:unit`, `npm run test:chromium`, `npm run build:html`) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for how we treat each other.

## Security

This runner loads plans and drives a browser. Do not point it at sites you do not own. To report a vulnerability, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

Issues and PRs are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: a new pattern starts as a plan under `corpus/`, then a failing stub, then the fixture. `npm run typecheck && npm run test:unit && npm run test:chromium` must pass before a PR.

## License

Dual licensed under either [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option. Copyright 2026 Akash Priyadarshi.
