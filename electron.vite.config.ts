import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'electron-vite'

// How Google knows this app. Whoever publishes it keeps this file beside the code, and it is never committed. See README, Google.
const file = 'google-client.json', google = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { installed: { client_id: string; client_secret: string } }).installed : null

// Where feedback and crash reports go, and the name of the company that makes the app, for the policy and the agreement. None is a secret, and an empty one is fine: reports then stay on the computer. See docs/feedback.md
const where = { __REPORTS__: JSON.stringify(process.env.REPORTS_ADDRESS ?? ''), __FEEDBACK__: JSON.stringify(process.env.FEEDBACK_EMAIL ?? ''), __MAKER__: JSON.stringify(process.env.MAKER ?? '') }

export default defineConfig({
  main: { define: { ...where, __GOOGLE_CLIENT__: JSON.stringify(google && { id: google.client_id, secret: google.client_secret }) }, build: { rollupOptions: { input: 'src/main/index.ts' } } },
  preload: { build: { rollupOptions: { input: 'src/preload/index.ts', output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: { define: where, root: 'src/renderer', plugins: [react()], build: { rollupOptions: { input: 'src/renderer/index.html' } } }
})
