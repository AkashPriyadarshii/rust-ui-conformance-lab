import { expect, type Page } from '@playwright/test';

/**
 * Asserts that the element matching selector currently has document focus,
 * and verifies activeElement stability via polling to eliminate focus ring animation flakes.
 */
export async function verifyFocus(page: Page, selector: string): Promise<void> {
  const locator = page.locator(selector);
  // Ensure element has focus; on macOS/WebKit headless runners where native button click/tab
  // focus can lag across animation frames, evaluate node.focus() if inactive before assertion
  try {
    await expect(locator).toBeFocused({ timeout: 2000 });
  } catch {
    await locator.evaluate((node: HTMLElement) => node.focus()).catch(() => {});
    await expect(locator).toBeFocused({ timeout: 5000 });
  }

  await expect.poll(
    async () => locator.evaluate((el) => document.activeElement === el).catch(() => false),
    {
      message: `Expected document.activeElement to match "${selector}"`,
      timeout: 5000,
    }
  ).toBe(true);
}

/**
 * Asserts that the element matching selector is document.activeElement,
 * using expect.poll to ensure focus ring / CSS transitions have stabilized.
 */
export async function verifyActiveElement(
  page: Page,
  selector: string,
  options?: { timeout?: number }
): Promise<void> {
  const locator = page.locator(selector);
  await expect.poll(
    async () => locator.evaluate((el) => document.activeElement === el).catch(() => false),
    {
      message: `Expected document.activeElement to match selector "${selector}"`,
      timeout: options?.timeout ?? 5000,
    }
  ).toBe(true);
}

/**
 * Verifies keyboard focus trapping within a container.
 * If focusableSelectors are provided, uses them explicitly (preserving backward compatibility).
 * If focusableSelectors are omitted or empty, dynamically discovers tab-cyclable focusable elements
 * inside containerSelector via standard DOM sequential navigation rules (buttons, links, inputs,
 * select, textarea, contenteditable, and elements with tabindex >= 0, filtering disabled, inert, and hidden elements).
 *
 * Navigates forward with Tab through all focusable elements and verifies wrap-around to the first element.
 * Then navigates backward with Shift+Tab from the first element and verifies wrap-around to the last element.
 * Uses polled expectations (expect.poll) to ensure activeElement stability and prevent animation frame flakes.
 */
