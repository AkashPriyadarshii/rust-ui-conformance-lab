# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Added
- `ruic` binary alias for `rust-ui-conformance`, plus `engines: node >=23.6` since the build scripts run TypeScript directly.
- `LICENSE-MIT` and `LICENSE-APACHE`; package and fixtures declare `MIT OR Apache-2.0`.
- JSON schema validation for corpus plans at load time (`src/runner/schema-validator.ts`).
- Tabs and tree view plans, plus tree view and accordion corpus entries.
- Static report site: `artifacts/index.html`, `method.html`, one page per pattern, `sitemap.xml`, `robots.txt`, JSON-LD, self-hosted Plex fonts.
- `scripts/extract-matrix.ts` derives the matrix from Playwright results, including per-pattern totals and per-crate fixture presence.
- PR summary generator (`npm run build:summary`) rewriting `artifacts/pr-summary.md` from the matrix.

### Changed
- The report, badges and PR summary now come from one extracted matrix. Per-framework score fields were removed: the previous numbers were copies of the same spec counts.
- SVG badges render from the extracted matrix; the fabricated framework badges are gone.
- Repository metadata: description, homepage, author, keywords, repository and issue links.
- CI and Pages workflows run on Node 24 and regenerate the matrix before building badges or the site.

### Removed
- Hand-written `artifacts/conformance-matrix.json` values (180 tests, 96.1% per-framework scores) that no script produced.
- Dead `baseURL`/`FIXTURE_URL` config and the unused per-framework badge loop.

## [0.1.0] - 2026-11-18

### Added
- Declarative corpus runner for W3C APG plans with focus state machine assertions and axe-core WCAG 2.1 AA audits.
- Playwright suite over the stub corpus: dialog, tabs, combobox, menu button, plus visual regression.
- Leptos 0.7, Dioxus 0.6 and Yew 0.21 fixtures implementing the modal dialog pattern, compiled for `wasm32-unknown-unknown` in CI.
- CLI: `--url`, `--pattern`, `--browser`, `--format`, `--list-patterns`.
