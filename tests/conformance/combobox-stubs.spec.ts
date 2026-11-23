import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import {
  TestPlanInterpreter,
  assertAccessibilityClean,
  verifyFocus,
} from '../../src/runner/index.js';

const COMPLIANT_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/compliant-combobox.html')
).href;

const BROKEN_STUB_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/broken-combobox.html')
).href;

const PLAN_PATH = path.resolve(process.cwd(), 'corpus/combobox-autocomplete.json');

test.describe('W3C APG Combobox (Autocomplete) - Conformance Stubs', { tag: ['@apg', '@combobox-autocomplete'] }, () => {
  let interpreter: TestPlanInterpreter;

  test.beforeAll(() => {
    interpreter = new TestPlanInterpreter(PLAN_PATH);
  });

  test.describe('Compliant Combobox Stub (Positive Tests)', () => {
    test('passes combobox-open-arrowdown full sequence and axe audit', async ({
      page,
    }) => {
      await interpreter.executeTestCase(
        page,
        'combobox-open-arrowdown',
        COMPLIANT_STUB_URL
      );
    });

    test('passes combobox-filter-and-select sequence', async ({ page }) => {
      await interpreter.executeTestCase(
        page,
        'combobox-filter-and-select',
        COMPLIANT_STUB_URL
      );
    });

    test('runs entire test plan through executeAll against compliant stub', async ({
      page,
    }) => {
      await interpreter.executeAll(page, COMPLIANT_STUB_URL);
    });

    test('passes direct WCAG AA accessibility audit on initial render and expanded', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);
      await assertAccessibilityClean(page, { include: '.combobox-wrapper' });

      const input = page.locator('[data-conformance-role="combobox"]');
      await input.focus();
      await page.keyboard.press('ArrowDown');
      await expect(page.locator('[data-conformance-role="listbox"]')).toBeVisible();

      await assertAccessibilityClean(page, { include: '.combobox-wrapper' });
    });

    test('confirms active descendant tracking preserves DOM focus on input', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      const input = page.locator('[data-conformance-role="combobox"]');
      await input.focus();
      await page.keyboard.press('ArrowDown');

      await expect(input).toHaveAttribute('aria-activedescendant', 'opt-apple');
      await verifyFocus(page, '[data-conformance-role="combobox"]');

      await page.keyboard.press('ArrowDown');
      await expect(input).toHaveAttribute('aria-activedescendant', 'opt-banana');
      await verifyFocus(page, '[data-conformance-role="combobox"]');
    });

    test('confirms Enter commits selection to input value and collapses listbox', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, COMPLIANT_STUB_URL);

      const input = page.locator('[data-conformance-role="combobox"]');
      const listbox = page.locator('[data-conformance-role="listbox"]');

      await input.focus();
      await input.fill('Cher');
      await page.keyboard.press('ArrowDown');
      await expect(input).toHaveAttribute('aria-activedescendant', 'opt-cherry');

      await page.keyboard.press('Enter');
      await expect(listbox).toBeHidden();
      await expect(input).toHaveValue('Cherry');
      await expect(input).toHaveAttribute('aria-expanded', 'false');
    });
  });

  test.describe('Broken Combobox Stub (Negative TDD Tests)', { tag: '@negative' }, () => {
    test('catches ArrowDown failing to set aria-expanded in broken stub', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const input = page.locator('[data-conformance-role="combobox"]');
      await input.focus();
      await page.keyboard.press('ArrowDown');

      const ariaExpanded = await input.getAttribute('aria-expanded');
      expect(ariaExpanded).toBe('false');
    });

    test('catches Enter failing to update value and collapse listbox in broken stub', async ({
      page,
    }) => {
      await interpreter.navigateToFixture(page, BROKEN_STUB_URL);

      const input = page.locator('[data-conformance-role="combobox"]');
      const listbox = page.locator('[data-conformance-role="listbox"]');

      await input.focus();
      await page.keyboard.press('ArrowDown');
      await expect(listbox).toBeVisible();

      await page.keyboard.press('Enter');
      await expect(listbox).toBeVisible();
      await expect(input).toHaveValue('');
    });

    test('interpreter fails combobox-open-arrowdown on broken stub', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(
          page,
          'combobox-open-arrowdown',
          BROKEN_STUB_URL
        );
      } catch {
        failed = true;
      }
      expect(failed, 'combobox-open-arrowdown must fail on broken stub').toBe(true);
    });

    test('interpreter fails combobox-filter-and-select on broken stub', async ({
      page,
    }) => {
      let failed = false;
      try {
        await interpreter.executeTestCase(
          page,
          'combobox-filter-and-select',
          BROKEN_STUB_URL
        );
      } catch {
        failed = true;
      }
      expect(failed, 'combobox-filter-and-select must fail on broken stub').toBe(true);
    });
  });
});
