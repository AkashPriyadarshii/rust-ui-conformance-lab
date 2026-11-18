import { expect, type Page } from '@playwright/test';

/**
 * Asserts that the element matching selector currently has document focus.
 */
export async function verifyFocus(page: Page, selector: string): Promise<void> {
  const locator = page.locator(selector);
  await expect(locator).toBeFocused();
}

/**
 * Verifies keyboard focus trapping within a container.
 * Navigates forward with Tab through all focusable elements and verifies wrap-around to the first element.
 * Then navigates backward with Shift+Tab from the first element and verifies wrap-around to the last element.
 */
export async function verifyFocusTrap(
  page: Page,
  containerSelector: string,
  focusableSelectors: string[]
): Promise<void> {
  if (focusableSelectors.length === 0) {
    throw new Error('verifyFocusTrap requires at least one focusableSelector');
  }

  const container = page.locator(containerSelector);
  await expect(container).toBeVisible();

  // 1. Focus the first element
  const firstLocator = page.locator(focusableSelectors[0]);
  await firstLocator.focus();
  await expect(firstLocator).toBeFocused();

  // 2. Tab forward through all elements
  for (let i = 0; i < focusableSelectors.length - 1; i++) {
    await page.keyboard.press('Tab');
    const nextLocator = page.locator(focusableSelectors[i + 1]);
    await expect(nextLocator).toBeFocused();
  }

  // 3. Tab from last element - should wrap around to first element
  await page.keyboard.press('Tab');
  await expect(firstLocator).toBeFocused();

  // 4. Shift+Tab from first element - should reverse-wrap to last element
  const lastLocator = page.locator(focusableSelectors[focusableSelectors.length - 1]);
  await page.keyboard.press('Shift+Tab');
  await expect(lastLocator).toBeFocused();

  // 5. Ensure focus remains inside container throughout
  const isInside = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    return el ? el.contains(document.activeElement) : false;
  }, containerSelector);
  expect(isInside).toBe(true);
}

/**
 * Checks that all elements outside modalSelector have inert or aria-hidden="true" applied.
 */
export async function verifyInertBackground(page: Page, modalSelector: string): Promise<void> {
  const evaluation = await page.evaluate((sel) => {
    const modal = document.querySelector(sel);
    if (!modal) {
      return { ok: false, reason: `Modal element matching "${sel}" not found in document` };
    }

    // Find all focusable / interactive elements outside modalSelector
    const focusableOutside = Array.from(
      document.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !modal.contains(el) && el.offsetParent !== null);

    const nonInertElements: string[] = [];
    for (const el of focusableOutside) {
      let current: HTMLElement | null = el;
      let isInertOrHidden = false;

      while (current && current !== document.body && current !== document.documentElement) {
        if (
          current.hasAttribute('inert') ||
          (current as unknown as { inert?: boolean }).inert === true ||
          current.getAttribute('aria-hidden') === 'true'
        ) {
          isInertOrHidden = true;
          break;
        }
        current = current.parentElement;
      }

      if (!isInertOrHidden) {
        const id = el.id ? `#${el.id}` : '';
        const role = el.getAttribute('role') ? `[role="${el.getAttribute('role')}"]` : '';
        nonInertElements.push(`${el.tagName.toLowerCase()}${id}${role}`);
      }
    }

    if (nonInertElements.length > 0) {
      return {
        ok: false,
        reason: `Interactive elements outside modal remain accessible: ${nonInertElements.slice(0, 5).join(', ')}`,
      };
    }

    return { ok: true };
  }, modalSelector);

  expect(evaluation.ok, evaluation.reason).toBe(true);
}

/**
 * Opens and dismisses modal, then checks that focus is restored to the trigger element.
 */
export async function verifyFocusRestoration(
  page: Page,
  triggerSelector: string,
  dismissAction: () => Promise<void>,
  modalSelector?: string
): Promise<void> {
  const trigger = page.locator(triggerSelector);

  const isModalOpen = modalSelector
    ? await page.locator(modalSelector).isVisible().catch(() => false)
    : false;

  if (!isModalOpen) {
    await trigger.focus();
    await trigger.click();
  }

  await dismissAction();
  await expect(trigger).toBeFocused();
}
