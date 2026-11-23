import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Relative base so the static build can be hosted from any sub-path
// (GitHub Pages, object storage, a plain folder, ...).
export default defineConfig({
  base: './',
  plugins: [vue()],
  resolve: {
    // Keep in sync with `paths` in tsconfig.app.json
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '1.0.0'),
  },
  server: {
    // `npm run dev:api` starts server/index.mjs; the dev server forwards /api to it
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
  },
})
