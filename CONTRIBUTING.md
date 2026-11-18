# Contributing to Rust UI Conformance Lab

Thank you for contributing to cross-framework accessibility testing for Rust WebAssembly.

## Development Workflow

1. **Declarative Test Corpus First**:
   - Every ARIA pattern must have a JSON test plan in `corpus/` satisfying `schemas/conformance-test-plan.schema.json`.
   - Validate plans using `src/runner/schema-validator.ts`.

2. **Test-Driven Fixtures**:
   - Provide an HTML stub or Rust WASM fixture under `fixtures/` or `tests/stubs/`.
   - For Rust fixtures, expose `#conformance-root[data-conformance-ready="true"]` before interaction.

3. **Local Verification**:
   - TypeScript: `npm run typecheck`
   - Playwright: `npm run test:chromium`
   - Rust: `cargo check --target wasm32-unknown-unknown`
   - Matrix derivation: `npx tsx scripts/extract-matrix.ts`

4. **Commits**:
   - Use Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
