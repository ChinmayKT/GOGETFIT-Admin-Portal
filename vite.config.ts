import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    open: true,
    // Proxies /api to the local Node backend so the browser makes same-origin
    // requests in development and no CORS configuration is needed.
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000',
        changeOrigin: true,
      },
      // Stored images (coach pictures, avatars) are served by the backend too.
      '/uploads': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
    // Tests run same-origin (/api) and never against the production backend in .env.
    env: { VITE_API_BASE_URL: '', VITE_MEDIA_BASE_URL: '' },
  },
})
