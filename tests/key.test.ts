import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, it } from 'vitest'
import { testKey } from '../src/main/chats'
import { fakeClaude } from './world'

it('refuses a key Claude does not accept', async () => {
  const c = await fakeClaude(() => [])
  await expect(testKey('this-key-is-the-wrong-one', c.url)).rejects.toThrow(/not accepted/)
  await expect(testKey('a-good-stand-in-key-here', c.url)).resolves.toBeUndefined()
  c.close()
})
it('sends the key only in the sign-in header', async () => {
  let headers: Record<string, unknown> = {}, url = ''
  const s = createServer((q, r) => { headers = q.headers; url = q.url!; r.writeHead(200, { 'content-type': 'application/json' }).end('{}') })
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok))
  await testKey('a-good-stand-in-key-here', `http://127.0.0.1:${(s.address() as AddressInfo).port}`)
  s.close()
  expect(headers.authorization).toBe('Bearer a-good-stand-in-key-here'); expect(url).not.toContain('key-here')
})
