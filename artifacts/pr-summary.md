## Rust UI Conformance

**All checks passed** (65/65 checks, 100%)

Run `2026-11-23T09:31:29.233Z`, 47.6s, engines configured: chromium.

| Pattern | Corpus cases | Checks | Passed | Score | Leptos 0.7 | Dioxus 0.6 | Yew 0.21 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Modal dialog | 3 | 18 | 18 | 100% | fixture | fixture | fixture |
| Tabs (automatic activation) | 1 | 16 | 16 | 100% | fixture | fixture | fixture |
| Combobox (autocomplete) | 2 | 10 | 10 | 100% | none | none | none |
| Menu button | 2 | 9 | 9 | 100% | none | none | none |
| Tree view | 2 | 0 | 0 | n/a | none | none | none |
| Accordion | 2 | 0 | 0 | n/a | none | none | none |
| Segmented PIN & OTP | 3 | 12 | 12 | 100% | none | none | none |
| Visual snapshot regression | 0 | 0 | 0 | n/a | none | none | none |

`fixture` means the crate contains an implementation of that pattern, not that the browser run drove that build.

Full report: https://rust-ui-conformance.vercel.app/
