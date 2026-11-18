## Rust UI Conformance

**All checks passed** (41/41 checks, 100%)

Run `2026-11-18T10:12:40.667Z`, 36.4s, engines configured: chromium, firefox, webkit.

| Pattern | Corpus cases | Checks | Passed | Score | Leptos 0.7 | Dioxus 0.6 | Yew 0.21 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Modal dialog | Opening dialog moves focus to the first focusable element inside the modal,Tabbing wraps inside dialog boundary without leaking to the background,Pressing Escape closes dialog and restores focus to original trigger | 12 | 12 | 100% | fixture | fixture | fixture |
| Tabs (automatic activation) | Arrow keys navigate and automatically select tabs with roving tabindex | 10 | 10 | 100% | fixture | fixture | fixture |
| Combobox (autocomplete) | ArrowDown opens listbox and navigates options via active descendant,Typing filters options and Enter selects active descendant and collapses listbox | 10 | 10 | 100% | none | none | none |
| Menu button | Trigger opens menu and arrow keys rove focus with wrap-around,Escape dismisses menu and restores focus to trigger button | 9 | 9 | 100% | none | none | none |
| Tree view | ArrowRight expands node and descends to child, ArrowLeft collapses or ascends,Home and End keys jump across tree items with roving tabindex | 0 | 0 | n/a | none | none | none |
| Accordion | Enter and Space keys toggle panel expansion and collapse,Arrow keys, Home, and End navigate across accordion headers | 0 | 0 | n/a | none | none | none |
| Visual snapshot regression |  | 0 | 0 | n/a | none | none | none |

`fixture` means the crate contains an implementation of that pattern, not that the browser run drove that build.

Full report: https://akashpriyadarshii.github.io/rust-ui-conformance-lab/
