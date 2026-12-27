import { defineConfig } from '@playwright/test'
// Tests run against the built app under /songy/, the same path GitHub Pages uses.
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 30_000, reporter: 'list',
  use: { baseURL: 'http://localhost:4173/songy/', viewport: { width: 390, height: 844 }, hasTouch: true, actionTimeout: 5000, launchOptions: { args: ['--autoplay-policy=document-user-activation-required'] } },
  webServer: { command: 'npx vite preview --base /songy/ --port 4173 --strictPort', url: 'http://localhost:4173/songy/', reuseExistingServer: false },
})
