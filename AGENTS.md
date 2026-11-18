# AGENTS.md — Rust UI Conformance Lab

## Project Overview
The **Rust UI Conformance Lab** is an automated, cross-framework test suite that evaluates Rust WebAssembly UI component libraries (Leptos, Dioxus, Yew) against W3C WAI-ARIA Authoring Practices Guide (APG 1.2/1.3) patterns, focus state machines, and WCAG 2.1/2.2 AA accessibility standards.

## Owner & Identity
- Owner: Akash Priyadarshi (`AkashPriyadarshii`)
- Email: `272530059+AkashPriyadarshii@users.noreply.github.com`

## Core Standards
1. **Spec-Driven**: Every pattern starts as a declarative JSON test plan under `corpus/` conforming to `schemas/conformance-test-plan.schema.json`.
2. **Test-Driven (TDD)**: Iron law: No fixture code without a failing declarative test spec first. Negative stubs must fail before compliant fixtures pass.
3. **Multi-Browser Parity**: Tests must run across Chromium (Blink), Firefox (Gecko), and WebKit (Safari).
4. **WASM Handshake Protocol**: Every fixture root must expose `#conformance-root[data-conformance-ready="true"]` before test interaction begins.
5. **Conventional Commits**: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, `ci:`.

## Polyglot Toolchains
- **Runner**: Node.js / TypeScript with Playwright and `@axe-core/playwright`.
  - Typecheck: `npx tsc --noEmit`
  - Test run: `npx playwright test`
- **Fixtures (Rust)**:
  - Check: `cargo check`
  - Clippy: `cargo clippy --all-targets -- -D warnings`
  - Local serve: `trunk serve` or `dx serve`

## Handoff & Session Continuity
- **Source of Truth**: Read `HANDOFF.md` at repo root at session start for active phase, verified ground truths, and the immediate next command.
- **Update on Shift/Pause**: Keep `HANDOFF.md` fresh whenever pausing, handing off to another agent, or when context approaches ~50%.
- **Evidence Over Mock**: Never record or commit synthetic test counts. Matrix metrics, badges, and dashboard stats must always derive from real Playwright run outputs (`artifacts/conformance-results.json`) via `npx tsx scripts/extract-matrix.ts`.
- **Hygiene & Hook Safety**: `HANDOFF.md` must use repository-relative paths only. Never embed absolute host home paths or secrets.
