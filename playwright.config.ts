import { defineConfig } from '@playwright/test'
process.env.TCA_TEST_NODE ??= process.execPath // On Windows, the stand-in for GitHub's command needs Node to run it
export default defineConfig({ testDir: 'tests', testMatch: '*.spec.ts', timeout: process.platform === 'win32' ? 1_200_000 : 360_000, expect: { timeout: process.platform === 'win32' ? 20_000 : 5000 }, workers: 4, reporter: 'list' })
