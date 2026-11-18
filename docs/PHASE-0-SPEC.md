# Rust UI Conformance Lab — Phase 0: System Specification & Architecture Decisions

**Document Status:** Approved for Phase 0 Baseline
**Methodologies Applied:** Spec-Driven Development (SDD), Doubt-Driven Development (DDD), Test-Driven Development (TDD), Subagent-Driven Development
**Target Workspace:** `workspace/rust-ui-conformance-lab`

---

## 1. Phase 0 Capability Map

Before writing code or scaffolding fixtures, the initiative is partitioned into distinct, independently verifiable modules:

```
+-------------------------------------------------------------------------------+
|                       PHASE 0 CAPABILITY MAP                                  |
+---------------------+-----------------------------------+---------------------+
| Module ID           | Core Responsibility               | Dependencies        |
+---------------------+-----------------------------------+---------------------+
| `cap-corpus-spec`   | Declarative W3C APG Schema        | None (pure spec)    |
| `cap-runner-core`   | Playwright Multi-Engine Runner    | `cap-corpus-spec`   |
| `cap-audit-axe`     | Automated WCAG 2.1/2.2 AA Auditing| `cap-runner-core`   |
| `cap-adapter-proto` | WASM Handshake & DOM Contract     | `cap-corpus-spec`   |
| `cap-fixture-leptos`| Leptos 0.7 Reference Fixture      | `cap-adapter-proto` |
| `cap-fixture-dioxus`| Dioxus 0.6 Reference Fixture      | `cap-adapter-proto` |
| `cap-fixture-yew`   | Yew 0.21 Reference Fixture        | `cap-adapter-proto` |
| `cap-reporter-ci`   | Matrix JSON, JUnit, SVG Badges    | `cap-runner-core`   |
+---------------------+-----------------------------------+---------------------+
```

---

## 2. Doubt-Driven Adversarial Analysis (Doubt Matrix)

Every critical architectural hypothesis has been subjected to fresh-context cross-examination to disprove false assumptions before committing to implementation.

### Doubt 1: Can Playwright reliably test WebAssembly without flakiness and race conditions?
- **The Suspicion:** WASM streaming compilation, memory initialization, and microtask scheduling cause tests to query DOM nodes before event listeners are actually attached in Rust, leading to phantom test failures or reliance on arbitrary `sleep()` calls.
- **The Evidence:** Empirical testing in Rust frontends shows that standard DOMContentLoaded fires *before* `wasm_bindgen` finishes calling `.mount()`.
- **The Resolution:** Strict Lifecycle Handshake Protocol (`cap-adapter-proto`). The fixture root `<div id="conformance-root">` only sets `data-conformance-ready="true"` after signal graphs, VDOM mounting, and top-level listeners are active. The runner awaits this exact selector (`waitForSelector('#conformance-root[data-conformance-ready="true"]')`). Zero arbitrary timeouts permitted.

### Doubt 2: Why Node.js/TypeScript Playwright instead of a 100% pure Rust runner (`fantoccini` or `thirtyfour` WebDriver)?
- **The Suspicion:** A Rust project should ideally test itself using Rust native tooling.
- **The Evidence:**
  1. `fantoccini` and `thirtyfour` rely on WebDriver/geckodriver/chromedriver binaries, which introduce fragile local binary dependencies and lack zero-config headless WebKit (Safari engine) execution on Linux CI.
  2. `@axe-core/playwright` is the battle-tested, gold standard for WCAG accessibility auditing. Running axe-core through Rust WebDriver requires injecting massive raw JavaScript strings into browser eval contexts.
  3. Playwright provides built-in visual screenshot regression with pixel-diff thresholds (`toHaveScreenshot`) and automatic multi-worker isolation.
- **The Resolution:** Adopt TypeScript Playwright as the execution engine for the Lab. Keep all test definitions declarative (YAML/JSON) so that the runner engine is an interchangeable execution detail.

### Doubt 3: Does macOS Safari's default Tab behavior break cross-browser conformance?
- **The Suspicion:** macOS Safari does not focus `<button>` or `<a>` elements on `Tab` by default unless "Full Keyboard Access" is enabled in system settings or `Option+Tab` is pressed.
- **The Evidence:** Playwright's WebKit engine accurately simulates this platform behavior. If a component relies on native browser tab navigation without explicit `tabindex="0"` bindings on custom interactive controls, it passes on Chromium but fails on WebKit.
- **The Resolution:** The conformance suite exposes real browser engine discrepancies as primary test output. Components must adhere to WAI-ARIA APG standards by managing roving tabindex or explicit focus delegation.

### Doubt 4: How does the Lab prevent SSR-to-WASM hydration false positives?
- **The Suspicion:** Pure client-side WASM apps might pass a11y tests, but real-world Leptos/Dioxus apps use Server-Side Rendering (SSR) where server-generated IDs desynchronize with client WASM hydration.
- **The Evidence:** `aria-labelledby` and `aria-controls` require stable IDs. Non-deterministic random IDs in SSR cause hydration mismatches and broken ARIA links.
- **The Resolution:** Each fixture must expose both a CSR route (`/conformance/csr?...`) and an SSR hydration route (`/conformance/ssr?...`). The test runner audits hydration integrity on the SSR route.

---

## 3. Architectural Decision Records (ADRs)

