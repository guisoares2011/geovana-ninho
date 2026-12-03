import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  },
  projects: [{ name: 'chromium-390' }],
  webServer: {
    command: 'npx vite build --outDir dist/e2e && npx vite preview --outDir dist/e2e --port 4173 --strictPort',
    env: {
      VITE_SUPABASE_URL: 'http://e2e.invalid',
      VITE_SUPABASE_ANON_KEY: 'e2e-anon',
    },
    port: 4173,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
