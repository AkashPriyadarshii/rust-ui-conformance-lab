import { expect, type Locator, type Page } from '@playwright/test';

export interface VisualSnapshotOptions {
  maxDiffPixelRatio?: number;
  maxDiffPixels?: number;
  threshold?: number;
  animations?: 'disabled' | 'allow';
  timeout?: number;
}

export async function assertVisualSnapshot(
  page: Page,
  locator: Locator | Page,
  snapshotName: string,
  options: VisualSnapshotOptions = {}
): Promise<void> {
  const mergedOptions = {
    animations: 'disabled' as const,
    maxDiffPixelRatio: 0.01,
    ...options,
  };

  try {
    await expect(locator).toHaveScreenshot(snapshotName, mergedOptions);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (
      message.includes("A snapshot doesn't exist") ||
      message.includes("Snapshot doesn't exist") ||
      message.includes("writing actual")
    ) {
      throw new Error(`Missing visual baseline ${snapshotName}. Run the suite with --update-snapshots and commit the baseline.`);
    }
    throw err;
  }
}
