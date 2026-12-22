import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: 'tests', testMatch: '*.spec.ts', timeout: 360_000, workers: 4, reporter: 'list' })
