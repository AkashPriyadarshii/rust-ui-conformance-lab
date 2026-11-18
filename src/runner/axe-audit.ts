import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export interface AxeAuditOptions {
  include?: string | string[];
  exclude?: string | string[];
  tags?: string[];
  disabledRules?: string[];
}

export const DEFAULT_WCAG_AA_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22aa',
];

/**
 * Runs an Axe accessibility audit against the current page or specified subtree,
 * enforcing WCAG 2.1 / 2.2 Level AA compliance rules.
 */
export async function assertAccessibilityClean(
  page: Page,
  options: AxeAuditOptions = {}
): Promise<void> {
  let builder = new AxeBuilder({ page });

  const tags = options.tags ?? DEFAULT_WCAG_AA_TAGS;
  builder = builder.withTags(tags);

  if (options.include) {
    const includes = Array.isArray(options.include) ? options.include : [options.include];
    for (const inc of includes) {
      builder = builder.include(inc);
    }
  }

  if (options.exclude) {
    const excludes = Array.isArray(options.exclude) ? options.exclude : [options.exclude];
    for (const exc of excludes) {
      builder = builder.exclude(exc);
    }
  }

  if (options.disabledRules && options.disabledRules.length > 0) {
    builder = builder.disableRules(options.disabledRules);
  }

  const results = await builder.analyze();

  if (results.violations.length > 0) {
    const details = results.violations
      .map((v) => {
        const nodes = v.nodes.map((n) => `      - ${n.target.join(' ')}: ${n.failureSummary}`).join('\n');
        return `  [${v.id}] ${v.help} (Impact: ${v.impact}, WCAG tags: ${v.tags.join(', ')})\n${nodes}`;
      })
      .join('\n\n');

    const message = `Accessibility violations found (${results.violations.length}):\n\n${details}`;
    expect(results.violations, message).toEqual([]);
  } else {
    expect(results.violations).toEqual([]);
  }
}
