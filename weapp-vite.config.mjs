import { defineConfig } from 'weapp-vite/config'

export default defineConfig({
  weapp: {
    srcRoot: 'src',
    hmr: {
      runtime: 'classic',
    },
    npm: {
      pruneUnusedFiles: true,
    },
  },
})
