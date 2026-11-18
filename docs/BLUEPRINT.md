# Rust UI Conformance Lab — Master Blueprint & Technical Specification

**Author:** Akash Priyadarshi (`AkashPriyadarshii`)
**Target Ecosystem:** Rust WebAssembly Frontend Frameworks (Leptos, Dioxus, Yew, Sycamore)
**Standard Reference:** W3C WAI-ARIA Authoring Practices Guide (APG 1.2/1.3) & WCAG 2.1/2.2 AA
**Verification Engines:** Playwright (Chromium, Firefox, WebKit) + `@axe-core/playwright`

---

## 1. Executive Summary & Strategic Positioning

The Rust WebAssembly frontend ecosystem has achieved maturity in reactivity engines (Leptos signals, Dioxus Virtual DOM, Yew message passing), but its component layer is fractured and accessibility (a11y) compliance is rudimentary.

While the JavaScript ecosystem coalesced around headless primitives (**Radix UI**, **React Aria**, **Ark UI / Zag.js**), the Rust ecosystem suffers from:
1. **Siloed Framework Crates**: `dioxus-primitives`, `thaw`, `leptonic`, and `shadcn-rs` each independently re-implement ARIA patterns with varying degrees of specification drift.
2. **WASM-Specific Browser Quirks**: Microtask latency across the FFI boundary (`wasm_bindgen_futures::spawn_local`), default macOS WebKit Tab skipping, and VoiceOver VDOM node recycling breaks focus loops.
3. **SSR Hydration Hazards**: Non-deterministic ID generation between server HTML and client WASM panics or desynchronizes `aria-labelledby` / `aria-controls` bindings.

### The Moat: The "Web Platform Tests (WPT)" for Rust Web UI
**Rust UI Conformance Lab** does not compete with Leptos or Dioxus component libraries; it serves as their **independent certification and testing harness**. By providing a shared, declarative WAI-ARIA APG test corpus and multi-browser runner pipeline (Chromium, Firefox, WebKit), the Lab establishes the definitive enterprise compliance standard (WCAG AA, European Accessibility Act, Section 508).

---

## 2. Competitive & Ecosystem Analysis

```
+-----------------------------------------------------------------------------------+
|                        RUST UI COMPONENT ECOSYSTEM                                |
+-----------------------------------------------------------------------------------+
| HIGHER-LEVEL COMPONENT LIBRARIES (Styled / Opinionated)                           |
|  - Dioxus: dioxus-components (CLI-driven template catalog via dx CLI)             |
|  - Leptos: Thaw UI (Fluent UI design), Leptonic (custom theme engine), DUI        |
|  - Yew:    shadcn-rs (66+ ported components), yew-components                      |
+-----------------------------------------------------------------------------------+
| HEADLESS / UNSTYLED ACCESSIBILITY PRIMITIVES                                      |
|  - Framework-Specific:                                                            |
|      * dioxus-primitives (WAI-ARIA headless building blocks)                      |
|      * leptos_aria (React Aria port to Leptos signals)                            |
|      * radix_leptos / leptix (Radix UI concept ports)                            |
|  - Framework-Agnostic / Multi-Framework:                                          |
|      * glastor_aria_core (Strata): zero-alloc, state-machine ARIA primitives      |
|      * RustForWeb/radix: multi-framework adapter architecture                     |
|  - Native OS Accessibility:                                                       |
|      * AccessKit: cross-platform a11y tree schema (Desktop/OS-level focused)      |
|      * DioxusLabs/accessibility-cli: OS automation & AT-SPI inspection CLI        |
+-----------------------------------------------------------------------------------+
```

### Critical Ecosystem Findings:
- **`AccessKit`** and **`DioxusLabs/accessibility-cli`** are focused on *native desktop/mobile OS accessibility trees* (macOS NSAccessibility, Windows UI Automation, Linux AT-SPI), not browser DOM WAI-ARIA conformance or web keyboard navigation.
- **`glastor_aria_core`** is promising but lacks broad framework integration and automated compliance proof.
- **Component Crate Deficiencies**: Most Rust UI crates rely on basic unit tests or happy-path Chromium tests. None test WebKit/Safari keyboard focus trapping or automated `axe-core` sweeps in CI.

---

## 3. Rust WASM Browser & Engine Failure Modes