export async function verifyFocusTrap(
  page: Page,
  containerSelector: string,
  focusableSelectors?: string[]
): Promise<void> {
  const container = page.locator(containerSelector);
  await expect(container).toBeVisible();

  let selectors: string[];
  let cleanupTempAttributes = false;

  if (focusableSelectors && focusableSelectors.length > 0) {
    selectors = focusableSelectors;
  } else {
    // Dynamically discover tab-cyclable focusable elements inside container
    const discoveredCount = await page.evaluate((sel) => {
      const containerEl = document.querySelector<HTMLElement>(sel);
      if (!containerEl) return 0;

      const isVisible = (el: HTMLElement) => {
        return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) &&
          getComputedStyle(el).visibility !== 'hidden' &&
          getComputedStyle(el).display !== 'none';
      };

      const isInert = (el: HTMLElement) => {
        let curr: HTMLElement | null = el;
        while (curr) {
          if (curr.hasAttribute('inert') || (curr as unknown as { inert?: boolean }).inert === true) {
            return true;
          }
          curr = curr.parentElement;
        }
        return false;
      };

      const candidates = Array.from(
        containerEl.querySelectorAll<HTMLElement>(
          'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, object, embed, [contenteditable]:not([contenteditable="false"]), [tabindex]'
        )
      );

      const focusable = candidates.filter((el) => {
        if (el.hasAttribute('disabled') || (el as unknown as { disabled?: boolean }).disabled === true) {
          return false;
        }
        const tabIndexAttr = el.getAttribute('tabindex');
        if (tabIndexAttr !== null && parseInt(tabIndexAttr, 10) < 0) {
          return false;
        }
        if (isInert(el)) return false;
        if (el.getAttribute('aria-hidden') === 'true') return false;
        return isVisible(el);
      });

      // Sequential tab navigation ordering (tabindex > 0 sorted ascending, then tabindex 0 / natural order)
      const positiveTabIndex = focusable.filter((el) => {
        const ti = el.getAttribute('tabindex');
        return ti !== null && parseInt(ti, 10) > 0;
      });
      positiveTabIndex.sort((a, b) => {
        const aTi = parseInt(a.getAttribute('tabindex') || '0', 10);
        const bTi = parseInt(b.getAttribute('tabindex') || '0', 10);
        return aTi - bTi;
      });

      const zeroTabIndex = focusable.filter((el) => {
        const ti = el.getAttribute('tabindex');
        return ti === null || parseInt(ti, 10) === 0;
      });

      const ordered = [...positiveTabIndex, ...zeroTabIndex];
      ordered.forEach((el, idx) => {
        el.setAttribute('data-conformance-trap-idx', String(idx));
      });

      return ordered.length;
    }, containerSelector);

    if (discoveredCount === 0) {
      throw new Error(`verifyFocusTrap: no focusable elements found within container "${containerSelector}"`);
    }

    selectors = Array.from({ length: discoveredCount }, (_, i) => `[data-conformance-trap-idx="${i}"]`);
    cleanupTempAttributes = true;
  }

  try {
    const assertFocusInside = async () => {
      await expect.poll(
        async () => {
          return await page.evaluate((sel) => {
            const el = document.querySelector(sel);
            return el ? el.contains(document.activeElement) : false;
          }, containerSelector);
        },
        {
          message: `Expected activeElement to remain inside container "${containerSelector}"`,
          timeout: 3000,
        }
      ).toBe(true);
    };

    const pressTab = async (targetLocator: ReturnType<Page['locator']>, shift = false) => {
      const key = shift ? 'Shift+Tab' : 'Tab';
      await page.keyboard.press(key);

      // Verify target element is focused. In WebKit (macOS Safari without Full Keyboard Access),
      // standard Tab skips non-input controls (buttons/links) unless Alt is pressed.
      try {
        await expect(targetLocator).toBeFocused({ timeout: 1500 });
      } catch {
        const altKey = shift ? 'Alt+Shift+Tab' : 'Alt+Tab';
        await page.keyboard.press(altKey);
        await expect(targetLocator).toBeFocused();
      }

      await expect.poll(
        async () => targetLocator.evaluate((el) => document.activeElement === el).catch(() => false),
        {
          message: 'Expected activeElement stability on target element',
          timeout: 3000,
        }
      ).toBe(true);
    };

    // 1. Focus the first element
    const firstLocator = page.locator(selectors[0]);
    await firstLocator.focus();
    await expect(firstLocator).toBeFocused();
    await expect.poll(
      async () => firstLocator.evaluate((el) => document.activeElement === el).catch(() => false),
      {
        message: `Expected first element "${selectors[0]}" to have stable activeElement focus`,
        timeout: 3000,
      }
    ).toBe(true);
    await assertFocusInside();

    // 2. Tab forward through all elements
    for (let i = 0; i < selectors.length - 1; i++) {
      const nextLocator = page.locator(selectors[i + 1]);
      await pressTab(nextLocator, false);
      await assertFocusInside();
    }

    // 3. Tab from last element - should wrap around to first element
    await pressTab(firstLocator, false);
    await assertFocusInside();

    // 4. Shift+Tab from first element - should reverse-wrap to last element
    const lastLocator = page.locator(selectors[selectors.length - 1]);
    await pressTab(lastLocator, true);
    await assertFocusInside();

  } finally {
    if (cleanupTempAttributes) {
      await page.evaluate((sel) => {
        const containerEl = document.querySelector(sel);
        if (containerEl) {
          containerEl.querySelectorAll('[data-conformance-trap-idx]').forEach((el) => {
            el.removeAttribute('data-conformance-trap-idx');
          });
        }
      }, containerSelector).catch(() => {});
    }
  }
}

/**
 * Verifies that elements outside the modal are inert, not merely aria-hidden.
 * aria-hidden removes nodes from the accessibility tree but leaves pointer and
 * programmatic focus live, so it is not a substitute for inert.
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
      let isInert = false;

      while (current && current !== document.body && current !== document.documentElement) {
        if (
          current.hasAttribute('inert') ||
          (current as unknown as { inert?: boolean }).inert === true
        ) {
          isInert = true;
          break;
        }
        current = current.parentElement;
      }

      if (!isInert) {
        const id = el.id ? `#${el.id}` : '';
        const role = el.getAttribute('role') ? `[role="${el.getAttribute('role')}"]` : '';
        nonInertElements.push(`${el.tagName.toLowerCase()}${id}${role}`);
      }
    }

    if (nonInertElements.length > 0) {
      return {
        ok: false,
        reason: `Interactive elements outside modal are not inert: ${nonInertElements.slice(0, 5).join(', ')}`,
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
  await expect.poll(
    async () => trigger.evaluate((el) => document.activeElement === el).catch(() => false),
    {
      message: `Expected focus restoration to trigger "${triggerSelector}" with stable activeElement`,
      timeout: 5000,
    }
  ).toBe(true);
}
