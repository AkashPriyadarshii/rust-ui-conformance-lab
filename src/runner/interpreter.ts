import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { assertAccessibilityClean, type AxeAuditOptions } from './axe-audit.js';
import { verifyFocus, verifyInertBackground } from './focus-engine.js';
import { assertValidTestPlan } from './schema-validator.js';
import type {
  Action,
  ConformanceTestPlan,
  ExpectedState,
  TestCase,
  TestSequenceStep,
} from './types.js';

export interface InterpreterOptions {
  baseURL?: string;
  readyTimeoutMs?: number;
  axeOptions?: AxeAuditOptions;
  conformanceRootSelector?: string;
}

export class TestPlanInterpreter {
  public plan: ConformanceTestPlan;
  private options: InterpreterOptions;

  constructor(planOrPath: ConformanceTestPlan | string, options: InterpreterOptions = {}) {
    this.options = {
      readyTimeoutMs: 15_000,
      conformanceRootSelector: '#conformance-root[data-conformance-ready="true"]',
      ...options,
    };

    if (typeof planOrPath === 'string') {
      const resolvedPath = path.resolve(planOrPath);
      const raw = fs.readFileSync(resolvedPath, 'utf-8');
      this.plan = JSON.parse(raw) as ConformanceTestPlan;
      assertValidTestPlan(this.plan, resolvedPath);
    } else {
      this.plan = planOrPath;
      assertValidTestPlan(this.plan);
    }
  }

  /**
   * Resolves a symbolic selector name (e.g., 'trigger', 'dialog') to its CSS selector
   * defined in the plan fixtures, or returns the selector as-is if not found.
   */
  public resolveSelector(keyOrSelector: string): string {
    if (this.plan.fixtures.selectors && this.plan.fixtures.selectors[keyOrSelector]) {
      return this.plan.fixtures.selectors[keyOrSelector];
    }
    return keyOrSelector;
  }

  /**
   * Navigates to the fixture route and waits for the WASM handshake:
   * #conformance-root[data-conformance-ready="true"]
   */
  public async navigateToFixture(page: Page, overrideRoute?: string): Promise<void> {
    const route = overrideRoute ?? this.plan.fixtures.route;
    await page.goto(route);

    const rootSelector = this.options.conformanceRootSelector!;
    await page.waitForSelector(rootSelector, {
      timeout: this.options.readyTimeoutMs,
      state: 'attached',
    });
  }

  /**
   * Executes a single action step against the page.
   */
  public async executeAction(page: Page, action: Action): Promise<void> {
    switch (action.type) {
      case 'click': {
        if (!action.target) throw new Error('Action "click" requires a target');
        const selector = this.resolveSelector(action.target);
        await page.locator(selector).click();
        break;
      }
      case 'focus': {
        if (!action.target) throw new Error('Action "focus" requires a target');
        const selector = this.resolveSelector(action.target);
        await page.locator(selector).focus();
        break;
      }
      case 'key_press': {
        if (!action.key) throw new Error('Action "key_press" requires a key');
        if (action.target) {
          const selector = this.resolveSelector(action.target);
          await page.locator(selector).focus();
        }
        await page.keyboard.press(action.key);
        break;
      }
      case 'type_text': {
        if (!action.target) throw new Error('Action "type_text" requires a target');
        const selector = this.resolveSelector(action.target);
        await page.locator(selector).fill(action.text ?? '');
        break;
      }
      case 'wait': {
        await page.waitForTimeout(action.delayMs ?? 100);
        break;
      }
      default:
        throw new Error(`Unsupported action type: ${(action as Action).type}`);
    }
  }

