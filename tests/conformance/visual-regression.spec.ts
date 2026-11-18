import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { assertVisualSnapshot } from '../../src/runner/index.js';

const COMPLIANT_DIALOG_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/compliant-dialog.html')
).href;

const COMPLIANT_TABS_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/stubs/compliant-tabs.html')
).href;

test.describe('Visual Regression Snapshot Pipeline', () => {
  // Baselines are committed for chromium on win32 only; other targets have no
  // reference images, so pixel comparison there would always fail.
  test.skip(
    process.platform !== 'win32',
    'Snapshots exist for win32 only; commit baselines for this platform first.'
  );
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Snapshots exist for chromium only.');
  });

  test('captures and verifies modal dialog initial and opened snapshots', async ({
    page,
  }) => {
    await page.goto(COMPLIANT_DIALOG_URL);
    await page.waitForSelector('#conformance-root[data-conformance-ready="true"]');

    const root = page.locator('#conformance-root');
    await assertVisualSnapshot(page, root, 'dialog-initial.png', {
      maxDiffPixelRatio: 0.01,
    });

    const trigger = page.locator('[data-conformance-role="trigger"]');
    await trigger.click();
    await expect(page.locator('[data-conformance-role="dialog"]')).toBeVisible();

    await assertVisualSnapshot(page, root, 'dialog-opened.png', {
      maxDiffPixelRatio: 0.01,
    });
  });

  test('captures and verifies tabs initial and switched selection snapshots', async ({
    page,
  }) => {
    await page.goto(COMPLIANT_TABS_URL);
    await page.waitForSelector('#conformance-root[data-conformance-ready="true"]');

    const tabsContainer = page.locator('.tabs-container');
    await assertVisualSnapshot(page, tabsContainer, 'tabs-initial.png', {
      maxDiffPixelRatio: 0.01,
    });

    const tab2 = page.locator('[data-conformance-role="tab"][data-conformance-id="tab-2"]');
    await tab2.click();
    await expect(
      page.locator('[data-conformance-role="tabpanel"][data-conformance-id="panel-2"]')
    ).toBeVisible();

    await assertVisualSnapshot(page, tabsContainer, 'tabs-switched.png', {
      maxDiffPixelRatio: 0.01,
    });
  });
});
