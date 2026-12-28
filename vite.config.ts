import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
          manifest: {
          id: '/',
          name: 'NationPath',
          short_name: 'NationPath',
          description:
            'NationPath — Independent digital journalism, live election coverage, Vedic astro intelligence (D1-D60), Kids Lab, and visual stories.',
          theme_color: '#163C80',
          background_color: '#FAF7F1',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          categories: ['news', 'magazines', 'education'],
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
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Live Desk',
              short_name: 'Live',
              url: '/live',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'Election Hub',
              short_name: 'Elections',
              url: '/elections',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'Vedic Astro',
              short_name: 'Astro',
              url: '/astro',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'Kids Zone',
              short_name: 'Kids',
              url: '/kids',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
          ],
        },
        workbox: {
          importScripts: ['/monetag-loader.js'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          // Shell-only precache: images are runtime-cached (below) instead of
          // being downloaded on SW install. Keeps first-visit SW install at
          // ~2-3 MB rather than the full bundled-image payload.
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // Route chunks are loaded on demand and runtime-cached below
          // instead of precached, so SW install stays shell-only.
          globIgnores: [
            '**/AdminCmsPage-*.js',
            '**/AdminCmsPage-*.css',
            '**/KidsLearningPage-*.js',
            '**/ElectionsPage-*.js',
            '**/AstrologyPage-*.js',
            '**/ArticleReaderPage-*.js',
            '**/CategoryAndInstitutionalPages-*.js',
            '**/PolicyAndCompliancePages-*.js',
            '**/TrendingPage-*.js',
            '**/StoriesHubAndModal-*.js',
            '**/AuthAndPricing-*.js',
            '**/PortalsPages-*.js',
            '**/ReaderProfilePage-*.js',
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/sitemap\.xml(\?.*)?$/,
            /^\/news-sitemap\.xml(\?.*)?$/,
            /^\/robots\.txt(\?.*)?$/,
            /^\/rss\.xml(\?.*)?$/,
            /^\/ads\.txt(\?.*)?$/,
          ],
          runtimeCaching: [
            {
              // HTML navigation: always try network first so stale cached
              // index.html (referencing old chunk hashes) is never served
              // after a deployment. Falls back to cache only when offline.
              urlPattern: ({ url }: { url: URL }) =>
                url.origin === self.location.origin &&
                (url.pathname === "/" || url.pathname.endsWith(".html")),
              handler: "NetworkFirst",
              options: {
                cacheName: "html-navigation-cache",
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Hashed JS chunks (lazy routes): safe to cache-first because
              // a new deploy emits new hashed URLs.
              urlPattern: ({ url }: { url: URL }) =>
                url.origin === self.location.origin &&
                url.pathname.startsWith("/assets/") &&
                url.pathname.endsWith(".js"),
              handler: "CacheFirst",
              options: {
                cacheName: "js-chunks-cache",
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Same-origin bundled images (kids covers, zodiac, heroes).
              // Cross-origin R2 article media is intentionally NOT cached
              // here so editorial image updates stay fresh.
              urlPattern: ({ url }: { url: URL }) =>
                url.origin === self.location.origin &&
                /\.(?:jpg|jpeg|png|webp|avif|svg)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'bundled-images-cache',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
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
          enabled: false,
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
