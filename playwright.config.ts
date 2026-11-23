import { defineConfig, devices } from '@playwright/test';

const isAudit =
  process.env.TEST_DIR?.includes('audit') ||
  process.argv.some((a) => a.includes('audit'));

export default defineConfig({
  testDir: process.env.TEST_DIR || (isAudit ? './tests/audit' : './tests/conformance'),
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: isAudit
    ? [['list']]
    : [
        ['list'],
        ['json', { outputFile: 'artifacts/conformance-results.json' }],
        ['junit', { outputFile: 'artifacts/junit-report.xml' }],
      ],
  use: {
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],
  webServer: {
    command: 'node scripts/serve-fixtures.ts',
    url: 'http://127.0.0.1:8081/health',
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