| Platform / Engine | Quirk / Failure Mechanism | Conformance Lab Assertion Strategy |
| :--- | :--- | :--- |
| **WebKit (macOS Safari)** | Skips non-input interactive elements (`<button>`, `<a>`, `[role=button]`) on `Tab` unless Full Keyboard Access is enabled or `Option+Tab` is dispatched. | Test runner drives Playwright WebKit with `page.keyboard.press('Tab')` under strict active-element assertions to ensure explicit `tabindex="0"` bindings work cross-browser. |
| **WebKit / VoiceOver** | VDOM node recycling causes VoiceOver to lose virtual cursor tracking during overlay open/close animations. | Runner audits DOM tree persistence and verifies that dialog open operations do not re-mount ancestor tree nodes. |
| **Firefox (Gecko)** | Clicking a button does not move `document.activeElement` to that button in the same microtask as Chromium. | Conformance tests enforce explicit `focusout` / `blur` handling and verify `document.activeElement` explicitly. |
| **WASM Event Hop Latency** | `wasm_bindgen` FFI hops can allow rapid `Tab` / `Shift+Tab` keystrokes to escape a modal dialog before Rust event listeners call `prevent_default()`. | Runner fires high-speed key sequence bursts (10ms intervals) to verify that focus trap boundaries remain impenetrable. |
| **SSR Hydration Desync** | Random client-side UUID generation creates mismatching `id` attributes between SSR HTML and hydrated WASM components. | Test suite runs full SSR-render-then-hydrate cycles, validating that `aria-controls` matches live element IDs after hydration. |

---

## 4. Conformance Test Plan Specification (Declarative Schema)

