# ADR-002: Dual-Mode Accessibility Auditing (Static + Dynamic State Machine)

## Status
Accepted

## Context
Automated scanners such as axe-core only catch ~30–40% of WCAG defects (contrast, missing alternative text, required attribute presence). They cannot evaluate keyboard focus traps, `Escape` key restoration, or dynamic `aria-expanded` state transitions.

## Decision
Every conformance test execution enforces two audit modes:
1. **Dynamic State Machine**: Actively triggers keyboard sequences (`Tab`, `Shift+Tab`, `ArrowDown`, `Escape`) and asserts `document.activeElement` and focus wrap-around boundaries.
2. **Static DOM Audit**: Runs `@axe-core/playwright` across each state transition to catch WCAG 2.1/2.2 AA violations in the resulting DOM tree.

## Consequences
- 100% W3C APG keyboard pattern coverage.
- Catches both mechanical ARIA errors and functional keyboard traps.
