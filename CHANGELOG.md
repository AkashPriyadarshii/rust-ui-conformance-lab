# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

## [Unreleased]

Nothing yet.

## [0.1.0] - 2026-11-18

First public release.

### Added
- Declarative corpus runner for W3C APG plans with focus state machine assertions and axe-core WCAG 2.1 AA audits.
- Playwright suite over the stub corpus: dialog, tabs, combobox, menu button, plus a visual regression pipeline with committed chromium baselines.
- Leptos 0.7, Dioxus 0.6 and Yew 0.21 fixtures implementing the dialog and tabs patterns, compiled for `wasm32-unknown-unknown` in CI.
- CLI (`ruic`, also `rust-ui-conformance`): `--url`, `--pattern`, `--browser`, `--timeout`, `--format`, `--headless`, `--list-patterns`, with exit codes `0` pass, `1` failure, `2` usage or unloadable plan, `130` interrupted.
- JSON schema validation for corpus plans at load time (`src/runner/schema-validator.ts`).
- Static report site: `index.html`, `method.html`, one page per pattern, `sitemap.xml`, `robots.txt`, `llms.txt`, JSON-LD, FAQ markup, self-hosted IBM Plex.
- `scripts/extract-matrix.ts` derives every published figure from the Playwright JSON output, including per-pattern totals and per-crate fixture presence.
- SVG badges, Open Graph card and PR summary generators, all driven by the extracted matrix.
- Dual license `MIT OR Apache-2.0`, contributing guide, issue forms, PR template and CI workflow.
- `engines: node >=23.6`, because the build scripts execute TypeScript directly.
- Published to npm as `rust-ui-conformance-lab`, with `ruic` and `rust-ui-conformance` binaries.

### Changed
- CLI resolves the bundled `corpus/` and `schemas/` from the package root instead of `process.cwd()`, so an installed run works from any directory.
- Argument parsing is strict: unknown flags, invalid `--timeout` and invalid `--format` exit `2` with one line instead of being ignored.
- Plan load failures report the plan path and the schema error, not a stack trace.
- The report, badges and PR summary come from one extracted matrix; per-framework score fields were removed because the previous numbers were copies of the same spec counts.
- CI pins `ubuntu-24.04` (Playwright 1.50 does not launch on `ubuntu-26.04`), pins actions to commit SHAs, and runs typecheck plus CLI unit tests.
- The visual regression suite skips on targets without committed baselines.

### Removed
- Hand-written `artifacts/conformance-matrix.json` values (180 tests, 96.1% per-framework scores) that no script produced.
- Dead `baseURL`/`FIXTURE_URL` config and the unused per-framework badge loop.
- The GitHub Pages deploy workflow; the site ships on Vercel.
