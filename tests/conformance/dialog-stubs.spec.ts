import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import {
  TestPlanInterpreter,
  assertAccessibilityClean,
  verifyFocus,
  verifyFocusTrap,
  verifyInertBackground,
  verifyFocusRestoration,
} from '../../src/runner/index.js';

const COMPLIANT_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/compliant-dialog.html')
).href;

const BROKEN_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/broken-dialog.html')
).href;

const PLAN_PATH = path.resolve(process.cwd(), 'corpus/dialog-modal.json');

test.describe('W3C APG Dialog (Modal) - Conformance Stubs', () => {
  let interpreter: TestPlanInterpreter;

  test.beforeAll(() => {
    interpreter = new TestPlanInterpreter(PLAN_PATH);
  });

  test.describe('Compliant Dialog Stub (Positive Tests)', () => {
    test('passes dialog-modal-open-focus test sequence and axe accessibility audit', async ({
      page,
    }) => {
      await interpreter.executeTestCase(
        page,
        'dialog-modal-open-focus',
        COMPLIANT_STUB_URL
      );
    });

    test('passes dialog-modal-focus-trap wrap-around sequence', async ({ page }) => {
      await interpreter.executeTestCase(
        page,
        'dialog-modal-focus-trap',
        COMPLIANT_STUB_URL
      );
    });

    test('passes dialog-modal-escape-restoration sequence', async ({ page }) => {
      await interpreter.executeTestCase(
        page,
        'dialog-modal-escape-restoration',
        COMPLIANT_STUB_URL
      );
    });

    test('passes focus-engine verifyFocusTrap directly', async ({ page }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);
      await page.locator('[data-conformance-role="trigger"]').click();

      await verifyFocusTrap(page, '[data-conformance-role="dialog"]', [
        '[data-conformance-role="first-field"]',
        '[data-conformance-role="close"]',
      ]);
    });

    test('passes focus-engine verifyInertBackground directly', async ({ page }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);
      await page.locator('[data-conformance-role="trigger"]').click();

      await verifyInertBackground(page, '[data-conformance-role="dialog"]');
    });

    test('passes focus-engine verifyFocusRestoration directly', async ({ page }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      await verifyFocusRestoration(
        page,
        '[data-conformance-role="trigger"]',
        async () => {
          await page.keyboard.press('Escape');
        },
        '[data-conformance-role="dialog"]'
      );
    });

    test('runs entire test plan through executeAll against compliant stub', async ({ page }) => {
      await interpreter.executeAll(page, COMPLIANT_STUB_URL);
    });
  });

  test.describe('Broken Dialog Stub (Negative TDD Tests)', () => {
    test('catches non-inert background in broken dialog', async ({ page }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);
      await page.locator('[data-conformance-role="trigger"]').click();

      let failed = false;
      try {
        await verifyInertBackground(page, '[data-conformance-role="dialog"]');
      } catch (err) {
        failed = true;
        expect((err as Error).message).toContain('Interactive elements outside modal remain accessible');
      }
      expect(failed, 'verifyInertBackground should have failed for broken dialog').toBe(true);
    });

    test('catches focus trap escape in broken dialog', async ({ page }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);
      await page.locator('[data-conformance-role="trigger"]').click();

      let failed = false;
      try {
        await verifyFocusTrap(page, '[data-conformance-role="dialog"]', [
          '[data-conformance-role="first-field"]',
          '[data-conformance-role="close"]',
        ]);
      } catch (err) {
        failed = true;
      }
      expect(failed, 'verifyFocusTrap should have failed when focus escapes dialog').toBe(true);
    });

    test('interpreter fails dialog-modal-focus-trap on broken stub', async ({ page }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(
          page,
          'dialog-modal-focus-trap',
          BROKEN_STUB_URL
        );
      } catch (err) {
        failed = true;
      }
      expect(failed, 'dialog-modal-focus-trap test must fail on broken stub').toBe(true);
    });

    test('interpreter fails dialog-modal-escape-restoration on broken stub', async ({ page }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(
          page,
          'dialog-modal-escape-restoration',
          BROKEN_STUB_URL
        );
      } catch (err) {
        failed = true;
      }
      expect(failed, 'dialog-modal-escape-restoration test must fail on broken stub').toBe(true);
    });
  });
});
