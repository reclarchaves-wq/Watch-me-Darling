import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.webmanifest',
        includeAssets: [
          'icon.svg',
          'favicon.ico',
          'apple-touch-icon.png',
          'apple-touch-icon-152x152.png',
          'pwa-maskable-192x192.png',
          'screenshot-wide.png',
          'screenshot-wide-couple.png',
          'screenshot-mobile.png',
          'screenshot-mobile-video.png',
          'android-twa-manifest.json',
        ],
        manifest: {
          id: '/',
          name: 'Watch me Darling — 18+ Watch & Audio',
          short_name: 'Darling 18+',
          description:
            'Strictly 18+ adults-only companion by Reclar Chaves (reclarchaves@gmail.com) for PC, Android PC, iPad (iOS 10.0+), iPhone & Android Phone. Splits wireless earbuds for private music/video audio ONLY and your smartwatch (S9 Ultra, WearOS & QR-linked watches) for silent vibration pulses ONLY across Solo, Couple Remote Touch, and Unlimited Video modes.',
          lang: 'en',
          dir: 'ltr',
          theme_color: '#0D0C0F',
          background_color: '#0D0C0F',
          display: 'standalone',
          display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['lifestyle', 'entertainment', 'music'],
          prefer_related_applications: false,
          related_applications: [],
          handle_links: 'preferred',
          edge_side_panel: {
            preferred_width: 480,
          },
          scope_extensions: [
            {
              origin: 'https://ais-pre-rb2nbclqgrhyfashu6gflv-843808826475.asia-east1.run.app',
            },
          ],
          author: 'Reclar Chaves <reclarchaves@gmail.com>',
          publisher: 'Reclar Chaves',
          developer: {
            name: 'Reclar Chaves',
            email: 'reclarchaves@gmail.com',
            url: 'https://ais-pre-rb2nbclqgrhyfashu6gflv-843808826475.asia-east1.run.app',
          },
          launch_handler: {
            client_mode: 'focus-existing',
          },
          protocol_handlers: [
            {
              protocol: 'web+watchmedarling',
              url: '/?link=%s',
            },
          ],
          share_target: {
            action: '/',
            method: 'GET',
            params: {
              title: 'title',
              text: 'text',
              url: 'url',
            },
          },
          file_handlers: [
            {
              action: '/?mode=video',
              accept: {
                'video/mp4': ['.mp4', '.m4v'],
                'video/webm': ['.webm'],
                'audio/mpeg': ['.mp3'],
                'audio/wav': ['.wav'],
                'audio/ogg': ['.ogg'],
              },
            },
          ],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
          screenshots: [
            {
              src: '/screenshot-wide.png',
              sizes: '1280x720',
              type: 'image/png',
              form_factor: 'wide',
              label: 'Watch me Darling Solo Music & Pulse with Dual-Channel Earbud Audio vs. Smartwatch Vibration',
            },
            {
              src: '/screenshot-wide-couple.png',
              sizes: '1280x720',
              type: 'image/png',
              form_factor: 'wide',
              label: 'Watch me Darling Couple Remote XY Touchpad, Private Partner Chat & QR Bridge',
            },
            {
              src: '/screenshot-mobile.png',
              sizes: '720x1280',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Watch me Darling Mobile Smartwatch Vibration Visualizer & Auto-Sync S9 Ultra',
            },
            {
              src: '/screenshot-mobile-video.png',
              sizes: '720x1280',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Watch me Darling Unlimited Device Video Mode with Earbud Audio & Latency Sync',
            },
          ],
          shortcuts: [
            {
              name: 'Solo Music & Pulse',
              short_name: 'Solo Music',
              description: 'Play music in earbuds while your smartwatch vibrates',
              url: '/?mode=solo',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Couple Remote Touch',
              short_name: 'Couple',
              description: 'Control your partner smartwatch remotely',
              url: '/?mode=control',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Device Video Mode',
              short_name: 'Video',
              description: 'Watch local device videos with earbud audio and watch vibration',
              url: '/?mode=video',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        } as Record<string, unknown>,
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/ws/, /^\/downloads\//, /^\/\.well-known\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
