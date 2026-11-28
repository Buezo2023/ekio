import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // One bundle on purpose: the service worker precaches every file index.html
    // references, so the whole app works offline after the first visit
    // (lazy chunks would only be cached once their screen was opened).
    chunkSizeWarningLimit: 800,
  },
})
