// Hands out the files of one folder on this computer only, for the checks in this folder. node scripts/serve.mjs <folder> <port>
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'
const [folder, port] = process.argv.slice(2)
createServer((q, r) => { const f = join(folder, basename(decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (!existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-length': statSync(f).size, 'content-type': f.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); createReadStream(f).pipe(r) }).listen(Number(port), '127.0.0.1')
