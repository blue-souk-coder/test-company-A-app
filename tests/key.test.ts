import { mkdtempSync, rmSync } from 'node:fs'
import { CommandError, say } from '../src/main/exec'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { testKey } from '../src/main/chats'
import { fakeClaude } from './world'

it('refuses a key Claude does not accept', async () => {
  const c = await fakeClaude(() => [])
  await expect(testKey('this-key-is-the-wrong-one', c.url)).rejects.toThrow(/not accepted/)
  await expect(testKey('a-good-stand-in-key-here', c.url)).resolves.toEqual({ needsWorkspace: false })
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

const SPACE = 'wrkspc_01AbCdEfGhJkLmNpQrStUvWx'
/** Answers as Claude does for a key that covers a whole organization. The wording is from Claude's documentation. */
async function organization(also?: string) {
  const seen: { url: string; space?: string }[] = []
  const s = createServer((q, r) => {
    const space = q.headers['anthropic-workspace-id'] as string | undefined; seen.push({ url: q.url!, space }); q.resume()
    const no = (status: number, type: string, message: string) => r.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type, message }, request_id: 'req_1' }))
    if (also) return no(400, 'invalid_request_error', also)
    if (!space) return no(400, 'invalid_request_error', 'This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header with the ID of the workspace to use. Add the header, or use an API key that is scoped to a workspace.')
    if (space !== SPACE) return no(404, 'not_found_error', 'Workspace `0000` not found.')
    if (q.method === 'GET') return r.writeHead(200, { 'content-type': 'application/json' }).end('{"id":"claude-sonnet-5-5","type":"model"}')
    no(400, 'invalid_request_error', 'Stop here.')
  })
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, seen, close: () => s.close() }
}
it('asks for a workspace when the key covers a whole organization, then uses it for every request', async () => {
  const c = await organization(), dir = mkdtempSync(join(tmpdir(), 'tca-key-')), kept: Record<string, string> = {}
  const b = new Backend({ dataDir: dir, phoneDir: dir, baseURL: c.url, emit: () => {}, openExternal: () => {}, secrets: { has: (n) => n in kept, get: (n) => kept[n] ?? null, set: (n, v) => { kept[n] = v }, remove: (n) => { delete kept[n] } } })
  try {
    const key = 'a-good-stand-in-key-here'
    expect(await b.handle('setKey', { key }, 'mac')).toEqual({ needsWorkspace: true }); expect(kept).toEqual({})
    await expect(b.handle('setKey', { key, space: 'Default' }, 'mac')).rejects.toThrow(/starts with wrkspc_/)
    await expect(b.handle('setKey', { key, space: 'wrkspc_another' }, 'mac')).rejects.toThrow(/cannot use that workspace/); expect(kept).toEqual({})
    expect(await b.handle('setKey', { key, space: ` ${SPACE} ` }, 'mac')).toEqual({ needsWorkspace: false }); expect(kept).toEqual({ 'claude-key': key, 'claude-workspace': SPACE })
    const about = 'We sell handmade rugs online.', r = await b.handle('suggest', { company: about, work: about }, 'mac') as { note: string }
    expect(c.seen.at(-1)).toMatchObject({ url: expect.stringContaining('/v1/messages'), space: SPACE }); expect(r.note).toContain('Stop here.')
    await expect(b.handle('describe', { name: 'x', purpose: '', about: '', tools: [], items: [], watch: [] }, 'mac')).rejects.toThrow('Stop here.'); expect(c.seen.at(-1)!.space).toBe(SPACE)
    // From a company's key to their own: a wrong one changes nothing, a good one takes its place
    const owner = async () => (await b.handle('state', undefined, 'mac') as { settings: { keyOwner: string } }).settings.keyOwner
    expect(await owner()).toBe('company'); await expect(b.handle('setKey', { key: 'another-stand-in-key-here', space: 'wrkspc_another', owner: 'own' }, 'mac')).rejects.toThrow(); expect(kept['claude-key']).toBe(key); expect(await owner()).toBe('company')
    await b.handle('setKey', { key: 'another-stand-in-key-here', space: SPACE, owner: 'own' }, 'mac'); expect(kept['claude-key']).toBe('another-stand-in-key-here'); expect(await owner()).toBe('own')
    await b.handle('removeKey', undefined, 'mac'); expect(kept).toEqual({})
  } finally { b.stop(); c.close(); rmSync(dir, { recursive: true, force: true }) }
})
it('says why Claude turned something down', async () => {
  const c = await organization('This organization has reached its spend limit.')
  await expect(testKey('a-good-stand-in-key-here', c.url)).rejects.toThrow('Claude turned this down: This organization has reached its spend limit.'); c.close()
})

it('never shows what a program printed', () => {
  const said = (out: string) => say(new CommandError('git', out, 128))
  expect(said("fatal: unable to access 'https://github.com/a/b/': Could not resolve host: github.com")).toMatch(/internet dropped out/)
  expect(said('remote: Permission to a/b.git denied to someone.')).toMatch(/cannot open this/); expect(said('fatal: Authentication failed for x')).toMatch(/sign in again/)
  expect(said('fatal: bad object 0f3a')).toMatch(/did not finish/); expect(say(new Error('Give the workspace a name'))).toBe('Give the workspace a name')
})
