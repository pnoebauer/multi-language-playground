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
  },
})