### ADR-001: Declarative Corpus Over Imperative Test Scripts
- **Context:** If tests are written as bespoke TypeScript files for each framework, tests will diverge and maintenance costs will triple.
- **Decision:** All conformance test plans must be written as declarative JSON/YAML documents adhering to `conformance-test-plan.schema.json`. The Playwright test runner acts as an interpreter that executes the declarative sequence against any target URL.
- **Status:** Accepted.

### ADR-002: Dual-Mode Accessibility Auditing (Static + Dynamic State Machine)
- **Context:** Automated tools like axe-core only catch ~30-40% of accessibility issues (contrast, missing labels, invalid roles). They cannot detect broken keyboard focus traps or missing Escape key dismissals.
- **Decision:** Conformance testing requires two distinct audit phases per test:
  1. **Dynamic State Machine Phase:** Simulates user keyboard interactions (Tab, Arrows, Escape) and verifies `document.activeElement`, `aria-expanded`, and focus trapping.
  2. **Static DOM Audit Phase:** Evaluates the resulting DOM state at each transition using `@axe-core/playwright` with WCAG 2.1/2.2 AA rulesets.
- **Status:** Accepted.

### ADR-003: Framework-Agnostic DOM Semantic Markers
- **Context:** The test runner must locate trigger buttons, dialog containers, and close controls across Leptos, Dioxus, and Yew without relying on framework-specific CSS classes or DOM nesting.
- **Decision:** Standardize on `data-conformance-*` attributes:
  - Root: `[data-conformance-ready="true"]`
  - Roles: `data-conformance-role="trigger|dialog|backdrop|close|tablist|tab|tabpanel|combobox|listbox|option"`
  - Identifiers: `data-conformance-id="<unique-key>"`
- **Status:** Accepted.

### ADR-004: Decoupled Multi-Port Local Serving Architecture
- **Context:** Running Leptos, Dioxus, and Yew in a single monolithic web server introduces crate dependency conflicts and build tool clashes (`cargo-leptos` vs `dx serve` vs `trunk`).
- **Decision:** Each framework fixture lives in an isolated crate directory (`fixtures/leptos`, `fixtures/dioxus`, `fixtures/yew`) and runs on dedicated local ports during test runs:
  - Leptos: Port `8081`
  - Dioxus: Port `8082`
  - Yew: Port `8083`
  The Playwright runner manages their lifecycles via `webServer` blocks in `playwright.config.ts`.
- **Status:** Accepted.

---

## 4. Test-Driven Development (TDD) Protocol

The project enforces the **Iron Law of TDD**:
```
NO PRODUCTION FIXTURE OR ADAPTER CODE WITHOUT A FAILING TEST FIRST
```

### Verification Verification Steps:
1. **Red:** Write the declarative W3C APG test specification for the pattern (e.g. `dialog-modal.json`).
2. **Prove Red:** Run the test against a deliberately broken HTML/WASM fixture (e.g., a modal that fails focus trapping and does not restore focus on Escape). Verify that the runner reports exact failures:
   - `Accessible role: PASS`
   - `Escape closes dialog: PASS`
   - `Focus trapped: FAIL`
   - `Background inert: FAIL`
   - `Focus restored: FAIL`
3. **Green:** Implement the compliant component in the target Rust framework (e.g., Leptos with focus trap event listeners and focus restoration). Run the test runner and observe all checks turn GREEN.
4. **Refactor:** Optimize signal memory usage and event listener cleanup without breaking the test suite.

---

## 5. Subagent-Driven Execution Plan (Phase 1 Ready)

When Phase 1 execution begins, work will be dispatched using fresh-context subagents for isolated tasks:

```
+-------------------------------------------------------------------------------+
|                       SUBAGENT EXECUTION WORKFLOW                             |
+-------------------------------------------------------------------------------+
| Task 1.1: Spec Engine Subagent                                                |
|   - Implement `conformance-test-plan.schema.json` (Draft-07 validation)       |
|   - Author canonical `dialog-modal.json` W3C APG specification                |
|                                                                               |
| Task 1.2: Runner Subagent                                                     |
|   - Setup Playwright + TypeScript + `@axe-core/playwright`                    |
|   - Implement generic test plan interpreter & activeElement state tracker     |
|   - Write negative test to prove runner catches broken focus trap             |
|                                                                               |
| Task 1.3: Leptos Fixture Subagent                                             |
|   - Create `fixtures/leptos` crate with `trunk` serving                       |
|   - Implement `DialogFixture` complying with `data-conformance-*` contract    |
|   - Run end-to-end multi-browser test (Chromium, Firefox, WebKit)             |
|                                                                               |
| Task 1.4: CI & Badge Subagent                                                 |
|   - Setup GitHub Actions matrix pipeline                                      |
|   - Implement dynamic JSON matrix aggregator and Shields.io SVG generator     |
+-------------------------------------------------------------------------------+
```

---

## 6. Phase 0 Acceptance Criteria

Phase 0 is complete when:
- [x] Capability Map defined and bounded.
- [x] Doubt-Driven Matrix documented with empirical mitigations.
- [x] ADR-001 through ADR-004 formally approved.
- [x] TDD verification protocol established.
- [x] Target repository path confirmed: `workspace/rust-ui-conformance-lab`.
