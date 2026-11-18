# Rust UI Conformance Lab

[![APG conformance](artifacts/badges/conformance-summary.svg)](https://akashpriyadarshii.github.io/rust-ui-conformance-lab/)
[![W3C APG 1.2](https://img.shields.io/badge/W3C%20APG-1.2-lightgrey.svg)](https://www.w3.org/WAI/ARIA/apg/)
[![WCAG 2.1 AA](https://img.shields.io/badge/WCAG-2.1%20AA-lightgrey.svg)](https://www.w3.org/TR/WCAG21/)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](#license)

Keyboard and screen-reader behaviour tests for Rust WebAssembly UI components. Point it at a Leptos, Dioxus or Yew app that is already running and it replays a W3C APG interaction plan step by step: focus targets, focus traps, Escape handling, ARIA state, then an axe WCAG 2.1 A/AA scan at each step. Failures name the step, not the file.

**[Read the latest run →](https://akashpriyadarshii.github.io/rust-ui-conformance-lab/)** · **[How the numbers are produced →](https://akashpriyadarshii.github.io/rust-ui-conformance-lab/method.html)**

## Quickstart

Requires Node 23.6 or newer (the scripts run TypeScript directly).

```bash
# against your own dev server
npx ruic --url http://localhost:8080 --pattern dialog-modal

# list the bundled plans
npx ruic --list-patterns

# machine-readable output
npx ruic --url http://localhost:8080 --pattern tabs-automatic --format json --browser webkit
```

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
        { "step": 2, "action": { "type": "key", "target": "Tab" }, "expected": { "focus": "[data-testid=close]" } }
      ]
    }
  ]
}
```

Steps assert a focus target, a visible/hidden state, or an ARIA attribute after each action. `src/runner/focus-engine.ts` walks the tab order; `src/runner/axe-audit.ts` audits the same step with axe-core tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`.

## Scope, stated honestly

Verified today: 41 browser checks over 6 APG plans (dialog, tabs, combobox, menu button, tree view, accordion), each check asserting focus, state and axe results, driven by hand-written HTML stubs that mirror every pattern in `tests/stubs/`.

Not verified yet: the browser suite does not load a built WASM bundle. `fixtures/{leptos,dioxus,yew}` implement the dialog and tabs patterns and CI only runs `cargo check --target wasm32-unknown-unknown`. Tree view, accordion and combobox have plans but no fixture in any crate, so the report prints `none` for them. The published page states the same thing; it is generated from `artifacts/conformance-results.json`, never edited by hand.

## Repository layout

```
corpus/       APG plans as JSON (6 patterns, 12 cases)
schemas/      JSON schema the plans are validated against
src/cli.ts    the ruic binary
src/runner/   interpreter, focus state machine, axe audit
fixtures/     Leptos 0.7, Dioxus 0.6, Yew 0.21 reference apps
tests/        Playwright suite over the stub corpus
scripts/      matrix extraction, SVG badges, static report generator
artifacts/    report site, badges, extracted results (committed)
```

The report in `artifacts/` is generated: `scripts/extract-matrix.ts` reads the Playwright JSON output, `scripts/generate-matrix-html.ts` renders the pages and `scripts/generate-badges.ts` renders the shields. `npm run build:html` regenerates all twelve files.

## Docs

- [Method](https://akashpriyadarshii.github.io/rust-ui-conformance-lab/method.html)
- [Blueprint](docs/BLUEPRINT.md) · [Phase 0 spec](docs/PHASE-0-SPEC.md)
- [ADR-001 declarative corpus](docs/adr/ADR-001-declarative-corpus.md) · [ADR-002 dual-mode auditing](docs/adr/ADR-002-dual-mode-accessibility-auditing.md) · [ADR-003 DOM markers](docs/adr/ADR-003-framework-agnostic-dom-markers.md)

## Contributing

Issues and PRs are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: a new pattern starts as a plan under `corpus/`, then a failing stub, then the fixture. `npm run typecheck && npm run test:chromium` must pass before a PR.

## License

Dual licensed under either [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option. Copyright 2026 Akash Priyadarshi.