The test suite is driven by declarative JSON/YAML schemas modeling W3C APG interaction state machines.

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ConformanceTestPlan",
  "type": "object",
  "required": ["patternId", "version", "w3cSpec", "wcagCriteria", "tests"],
  "properties": {
    "patternId": {
      "type": "string",
      "enum": ["dialog-modal", "combobox-autocomplete", "tabs-automatic", "menu-actions", "treeview-navigation"]
    },
    "version": { "type": "string" },
    "w3cSpec": { "type": "string", "format": "uri" },
    "wcagCriteria": {
      "type": "array",
      "items": { "type": "string", "enum": ["2.1.1", "2.1.2", "2.4.3", "4.1.2", "1.4.3"] }
    },
    "fixtures": {
      "type": "object",
      "required": ["route", "rootRole", "selectors"],
      "properties": {
        "route": { "type": "string" },
        "rootRole": { "type": "string" },
        "selectors": { "type": "object", "additionalProperties": { "type": "string" } }
      }
    },
    "tests": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["testId", "title", "initialState", "sequence"],
        "properties": {
          "testId": { "type": "string" },
          "title": { "type": "string" },
          "wcagMapping": { "type": "array", "items": { "type": "string" } },
          "initialState": { "type": "object" },
          "sequence": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["action", "expected"],
              "properties": {
                "action": {
                  "type": "object",
                  "required": ["type"],
                  "properties": {
                    "type": { "type": "string", "enum": ["key_press", "click", "focus", "type_text"] },
                    "key": { "type": "string" },
                    "target": { "type": "string" },
                    "text": { "type": "string" }
                  }
                },
                "expected": {
                  "type": "object",
                  "properties": {
                    "focus": { "type": "string" },
                    "attributes": { "type": "object", "additionalProperties": { "type": "string" } },
                    "inertAncestors": { "type": "array", "items": { "type": "string" } },
                    "visualSnapshot": { "type": "string" },
                    "axeAudit": { "type": "boolean" }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
```

---

## 5. Framework Adapter Protocol (The Fixture Contract)

To test Leptos, Dioxus, and Yew without coupling to their build tools or internal reactivity, each framework exports a standardized HTTP endpoint:

### 5.1 Route Convention
```
http://localhost:<PORT>/conformance?pattern=<pattern_id>&variant=<variant_name>
```

### 5.2 Lifecycle Handshake & Semantic Data Attributes
Because WASM modules load asynchronously, tests never use arbitrary `sleep` timeouts. The WASM component sets `data-conformance-ready="true"` only after full signal mounting and event attachment:

```html
<div id="conformance-root"
     data-framework="leptos|dioxus|yew"
     data-framework-version="0.7.0"
     data-conformance-ready="true"
     data-pattern="dialog-modal">

  <button data-conformance-role="trigger">Open Modal</button>

  <div role="dialog"
       aria-modal="true"
       aria-labelledby="dialog-title"
       data-conformance-role="dialog"
       tabindex="-1">
    <h2 id="dialog-title">Dialog Title</h2>
    <input data-conformance-role="first-field" placeholder="Name" />
    <button data-conformance-role="close">Close</button>
  </div>
</div>
```

---

## 6. Multi-Engine Playwright & axe-core Runner Pipeline

```typescript
// tests/conformance/dialog.spec.ts
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('W3C APG Dialog (Modal) Conformance', () => {
  test('verify accessible roles, focus trap, and restoration across engines', async ({ page }) => {
    await page.goto('/conformance?pattern=dialog-modal');
    await page.waitForSelector('#conformance-root[data-conformance-ready="true"]');

    // 1. Initial State: axe-core audit
    const initialAxe = await new AxeBuilder({ page }).include('#conformance-root').analyze();
    expect(initialAxe.violations).toEqual([]);

    // 2. Open Dialog
    const trigger = page.locator('[data-conformance-role="trigger"]');
    await trigger.click();
    const dialog = page.locator('[data-conformance-role="dialog"]');
    await expect(dialog).toBeVisible();

    // 3. Verify Focus Placed Inside Dialog
    const firstField = page.locator('[data-conformance-role="first-field"]');
    await expect(firstField).toBeFocused();

    // 4. Verify Inert Background
    const isTriggerInert = await page.evaluate(() => {
      const btn = document.querySelector('[data-conformance-role="trigger"]');
      return btn?.hasAttribute('inert') || btn?.closest('[inert]') !== null;
    });
    expect(isTriggerInert).toBe(true);

    // 5. Verify Forward & Backward Focus Trapping
    const closeBtn = page.locator('[data-conformance-role="close"]');
    await page.keyboard.press('Tab');
    await expect(closeBtn).toBeFocused();
    await page.keyboard.press('Tab'); // Wrap to first
    await expect(firstField).toBeFocused();
    await page.keyboard.press('Shift+Tab'); // Reverse wrap to last
    await expect(closeBtn).toBeFocused();

    // 6. Escape Dismisses & Restores Focus
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
```

---

## 7. Machine-Readable Reporting & CI Badges

The test pipeline generates:
1. `artifacts/conformance-matrix.json` (Structured scores by Framework x Pattern x Engine)
2. `artifacts/junit-report.xml` (Native CI test runner integration)
3. Dynamic Shields.io / SVG Badges for repository READMEs:
   - `![Leptos Conformance](https://img.shields.io/badge/Leptos_Conformance-98.3%25_Pass-brightgreen)`
   - `![Dioxus Conformance](https://img.shields.io/badge/Dioxus_Conformance-95.8%25_Pass-brightgreen)`
   - `![Yew Conformance](https://img.shields.io/badge/Yew_Conformance-95.0%25_Pass-brightgreen)`

---

## 8. Phased Implementation Roadmap

```
+-------------------+--------------------+-------------------+-------------+
| Phase 1: Found-   | Phase 2: Core APG  | Phase 3: Complex  | Phase 4:    |
| ation & Runner    | Overlays & Focus   | Navigation &      | CI/CD &     |
| (Weeks 1-2)       | (Weeks 3-4)        | Visual Regressions| Ecosystem   |
|                   |                    | (Weeks 5-6)       | (Weeks 7-8) |
+-------------------+--------------------+-------------------+-------------+
```

1. **Phase 1: Foundation & Declarative Spec Engine (Weeks 1–2)**
   - Draft JSON Schema for APG test plans (`conformance-test-plan.schema.json`).
   - Setup Playwright runner with Chromium, Firefox, and WebKit matrix.
   - Establish `@axe-core/playwright` WCAG 2.1/2.2 AA audit harness.
   - Build Leptos minimal fixture app with `data-conformance-ready="true"` handshake.

2. **Phase 2: Core Overlays & Focus Trapping (Weeks 3–4)**
   - Author declarative test corpus for **Dialog (Modal)**, **Popover**, and **Tooltip**.
   - Build automated focus trap forward/reverse cycling and background `inert` check engine.
   - Implement reference fixture adapters in Dioxus 0.6 and Yew 0.21.

3. **Phase 3: Complex Navigation & Visual Regression (Weeks 5–6)**
   - Author declarative test corpus for **Combobox (Autocomplete)**, **Tabs (Automatic/Manual)**, **Menu**, and **Tree View**.
   - Implement typeahead buffering and roving tabindex verification.
   - Add multi-browser screenshot regression testing (`toHaveScreenshot`).

4. **Phase 4: CI Automation, Badges & Public Matrix (Weeks 7–8)**
   - GitHub Actions workflow testing nightly / stable releases of Leptos, Dioxus, and Yew.
   - Interactive HTML matrix report generator deployed to GitHub Pages.
   - Publish `cargo-ui-conformance` CLI for third-party crate authors.
