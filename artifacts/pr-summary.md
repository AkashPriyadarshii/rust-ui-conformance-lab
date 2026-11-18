## Rust UI Conformance

**All checks passed** (41/41 checks, 100%)

Run `2026-11-18T11:33:15.309Z`, 41.8s, engines configured: chromium, firefox, webkit.

| Pattern | Corpus cases | Checks | Passed | Score | Leptos 0.7 | Dioxus 0.6 | Yew 0.21 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Modal dialog | 3 | 12 | 12 | 100% | fixture | fixture | fixture |
| Tabs (automatic activation) | 1 | 10 | 10 | 100% | fixture | fixture | fixture |
| Combobox (autocomplete) | 2 | 10 | 10 | 100% | none | none | none |
| Menu button | 2 | 9 | 9 | 100% | none | none | none |
| Tree view | 2 | 0 | 0 | n/a | none | none | none |
| Accordion | 2 | 0 | 0 | n/a | none | none | none |
| Visual snapshot regression | 0 | 0 | 0 | n/a | none | none | none |

`fixture` means the crate contains an implementation of that pattern, not that the browser run drove that build.

Full report: https://rust-ui-conformance.vercel.app/
