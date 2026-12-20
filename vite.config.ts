/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serviceWorker } from './scripts/sw-plugin.ts'

// https://vite.dev/config/
export default defineConfig({
  // Relative URLs, so the build works at any host path (D3: hosting not picked yet).
  base: './',
  plugins: [react(), serviceWorker()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
