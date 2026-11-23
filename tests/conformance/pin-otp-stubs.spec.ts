import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import {
  TestPlanInterpreter,
  assertAccessibilityClean,
  verifyFocus,
} from '../../src/runner/index.js';

const COMPLIANT_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/compliant-pin-otp.html')
).href;

const BROKEN_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/broken-pin-otp.html')
).href;

const PLAN_PATH = path.resolve(process.cwd(), 'corpus/pin-otp.json');

test.describe('W3C APG Segmented PIN & OTP Input - Conformance Stubs', { tag: ['@apg', '@pin-otp'] }, () => {
  let interpreter: TestPlanInterpreter;

  test.beforeAll(() => {
    interpreter = new TestPlanInterpreter(PLAN_PATH);
  });

  test.describe('Compliant PIN & OTP Stub (Positive Tests)', () => {
    test('passes pin-otp-advance full sequence and verifies automatic focus advancement', async ({
      page,
    }) => {
      await interpreter.executeTestCase(page, 'pin-otp-advance', COMPLIANT_STUB_URL);
    });

    test('passes pin-otp-backspace full sequence and verifies focus retreat', async ({
      page,
    }) => {
      await interpreter.executeTestCase(page, 'pin-otp-backspace', COMPLIANT_STUB_URL);
    });

    test('passes pin-otp-aria accessibility and attribute verification', async ({
      page,
    }) => {
      await interpreter.executeTestCase(page, 'pin-otp-aria', COMPLIANT_STUB_URL);
    });

    test('runs entire test plan through executeAll against compliant stub', async ({
      page,
    }) => {
      await interpreter.executeAll(page, COMPLIANT_STUB_URL);
    });

    test('passes direct WCAG AA accessibility audit on initial render', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);
      await assertAccessibilityClean(page, { include: '[data-conformance-role="group"]' });
    });

    test('supports ArrowLeft and ArrowRight keyboard traversal across slots', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      const slot0 = page.locator('[data-conformance-role="pin-slot"][data-slot-index="0"]');

      await slot0.focus();
      await verifyFocus(page, '[data-conformance-role="pin-slot"][data-slot-index="0"]');

      await page.keyboard.press('ArrowRight');
      await verifyFocus(page, '[data-conformance-role="pin-slot"][data-slot-index="1"]');

      await page.keyboard.press('ArrowRight');
      await verifyFocus(page, '[data-conformance-role="pin-slot"][data-slot-index="2"]');

      await page.keyboard.press('ArrowLeft');
      await verifyFocus(page, '[data-conformance-role="pin-slot"][data-slot-index="1"]');
    });

    test('supports full PIN entry and backspace editing', async ({ page }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      const slot0 = page.locator('[data-conformance-role="pin-slot"][data-slot-index="0"]');
      const slot1 = page.locator('[data-conformance-role="pin-slot"][data-slot-index="1"]');
      const slot2 = page.locator('[data-conformance-role="pin-slot"][data-slot-index="2"]');
      const slot3 = page.locator('[data-conformance-role="pin-slot"][data-slot-index="3"]');

      await slot0.focus();
      await page.keyboard.type('1234');

      await expect(slot0).toHaveValue('1');
      await expect(slot1).toHaveValue('2');
      await expect(slot2).toHaveValue('3');
      await expect(slot3).toHaveValue('4');

      // Backspace on filled slot 3 clears slot 3 and stays on slot 3
      await page.keyboard.press('Backspace');
      await expect(slot3).toHaveValue('');
      await verifyFocus(page, '[data-conformance-role="pin-slot"][data-slot-index="3"]');

      // Second backspace on now-empty slot 3 retreats to slot 2
      await page.keyboard.press('Backspace');
      await verifyFocus(page, '[data-conformance-role="pin-slot"][data-slot-index="2"]');
    });
  });

  test.describe('Broken PIN & OTP Stub (Negative TDD Tests)', { tag: '@negative' }, () => {
    test('catches missing accessible names on broken stub slots', async ({ page }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const slot0 = page.locator('[data-conformance-role="pin-slot"][data-slot-index="0"]');
      const label = await slot0.getAttribute('aria-label');
      expect(label).toBeNull();
    });

    test('catches missing group role on broken stub container', async ({ page }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const group = page.locator('[data-conformance-role="group"]');
      const role = await group.getAttribute('role');
      expect(role).toBeNull();
    });

    test('interpreter fails pin-otp-advance on broken stub (no automatic advance)', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(page, 'pin-otp-advance', BROKEN_STUB_URL);
      } catch {
        failed = true;
      }
      expect(failed, 'pin-otp-advance must fail on broken stub').toBe(true);
    });

    test('interpreter fails pin-otp-backspace on broken stub (no retreat)', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(page, 'pin-otp-backspace', BROKEN_STUB_URL);
      } catch {
        failed = true;
      }
      expect(failed, 'pin-otp-backspace must fail on broken stub').toBe(true);
    });

    test('interpreter fails pin-otp-aria on broken stub (missing attributes)', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(page, 'pin-otp-aria', BROKEN_STUB_URL);
      } catch {
        failed = true;
      }
      expect(failed, 'pin-otp-aria must fail on broken stub').toBe(true);
    });
  });
});
