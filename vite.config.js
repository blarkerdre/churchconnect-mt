import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'
import { VitePWA } from 'vite-plugin-pwa'

const envDefaults = {
  'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://qfordhikmtgedfybktjg.supabase.co'),
  'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFmb3JkaGlrbXRnZWRmeWJrdGpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0NTY3ODcsImV4cCI6MjA5MDAzMjc4N30.edOKxghMZxEq9VK3VVKAa_-WTQPZkOyVT7-pJFr31ho'),
  'import.meta.env.VITE_SUPABASE_PROJECT_ID': JSON.stringify('qfordhikmtgedfybktjg'),
};

export default defineConfig({
  plugins: [
    react(),
    // Offline copy of the app (generated /sw.js). It is registered only by
    // src/lib/app-sw.js, never in development or previews.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifest: false,
      filename: 'sw.js',
      devOptions: { enabled: false },
      workbox: {
        globPatterns: [
          '**/*.{js,css}',
          'lovable-uploads/church-connect-logo-transparent.png',
          'notes-icon-192.png',
        ],
        // The Bible text is large: it is kept the first time Bible Trivia is opened instead.
        globIgnores: ['**/kjv-*.js'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Phone and desktop notification handlers.
        importScripts: ['/push-sw.js'],
        runtimeCaching: [
          {
            // Pages: always try the internet first, so new versions show at once.
            urlPattern: ({ request, url }) => request.mode === 'navigate' && !url.pathname.startsWith('/~oauth'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'app-pages',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 30 },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: { cacheName: 'app-assets', expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'image',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'app-images', expiration: { maxEntries: 60 } },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'app-fonts', expiration: { maxEntries: 20 } },
          },
        ],
      },
    }),
  ],
  define: {
    ...envDefaults,
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __BUILD_ID__: JSON.stringify(
      new Date().toISOString().replace(/[^\d]/g, '').slice(0, 12)
    ),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'react': path.resolve(__dirname, './node_modules/react'),
      'react-dom': path.resolve(__dirname, './node_modules/react-dom'),
      'react/jsx-runtime': path.resolve(__dirname, './node_modules/react/jsx-runtime'),
    },
  },
  server: {
    host: '::',
  },
})
