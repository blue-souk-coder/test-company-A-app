import type { FullResult, Reporter, TestResult } from '@playwright/test/reporter'
/** Only what the practice run says itself, and what went wrong if it stopped early. */
export default class Quiet implements Reporter {
  printsToStdio() { return true }
  onStdOut(text: string | Buffer) { process.stdout.write(text) }
  onTestEnd(_: unknown, r: TestResult) { for (const e of r.errors) console.log(`\nIt stopped early: ${e.message?.split('\n')[0]}`) }
  onEnd(r: FullResult) { if (r.status === 'interrupted') console.log('\nStopped.') }
}
