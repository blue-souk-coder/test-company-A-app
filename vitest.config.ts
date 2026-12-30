import { defineConfig } from 'vitest/config'
// Four files at a time. With one for every processor they slow each other past their time limits when the Mac is busy
// GitHub's Windows computers are now and then four times slower than usual
const long = process.platform === 'win32' ? 240_000 : 60_000
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], maxWorkers: 4, testTimeout: long, hookTimeout: long } })