  /**
   * Verifies an expected state following an action.
   */
  public async verifyExpectedState(
    page: Page,
    expected: ExpectedState,
    fallbackTarget?: string
  ): Promise<void> {
    if (expected.visible) {
      const selector = this.resolveSelector(expected.visible);
      await expect(page.locator(selector)).toBeVisible();
    }

    if (expected.hidden) {
      const selector = this.resolveSelector(expected.hidden);
      await expect(page.locator(selector)).toBeHidden();
    }

    if (expected.focus) {
      const selector = this.resolveSelector(expected.focus);
      await verifyFocus(page, selector);
    }

    if (expected.attributes) {
      const targetKey = expected.targetForAttributes ?? expected.visible ?? fallbackTarget;
      if (!targetKey) {
        throw new Error(
          'Assertion on "attributes" requires targetForAttributes, visible target, or action target'
        );
      }
      const selector = this.resolveSelector(targetKey);
      const locator = page.locator(selector);
      for (const [attrName, attrValue] of Object.entries(expected.attributes)) {
        await expect(locator).toHaveAttribute(attrName, attrValue);
      }
    }

    if (expected.compoundAttributes) {
      for (const [targetKey, attrs] of Object.entries(expected.compoundAttributes)) {
        const selector = this.resolveSelector(targetKey);
        const locator = page.locator(selector);
        for (const [attrName, attrValue] of Object.entries(attrs)) {
          await expect(locator).toHaveAttribute(attrName, attrValue);
        }
      }
    }

    if (expected.compoundTransitions) {
      for (const transition of expected.compoundTransitions) {
        const selector = this.resolveSelector(transition.target);
        const locator = page.locator(selector);

        if (transition.visible !== undefined) {
          if (transition.visible) {
            await expect(locator).toBeVisible();
          } else {
            await expect(locator).toBeHidden();
          }
        }

        if (transition.hidden !== undefined) {
          if (transition.hidden) {
            await expect(locator).toBeHidden();
          } else {
            await expect(locator).toBeVisible();
          }
        }

        if (transition.focus !== undefined) {
          if (transition.focus) {
            await verifyFocus(page, selector);
          } else {
            await expect.poll(
              async () => locator.evaluate((el) => document.activeElement === el).catch(() => false),
              {
                message: `Expected "${selector}" not to be document.activeElement`,
                timeout: 3000,
              }
            ).toBe(false);
          }
        }

        if (transition.attributes) {
          for (const [attrName, attrValue] of Object.entries(transition.attributes)) {
            await expect(locator).toHaveAttribute(attrName, attrValue);
          }
        }
      }
    }

    if (expected.inertAncestors && expected.inertAncestors.length > 0) {
      for (const target of expected.inertAncestors) {
        const selector = this.resolveSelector(target);
        const locator = page.locator(selector);
        // aria-hidden alone leaves pointer and programmatic focus live.
        const hasInert = await locator.evaluate(
          (el) => el.hasAttribute('inert') || (el as unknown as { inert?: boolean }).inert === true
        );
        expect(hasInert, `Expected element "${selector}" to be inert`).toBe(true);
      }
    }

    if (expected.axeAudit) {
      await assertAccessibilityClean(page, this.options.axeOptions);
    }
  }

  /**
   * Executes a single step in a test sequence.
   */
  public async executeStep(page: Page, step: TestSequenceStep): Promise<void> {
    await this.executeAction(page, step.action);
    if (step.expected) {
      // In WebKit (macOS Safari without Full Keyboard Access), standard Tab skips buttons/links
      // unless Alt/Option modifier is pressed. Fallback if focus has not moved to expected target.
      if (
        step.action.type === 'key_press' &&
        (step.action.key === 'Tab' || step.action.key === 'Shift+Tab') &&
        step.expected.focus
      ) {
        const expectedFocusSelector = this.resolveSelector(step.expected.focus);
        const locator = page.locator(expectedFocusSelector);
        const isFocused = await locator
          .evaluate((el) => document.activeElement === el)
          .catch(() => false);
        if (!isFocused) {
          const altKey = step.action.key === 'Shift+Tab' ? 'Alt+Shift+Tab' : 'Alt+Tab';
          await page.keyboard.press(altKey);
        }
      }
      await this.verifyExpectedState(page, step.expected, step.action.target);
    }
  }

  /**
   * Executes a full test case by its testId or TestCase object.
   */
  public async executeTestCase(
    page: Page,
    testOrId: string | TestCase,
    overrideRoute?: string
  ): Promise<void> {
    const testCase =
      typeof testOrId === 'string'
        ? this.plan.tests.find((t) => t.testId === testOrId)
        : testOrId;

    if (!testCase) {
      throw new Error(`Test case not found: ${typeof testOrId === 'string' ? testOrId : 'unknown'}`);
    }

    await this.navigateToFixture(page, overrideRoute);

    for (const step of testCase.sequence) {
      await this.executeStep(page, step);
    }
  }

  /**
   * Executes all test cases in the test plan.
   */
  public async executeAll(page: Page, overrideRoute?: string): Promise<void> {
    for (const testCase of this.plan.tests) {
      await this.executeTestCase(page, testCase, overrideRoute);
    }
  }
}
