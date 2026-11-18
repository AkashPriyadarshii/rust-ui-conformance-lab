# ADR-001: Declarative Corpus Over Imperative Test Scripts

## Status
Accepted

## Context
Writing imperative Playwright test scripts for each framework component results in duplicated test logic, divergent assertions, and high maintenance costs as new frameworks (Sycamore, Web-sys) or component libraries join the ecosystem.

## Decision
All W3C APG interaction specifications are defined as declarative JSON schemas under `corpus/`. The Playwright test runner acts as a generic interpreter executing actions, focus assertions, and attribute checks declared in JSON/YAML.

## Consequences
- Single source of truth for W3C APG conformance.
- Any framework fixture can be audited simply by pointing the runner at its URL.
- Runner engine can be ported to other execution runtimes without modifying test definitions.
