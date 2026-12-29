import react from '@vitejs/plugin-react'
import { CHIEF } from './src/shared/chief'
import { defineConfig } from 'vite'

export default defineConfig({ root: 'src/renderer', publicDir: 'public', plugins: [react(), { name: 'chief-name', transformIndexHtml: (html) => html.replaceAll('%CHIEF%', CHIEF.name) }], build: { outDir: '../../out/phone', emptyOutDir: true, rollupOptions: { input: 'src/renderer/phone.html' } } })
