import { defineConfig } from '@playwright/test'
/** `npm run practice`: the real app against stand-ins, for a person to try by hand. It is not one of the tests. */
export default defineConfig({ testDir: '.', testMatch: 'practice.run.ts', timeout: 0, workers: 1, reporter: [['./practice.quiet.ts']] })
