
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  base: '/our-little-garden/',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: {
    assetsInlineLimit: mode === 'single' ? 100_000_000 : 4096,
  },
}))
