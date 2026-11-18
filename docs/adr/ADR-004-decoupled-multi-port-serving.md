# ADR-004: Decoupled Multi-Port Local Serving Architecture

## Status
Accepted

## Context
Rust frontend frameworks rely on competing CLI tools (`cargo-leptos`, `dx serve`, `trunk serve`). Running all framework fixtures in a single monolithic process creates cargo dependency conflicts and toolchain collisions.

## Decision
Isolate each framework's fixture into a dedicated directory and local port:
- Leptos Fixture: `fixtures/leptos` on port `8081`
- Dioxus Fixture: `fixtures/dioxus` on port `8082`
- Yew Fixture: `fixtures/yew` on port `8083`

The Playwright runner orchestrates their lifecycle through `webServer` blocks in `playwright.config.ts`.

## Consequences
- Independent build toolchains and crate versions per framework.
- Independent CI execution slices.
