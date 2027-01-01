import react from '@vitejs/plugin-react'
import { CHIEF } from './src/shared/chief'
import { defineConfig } from 'vite'

export default defineConfig({ root: 'src/renderer', publicDir: 'public', plugins: [react(), { name: 'silent', enforce: 'pre', load: (id) => (id.endsWith('.opus') ? 'export default ""' : null) } /* The iPhone page has no music, so it does not carry any */, { name: 'chief-name', transformIndexHtml: (html) => html.replaceAll('%CHIEF%', CHIEF.name) }], build: { outDir: '../../out/phone', emptyOutDir: true, rollupOptions: { input: 'src/renderer/phone.html' } } })
