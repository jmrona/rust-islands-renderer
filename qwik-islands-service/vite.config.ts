import { defineConfig } from 'vite'

export default defineConfig({
  resolve: {
    alias: {
      '@qwik-client-manifest': '/src/qwik-client-manifest.ts',
    },
  },
  ssr: {
    noExternal: ['@builder.io/qwik'],
  },
})
