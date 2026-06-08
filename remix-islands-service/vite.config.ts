import { defineConfig } from 'vite'

export default defineConfig({
  ssr: {
    noExternal: ['@remix-run/node'],
  },
})
