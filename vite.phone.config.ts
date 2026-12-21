import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({ root: 'src/renderer', publicDir: 'public', plugins: [react()], build: { outDir: '../../out/phone', emptyOutDir: true, rollupOptions: { input: 'src/renderer/phone.html' } } })
