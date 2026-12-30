import { defineConfig } from '@playwright/test'
process.env.TCA_TEST_NODE ??= process.execPath // On Windows, the stand-in for GitHub's command needs Node to run it
export default defineConfig({ testDir: 'tests', testMatch: '*.spec.ts', timeout: 360_000, workers: 4, reporter: 'list' })
