import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import {
  TestPlanInterpreter,
  assertAccessibilityClean,
  verifyFocus,
} from '../../src/runner/index.js';

const COMPLIANT_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/compliant-tabs.html')
).href;

const BROKEN_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/broken-tabs.html')
).href;

const PLAN_PATH = path.resolve(process.cwd(), 'corpus/tabs-automatic.json');

test.describe('W3C APG Tabs (Automatic Activation) - Conformance Stubs', { tag: ['@apg', '@tabs-automatic'] }, () => {
  let interpreter: TestPlanInterpreter;

  test.beforeAll(() => {
    interpreter = new TestPlanInterpreter(PLAN_PATH);
  });

  test.describe('Compliant Tabs Stub (Positive Tests)', () => {
    test('passes tabs-keyboard-roving-tabindex full sequence and axe audit', async ({
      page,
    }) => {
      await interpreter.executeTestCase(
        page,
        'tabs-keyboard-roving-tabindex',
        COMPLIANT_STUB_URL
      );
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
      await assertAccessibilityClean(page, { include: '[data-conformance-role="tablist"]' });
    });

    test('confirms roving tabindex behavior (active has tabindex 0, others -1)', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      const tab1 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-1"]');
      const tab2 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-2"]');
      const tab3 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-3"]');

      await expect(tab1).toHaveAttribute('tabindex', '0');
      await expect(tab2).toHaveAttribute('tabindex', '-1');
      await expect(tab3).toHaveAttribute('tabindex', '-1');

      await tab1.focus();
      await page.keyboard.press('ArrowRight');

      await expect(tab1).toHaveAttribute('tabindex', '-1');
      await expect(tab2).toHaveAttribute('tabindex', '0');
      await expect(tab3).toHaveAttribute('tabindex', '-1');
      await verifyFocus(page, '[data-conformance-role="tab"][data-conformance-id="tab-2"]');
    });
  });

  test.describe('Broken Tabs Stub (Negative TDD Tests)', { tag: '@negative' }, () => {
    test('catches missing roving tabindex on inactive tabs in broken stub', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const tab2 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-2"]');
      const tabindex = await tab2.getAttribute('tabindex');
      // In broken stub, inactive tab incorrectly has tabindex 0 instead of -1
      expect(tabindex).toBe('0');
    });

    test('interpreter fails tabs-keyboard-roving-tabindex on broken stub', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(
          page,
          'tabs-keyboard-roving-tabindex',
          BROKEN_STUB_URL
        );
      } catch (err) {
        failed = true;
      }
      expect(failed, 'tabs-keyboard-roving-tabindex test must fail on broken stub').toBe(true);
    });

    test('catches failure to wrap from last tab to first tab', async ({ page }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const tab3 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-3"]');
      await tab3.focus();
      await page.keyboard.press('ArrowRight');

      // In broken stub, ArrowRight does not wrap to tab1
      await expect.poll(
        async () =>
          page
            .locator('[data-conformance-role="tab"][data-conformance-id="tab-1"]')
            .evaluate((el) => el === document.activeElement)
            .catch(() => false),
        { message: 'Expected tab-1 not to be document.activeElement', timeout: 3000 }
      ).toBe(false);
    });
  });
});
