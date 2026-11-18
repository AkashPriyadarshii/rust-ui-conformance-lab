# Rust UI Conformance Lab

[![Conformance Suite](https://img.shields.io/badge/WAI--ARIA_APG-1.2%2F1.3-blue.svg)](https://www.w3.org/WAI/ARIA/apg/)
[![Engines](https://img.shields.io/badge/browsers-Chromium%20%7C%20Firefox%20%7C%20WebKit-success.svg)](https://playwright.dev)
[![WCAG](https://img.shields.io/badge/WCAG-2.1%20%2F%202.2%20AA-brightgreen.svg)](https://www.w3.org/TR/WCAG22/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A cross-framework test and conformance verification lab for Rust WebAssembly UI component libraries (**Leptos**, **Dioxus**, **Yew**).

---

## The Problem
Rust frontend components often look visually correct while failing critical accessibility contracts:
- **Broken Focus Trapping**: Modals and drawers allow `Tab` navigation to leak into the inert background.
- **Lost Focus Restoration**: When closing overlays, focus drops to `document.body` instead of returning to the trigger button.
- **WASM Microtask Lag**: Event listener registration and focus management across `wasm_bindgen` FFI hops can desynchronize with user keystrokes.
- **Engine-Specific Quirks**: WebKit/macOS Safari skips non-input interactive controls on `Tab` by default, failing components that pass on Chromium.
- **SSR Hydration Desync**: Non-deterministic UUID generation breaks `aria-labelledby` and `aria-controls` bindings.

---

## The Solution
The **Rust UI Conformance Lab** acts as the independent "Web Platform Tests (WPT)" for Rust frontend components. Instead of siloed, framework-specific unit tests, the Lab provides:

1. **Declarative Conformance Corpus**: W3C APG interaction specifications written in schema-validated JSON/YAML state machines.
2. **Multi-Browser Verification**: Automated headless test runs in Chromium (Blink), Firefox (Gecko), and WebKit (Safari).
3. **Dual-Mode Audits**: Active focus state machine verification combined with automated `@axe-core/playwright` WCAG scans.
4. **Lifecycle Handshake Protocol**: Eliminates flaky sleeps by waiting for the WASM `#conformance-root[data-conformance-ready="true"]` signal.
5. **Machine-Readable Reports & Badges**: Emits JSON scorecards, JUnit XML, and dynamic README conformance badges.

```
+-------------------------------------------------------------------------+
|                  Declarative Conformance Corpus (YAML/JSON)             |
|  - W3C APG Interaction Specifications                                  |
|  - Keyboard Sequence State Machines (Dialog, Combobox, Tabs, Menu, Tree)|
|  - ARIA Role/Attribute Contract & WCAG Assertions                       |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                 Playwright Conformance Runner Pipeline                  |
|  +------------------------+  +-------------------+  +----------------+  |
|  | WASM Lifecycle &       |  | Keyboard & Focus  |  | @axe-core      |  |
|  | Hydration Handshake    |  | FSM Engine        |  | Playwright     |  |
|  +------------------------+  +-------------------+  +----------------+  |
|  Multi-Browser Execution: Chromium (Blink) | Firefox (Gecko) | WebKit   |
+------------------------------------+------------------------------------+
                                     |
               +---------------------+---------------------+
               |                     |                     |
               v                     v                     v
      +-----------------+   +-----------------+   +-----------------+
      | Leptos Fixture  |   | Dioxus Fixture  |   |  Yew Fixture    |
      | (/conformance)  |   | (/conformance)  |   | (/conformance)  |
      +-----------------+   +-----------------+   +-----------------+
```

---

## Directory Layout
```
├── AGENTS.md                 # Agent instructions & identity standards
├── schemas/                  # Declarative test corpus JSON schemas
│   └── conformance-test-plan.schema.json
├── corpus/                   # W3C APG test specifications
│   ├── dialog-modal.json
│   └── tabs-automatic.json
├── src/                      # Playwright test runner & engine
│   ├── interpreter.ts
│   ├── focus-engine.ts
│   └── axe-audit.ts
├── fixtures/                 # Reference Rust framework fixtures
│   ├── leptos/
│   ├── dioxus/
│   └── yew/
├── docs/                     # Specifications, ADRs, and blueprints
└── tests/                    # End-to-end conformance test suites
```

---

## Documentation
- [Master Blueprint](docs/BLUEPRINT.md)
- [Phase 0 Specification](docs/PHASE-0-SPEC.md)
- [ADR-001: Declarative Corpus](docs/adr/ADR-001-declarative-corpus.md)
- [ADR-002: Dual-Mode Accessibility Auditing](docs/adr/ADR-002-dual-mode-accessibility-auditing.md)
- [ADR-003: Semantic DOM Markers](docs/adr/ADR-003-framework-agnostic-dom-markers.md)
- [ADR-004: Decoupled Multi-Port Serving](docs/adr/ADR-004-decoupled-multi-port-serving.md)

---

## License
MIT © Akash Priyadarshi
