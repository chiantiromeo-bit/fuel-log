import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Fuel Log – nutrition tracker',
        short_name: 'Fuel Log',
        description: 'Personal food & nutrition tracker using official Canadian and USDA nutrient data.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f7f7f5',
        theme_color: '#1f6f5c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The food database (~26 MB) is stored by the app itself in on-device storage (OPFS),
        // and the OCR files are cached the first time you use the label reader.
        globPatterns: ['**/*.{js,css,html,svg,png,wasm}'],
        globIgnores: ['**/vendor/**', '**/data/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        runtimeCaching: [
          { urlPattern: /\/vendor\/tesseract\//, handler: 'CacheFirst', options: { cacheName: 'ocr' } },
          { urlPattern: /\/data\/foods-meta\.json$/, handler: 'NetworkFirst', options: { cacheName: 'meta' } },
        ],
      },
    }),
  ],
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
