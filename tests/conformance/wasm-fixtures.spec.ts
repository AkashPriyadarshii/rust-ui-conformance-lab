import * as path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  TestPlanInterpreter,
  assertAccessibilityClean,
  verifyFocus,
  verifyFocusTrap,
  verifyInertBackground,
  verifyFocusRestoration,
} from '../../src/runner/index.js';

interface FrameworkFixture {
  id: string;
  name: string;
  baseUrl: string;
}

const FRAMEWORKS: FrameworkFixture[] = [
  { id: 'leptos', name: 'Leptos 0.7', baseUrl: 'http://127.0.0.1:8081' },
  { id: 'dioxus', name: 'Dioxus 0.6', baseUrl: 'http://127.0.0.1:8082' },
  { id: 'yew', name: 'Yew 0.21', baseUrl: 'http://127.0.0.1:8083' },
];

const DIALOG_PLAN_PATH = path.resolve(process.cwd(), 'corpus/dialog-modal.json');
const TABS_PLAN_PATH = path.resolve(process.cwd(), 'corpus/tabs-automatic.json');

test.describe('Rust WASM Component Fixtures - Live Conformance & Handshake', { tag: ['@apg', '@wasm'] }, () => {
  let dialogInterpreter: TestPlanInterpreter;
  let tabsInterpreter: TestPlanInterpreter;

  test.beforeAll(() => {
    dialogInterpreter = new TestPlanInterpreter(DIALOG_PLAN_PATH);
    tabsInterpreter = new TestPlanInterpreter(TABS_PLAN_PATH);
  });

  for (const fw of FRAMEWORKS) {
    test.describe(`${fw.name} Native WASM Fixture`, () => {
      test('establishes WASM handshake via #conformance-root[data-conformance-ready="true"]', async ({
        page,
      }) => {
        const targetUrl = `${fw.baseUrl}/conformance?pattern=dialog`;
        await page.goto(targetUrl);

        // Protocol handshake check: wait for data-conformance-ready="true"
        const root = page.locator('#conformance-root');
        await expect(root).toBeAttached({ timeout: 15_000 });
        await expect(root).toHaveAttribute('data-conformance-ready', 'true', {
          timeout: 15_000,
        });

        // Ensure root contains rendered DOM elements
        const trigger = page.locator('[data-conformance-role="trigger"]');
        await expect(trigger).toBeVisible({ timeout: 10_000 });
      });

      test('replays dialog-modal pattern against real WASM application (?pattern=dialog)', async ({
        page,
      }) => {
        const dialogUrl = `${fw.baseUrl}/conformance?pattern=dialog`;

        // 1. Replay declarative test plan case: open and focus
        await dialogInterpreter.executeTestCase(page, 'dialog-modal-open-focus', dialogUrl);

        // 2. Direct verify focus trap within modal boundary
        await verifyFocusTrap(page, '[data-conformance-role="dialog"]', [
          '[data-conformance-role="first-field"]',
          '[data-conformance-role="close"]',
        ]);

        // 3. Direct verify inert background while modal is open
        await verifyInertBackground(page, '[data-conformance-role="dialog"]');

        // 4. Direct verify focus restoration to trigger on Escape
        await verifyFocusRestoration(
          page,
          '[data-conformance-role="trigger"]',
          async () => {
            await page.keyboard.press('Escape');
          },
          '[data-conformance-role="dialog"]'
        );
      });

      test('replays tabs-automatic pattern against real WASM application (?pattern=tabs)', async ({
        page,
      }) => {
        const tabsUrl = `${fw.baseUrl}/conformance?pattern=tabs`;

        // 1. Run roving tabindex keyboard navigation test case (includes ArrowRight wraps to Tab 1)
        await tabsInterpreter.executeTestCase(
          page,
          'tabs-keyboard-roving-tabindex',
          tabsUrl
        );

        // 2. Tab 1 is currently active; verify ArrowLeft wraps back to Tab 3
        const tab3 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-3"]');
        await page.keyboard.press('ArrowLeft');
        await verifyFocus(page, '[data-conformance-role="tab"][data-conformance-id="tab-3"]');
        await expect(tab3).toHaveAttribute('tabindex', '0');
        await expect(tab3).toHaveAttribute('aria-selected', 'true');

        // 3. Accessibility audit on WASM tablist
        await assertAccessibilityClean(page, { include: '[data-conformance-role="tablist"]' });
      });
    });
  }
});
