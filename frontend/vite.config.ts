import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The backend-for-frontend (src/EnergyPortal.Api, launch profile "http").
const portalApi = 'http://localhost:5267'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Same origin in development as in production behind one host: no CORS setup needed.
    proxy: {
      '/bff': portalApi,
      '/health': portalApi,
      '/hubs': { target: portalApi, ws: true },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
