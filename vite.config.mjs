import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'

// `import url from './x.woff2?b64'` gives a data: URL string (the PDF window needs fonts that work in dev and over file://).
const b64Plugin = () => ({
  name: 'shuuchuu-b64',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('?b64')) return null
    const file = id.slice(0, -4)
    const mime = file.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream'
    return `export default ${JSON.stringify(`data:${mime};base64,${fs.readFileSync(file).toString('base64')}`)}`
  },
})

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [b64Plugin(), react()],
  base: '/',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    chunkSizeWarningLimit: 1000,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          utils: ['date-fns', 'uuid'],
        },
      },
    },
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
})
