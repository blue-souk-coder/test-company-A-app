import { defineConfig } from 'vitest/config'
// Four files at a time. With one for every processor they slow each other past their time limits when the Mac is busy
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], maxWorkers: 4, testTimeout: 60_000, hookTimeout: 60_000 } })
