import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'rerun-on-interpreter-change',
      handleHotUpdate({ file, server }) {
        if (!file.endsWith('/runners/python.py') && !file.endsWith('/runners/javascript.js')) return
        server.ws.send({ type: 'custom', event: 'playground:rerun' })
        return []
      },
    },
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'editor', test: /node_modules\/@codemirror\/(view|state|language)\// },
          ],
        },
      },
    },
  },
  server: {
    watch: { ignored: ['**/dist-mac/**'] },
    proxy: {
      '/run': { target: 'http://127.0.0.1:4173', changeOrigin: false },
    },
  },
})
