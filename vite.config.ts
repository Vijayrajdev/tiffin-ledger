/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ttf}'],
        // jsPDF's optional HTML-rendering helpers are never used; keep them out of the offline cache.
        globIgnores: ['**/html2canvas*', '**/index.es-*', '**/purify*', '**/store-icon-*', '**/splash/**'],
      },
      includeAssets: ['icons/*.png', 'favicon.svg'],
      manifest: {
        name: 'Tiffin Ledger',
        short_name: 'Tiffin Ledger',
        description: 'Track your cloud-kitchen meals and settle the bill every Friday.',
        id: '/',
        theme_color: '#eae6de',
        background_color: '#eae6de',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: { chunkSizeWarningLimit: 700 },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'api/**/*.test.ts'] },
});
