import { defineConfig } from '@playwright/test'

const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 240_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results/playwright',
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: { executablePath: chrome },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'node tests/e2e/local-supabase.mjs',
      url: 'http://localhost:54321/health',
      reuseExistingServer: false,
      stdout: 'pipe',
      env: { PGHOST: process.env.PGHOST || '/tmp', PGPORT: process.env.PGPORT || '54329', PGUSER: process.env.PGUSER || 'postgres' },
    },
    {
      command: 'npx vite build --mode e2e && npx vite preview --port 4173 --strictPort --mode e2e',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
})
