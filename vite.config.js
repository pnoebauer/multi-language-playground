import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { localApi } from './server/server.js'

function mountApi({ middlewares }) {
  middlewares.use(localApi)
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'playground',
      configureServer: mountApi,
      configurePreviewServer: mountApi,
      handleHotUpdate({ file, server }) {
        if (!file.includes('/server/runners/') || file.includes('/__tests__/')) return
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
            { name: 'editor', test: /@codemirror\/(view|state|language|commands)\// },
            { name: 'grammars', test: /@lezer\/(cpp|javascript|python)\// },
          ],
        },
      },
    },
  },
  server: {
    watch: { ignored: ['**/dist-mac/**'] },
  },
})
