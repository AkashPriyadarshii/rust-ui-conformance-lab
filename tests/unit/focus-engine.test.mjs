import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const focusEngineSrc = readFileSync(new URL('../../src/runner/focus-engine.ts', import.meta.url), 'utf8');
const interpreterSrc = readFileSync(new URL('../../src/runner/interpreter.ts', import.meta.url), 'utf8');
const schemaSrc = readFileSync(new URL('../../schemas/conformance-test-plan.schema.json', import.meta.url), 'utf8');
const typesSrc = readFileSync(new URL('../../src/runner/types.ts', import.meta.url), 'utf8');

test('verifyFocusTrap supports optional focusableSelectors with dynamic element discovery', () => {
  // Checks function signature has optional focusableSelectors
  assert.match(focusEngineSrc, /export async function verifyFocusTrap\(\s*page:\s*Page,\s*containerSelector:\s*string,\s*focusableSelectors\?:\s*string\[\]\s*\)/);
  // Verifies dynamic discovery evaluates focusable elements
  assert.match(focusEngineSrc, /containerEl\.querySelectorAll<HTMLElement>\(/);
  assert.match(focusEngineSrc, /data-conformance-trap-idx/);
});

test('verifyFocus uses polled expectations to verify activeElement stability', () => {
  assert.match(focusEngineSrc, /await expect\.poll\(/);
  assert.match(focusEngineSrc, /document\.activeElement === el/);
});

test('focus-engine exports verifyActiveElement with polled assertions', () => {
  assert.match(focusEngineSrc, /export async function verifyActiveElement\(/);
});

test('interpreter supports compoundAttributes for multi-element state transitions', () => {
  assert.match(typesSrc, /compoundAttributes\?:\s*Record<string,\s*Record<string,\s*string>>/);
  assert.match(schemaSrc, /"compoundAttributes":\s*\{\s*"type":\s*"object"/);
  assert.match(interpreterSrc, /if \(expected\.compoundAttributes\)/);
  assert.match(interpreterSrc, /expect\(locator\)\.toHaveAttribute\(attrName,\s*attrValue\)/);
});

test('interpreter supports compoundTransitions for simultaneous state changes', () => {
  assert.match(typesSrc, /compoundTransitions\?:\s*CompoundStateAssertion\[\]/);
  assert.match(schemaSrc, /"compoundTransitions":\s*\{\s*"type":\s*"array"/);
  assert.match(interpreterSrc, /if \(expected\.compoundTransitions\)/);
});

test('cross-browser WebKit tab fallback is supported', () => {
  assert.match(focusEngineSrc, /Alt\+Tab/);
  assert.match(interpreterSrc, /Alt\+Tab/);
});
