import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import {
  TestPlanInterpreter,
  assertAccessibilityClean,
  verifyFocus,
} from '../../src/runner/index.js';

const COMPLIANT_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/compliant-menu.html')
).href;

const BROKEN_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/broken-menu.html')
).href;

const PLAN_PATH = path.resolve(process.cwd(), 'corpus/menu-actions.json');

test.describe('W3C APG Menu Button & Actions - Conformance Stubs', { tag: ['@apg', '@menu-actions'] }, () => {
  let interpreter: TestPlanInterpreter;

  test.beforeAll(() => {
    interpreter = new TestPlanInterpreter(PLAN_PATH);
  });

  test.describe('Compliant Menu Stub (Positive Tests)', () => {
    test('passes menu-open-roving-keyboard full sequence and axe audit', async ({
      page,
    }) => {
      await interpreter.executeTestCase(
        page,
        'menu-open-roving-keyboard',
        COMPLIANT_STUB_URL
      );
    });

    test('passes menu-escape-restoration sequence', async ({ page }) => {
      await interpreter.executeTestCase(
        page,
        'menu-escape-restoration',
        COMPLIANT_STUB_URL
      );
    });

    test('runs entire test plan through executeAll against compliant stub', async ({
      page,
    }) => {
      await interpreter.executeAll(page, COMPLIANT_STUB_URL);
    });

    test('passes direct WCAG AA accessibility audit on initial render and when open', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);
      await assertAccessibilityClean(page, { include: '.menu-wrapper' });

      const trigger = page.locator('[data-conformance-role="menu-trigger"]');
      await trigger.click();
      await expect(page.locator('[data-conformance-role="menu"]')).toBeVisible();

      await assertAccessibilityClean(page, { include: '.menu-wrapper' });
    });

    test('confirms roving tabindex navigation and wrap-around across all items', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      const trigger = page.locator('[data-conformance-role="menu-trigger"]');
      const item1 = page.locator('[data-conformance-role="menuitem"][data-conformance-id="item-new"]');
      const item2 = page.locator('[data-conformance-role="menuitem"][data-conformance-id="item-open"]');
      const item3 = page.locator('[data-conformance-role="menuitem"][data-conformance-id="item-save"]');

      await trigger.focus();
      await page.keyboard.press('ArrowDown');

      await verifyFocus(page, '[data-conformance-role="menuitem"][data-conformance-id="item-new"]');
      await expect(item1).toHaveAttribute('tabindex', '0');
      await expect(item2).toHaveAttribute('tabindex', '-1');
      await expect(item3).toHaveAttribute('tabindex', '-1');

      await page.keyboard.press('ArrowDown');
      await verifyFocus(page, '[data-conformance-role="menuitem"][data-conformance-id="item-open"]');
      await expect(item1).toHaveAttribute('tabindex', '-1');
      await expect(item2).toHaveAttribute('tabindex', '0');
      await expect(item3).toHaveAttribute('tabindex', '-1');

      await page.keyboard.press('ArrowDown');
      await verifyFocus(page, '[data-conformance-role="menuitem"][data-conformance-id="item-save"]');
      await expect(item1).toHaveAttribute('tabindex', '-1');
      await expect(item2).toHaveAttribute('tabindex', '-1');
      await expect(item3).toHaveAttribute('tabindex', '0');

      // Wraps back to first item
      await page.keyboard.press('ArrowDown');
      await verifyFocus(page, '[data-conformance-role="menuitem"][data-conformance-id="item-new"]');
      await expect(item1).toHaveAttribute('tabindex', '0');
      await expect(item2).toHaveAttribute('tabindex', '-1');
      await expect(item3).toHaveAttribute('tabindex', '-1');
    });

    test('confirms Escape closes menu and restores focus to trigger', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      const trigger = page.locator('[data-conformance-role="menu-trigger"]');
      const menu = page.locator('[data-conformance-role="menu"]');

      await trigger.focus();
      await page.keyboard.press('ArrowDown');
      await expect(menu).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await verifyFocus(page, '[data-conformance-role="menu-trigger"]');
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
  });

  test.describe('Broken Menu Stub (Negative TDD Tests)', { tag: '@negative' }, () => {
    test('catches failure to wrap around ArrowDown in broken stub', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const trigger = page.locator('[data-conformance-role="menu-trigger"]');
      await trigger.focus();
      await page.keyboard.press('ArrowDown'); // item-new
      await page.keyboard.press('ArrowDown'); // item-open
      await page.keyboard.press('ArrowDown'); // item-save
      await page.keyboard.press('ArrowDown'); // clamped, does not wrap to item-new!

      await expect.poll(
        async () =>
          page
            .locator('[data-conformance-role="menuitem"][data-conformance-id="item-new"]')
            .evaluate((el) => el === document.activeElement)
            .catch(() => false),
        { message: 'Expected item-new not to be document.activeElement', timeout: 3000 }
      ).toBe(false);
    });

    test('catches failure to restore focus on Escape in broken stub', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const trigger = page.locator('[data-conformance-role="menu-trigger"]');
      await trigger.focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Escape');

      await expect.poll(
        async () => trigger.evaluate((el) => el === document.activeElement).catch(() => false),
        { message: 'Expected trigger not to be document.activeElement', timeout: 3000 }
      ).toBe(false);
    });

    test('catches missing roving tabindex in broken stub', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const item2 = page.locator('[data-conformance-role="menuitem"][data-conformance-id="item-open"]');
      const item3 = page.locator('[data-conformance-role="menuitem"][data-conformance-id="item-save"]');

      // In broken stub, non-active items incorrectly keep tabindex="0"
      await expect(item2).toHaveAttribute('tabindex', '0');
      await expect(item3).toHaveAttribute('tabindex', '0');
    });

    test('interpreter fails menu-open-roving-keyboard on broken stub', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(
          page,
          'menu-open-roving-keyboard',
          BROKEN_STUB_URL
        );
      } catch {
        failed = true;
      }
      expect(failed, 'menu-open-roving-keyboard must fail on broken stub').toBe(true);
    });

    test('interpreter fails menu-escape-restoration on broken stub', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(
          page,
          'menu-escape-restoration',
          BROKEN_STUB_URL
        );
      } catch {
        failed = true;
      }
      expect(failed, 'menu-escape-restoration must fail on broken stub').toBe(true);
    });
  });
});
