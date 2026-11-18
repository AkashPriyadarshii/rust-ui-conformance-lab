# ADR-003: Framework-Agnostic DOM Semantic Markers

## Status
Accepted

## Context
Components built with Leptos, Dioxus, and Yew have completely distinct DOM element structures, CSS class names, and synthetic event boundaries. The test interpreter needs a standardized mechanism to locate trigger buttons, dialog bodies, and close targets.

## Decision
Establish the `data-conformance-*` semantic protocol:
- Root container: `#conformance-root[data-conformance-ready="true"]`
- Roles: `data-conformance-role="trigger|dialog|backdrop|close|tablist|tab|tabpanel|combobox|listbox|option"`
- Identity: `data-conformance-id="<unique-id>"`

## Consequences
- Zero coupling to component CSS frameworks (Tailwind, UnoCSS, vanilla CSS).
- Clean separation between test anchor attributes and production styling.
