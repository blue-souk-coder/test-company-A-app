import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

async function visit<T>(url: string, key: string | null, job: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ name: 'knowledge-base-app', version: '1.0.0' })
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { redirect: 'error', ...(key ? { headers: { authorization: `Bearer ${key}` } } : {}) } }), { timeout: 30_000 })
  } catch { await client.close().catch(() => {}); throw new Error('That MCP server did not answer, or did not accept the key') }
  try { return await job(client) } finally { await client.close().catch(() => {}) }
}
/** Only tools the server itself marks as read-only are ever offered or called. */
const readers = async (c: Client) => (await c.listTools()).tools.filter((t) => t.annotations?.readOnlyHint === true)

export const listMcp = (url: string, key: string | null) => visit(url, key, async (c) => {
  const all = await readers(c)
  return all.length ? all.map((t) => `${t.name}: ${t.description ?? ''}\nArguments: ${JSON.stringify(t.inputSchema)}`).join('\n\n') : 'This server marks none of its tools as read-only, so none can be used here.'
})
export const callMcp = (url: string, key: string | null, name: string, args: Record<string, unknown>) => visit(url, key, async (c) => {
  if (!(await readers(c)).some((t) => t.name === name)) throw new Error('That tool is not marked as read-only, so it cannot be used here')
  const r = await c.callTool({ name, arguments: args }), text = (r.content as { type: string; text?: string }[] ?? []).flatMap((b) => (b.type === 'text' && b.text ? [b.text] : [])).join('\n')
  if (r.isError) throw new Error(text.slice(0, 500) || 'That tool reported a problem')
  return text || JSON.stringify(r.structuredContent ?? {})
})
