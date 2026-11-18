# Session Handoff: Rust UI Conformance Lab

## 1. Current Goal
Transition the conformance test suite from static stubs to verified native WebAssembly fixtures, eliminate all synthetic test metrics, and ensure full compliance with open-source repository governance standards.

## 2. Progress & State
- **Completed Steps**:
  - Wired `Ajv` schema validator into test plan loader (`src/runner/schema-validator.ts`).
  - Added dynamic matrix extractor (`scripts/extract-matrix.ts`) reading real Playwright JSON reports.
  - Implemented native Rust WASM tabs fixtures for Leptos 0.7, Dioxus 0.6, and Yew 0.21.
  - Added repository governance files (`CLAUDE.md`, `CONTRIBUTING.md`, `.github/pull_request_template.md`).
- **Modified & Added Files**:
  - `src/runner/interpreter.ts` (Ajv integration and explicit waits)
  - `src/runner/schema-validator.ts`
  - `scripts/extract-matrix.ts`
  - `fixtures/{leptos,dioxus,yew}/src/tabs.rs`
  - `corpus/accordion.json`, `corpus/treeview-navigation.json`
  - `CLAUDE.md`, `CONTRIBUTING.md`, `.github/pull_request_template.md`

## 3. Decisions Made & Why
- **Real Playwright Output as Matrix Source**: Discarded manual editing of `artifacts/conformance-matrix.json`. All metrics must be derived via `scripts/extract-matrix.ts` from `artifacts/conformance-results.json` to prevent fake-stats violations.
- **Thin Adapter for Agent Guidance**: Created `CLAUDE.md` referencing `AGENTS.md` rather than duplicating instructions, preventing rule synchronization drift.
- **Query Parameter Routing in WASM**: Used `?pattern=dialog` and `?pattern=tabs` in fixture `main.rs` to allow a single compiled binary per framework to serve multiple component patterns.

## 4. Roadblocks & Failed Attempts (Do Not Repeat)
- **Do not use fixed delays in tests**: Using `waitForTimeout(100)` caused combobox parallel test flakes. Always use explicit DOM state waiting.
- **Do not commit hardcoded matrix stats**: Never hand-edit `artifacts/conformance-matrix.json`. Always run `extract-matrix.ts` following test runs.
- **Do not include absolute host paths**: Git hooks reject staged files containing host user directories. Use repository-relative paths only.

## 5. Verified Ground Truths
- `npm run typecheck` (`tsc --noEmit`): Exit code 0.
- `npm run test:chromium`: 41 tests passed.
- `cargo check --target wasm32-unknown-unknown` on Leptos, Dioxus, and Yew fixtures: Exit code 0.
- `node bin/rust-ui-conformance.js --version`: `rust-ui-conformance v0.1.0`.

## 6. Immediate Next Steps
1. Run `npm run typecheck` and `npm run test:chromium`.
2. Run `npx tsx scripts/extract-matrix.ts` to sync `artifacts/conformance-matrix.json`.
3. Run `npm run build:badges` and `npm run build:html`.
4. Run `git diff --check` and inspect `git status`.
5. Commit staged changes with conventional commit message.
