import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import https from "node:https";
import { VitePWA } from "vite-plugin-pwa";

// Désactive keepAlive sur le proxy dev vers Supabase/Cloudflare pour éviter
// les resets TCP (ERR_CONNECTION_RESET / ECONNRESET) sur sockets réutilisés lors des uploads PDF.
const supabaseProxyAgent = new https.Agent({
  keepAlive: false,
  maxSockets: 32,
});

// Résout l'URL cible Supabase depuis les variables d'environnement (en ignorant les placeholders)
const RAW_ENV_SUPABASE_URL = (process.env.VITE_SUPABASE_URL || "").trim();
const SUPABASE_PROXY_TARGET =
  RAW_ENV_SUPABASE_URL &&
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(RAW_ENV_SUPABASE_URL) &&
  !RAW_ENV_SUPABASE_URL.includes("your-project")
    ? RAW_ENV_SUPABASE_URL
    : "https://vhzdbhdyytvaipkbcsvs.supabase.co";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== "true",
    watch: {
      ignored: [
        "**/exports_md/**",
        "**/docs/**",
        "**/gotenberg-service/**",
        "**/promptfoo/**",
        "**/assets/**",
        "**/tests/**",
        "**/.lovable/**",
        "**/supabase/**",
        "**/dist/**",
        "**/scripts/**",
        "**/rive/**",
      ],
    },
    proxy: {
      "/supabase-proxy": {
        target: SUPABASE_PROXY_TARGET,
        changeOrigin: true,
        secure: true,
        ws: true,
        agent: supabaseProxyAgent,
        timeout: 300000,
        proxyTimeout: 300000,
        rewrite: (p) => p.replace(/^\/supabase-proxy/, ""),
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq, req) => {
            proxyReq.removeHeader("cookie");
            if (!req.headers.upgrade) {
              proxyReq.setHeader("connection", "close");
            }
          });
          proxy.on("proxyReqWs", (proxyReq) => {
            proxyReq.removeHeader("cookie");
          });
          proxy.on("error", (err, _req, res) => {
            if ("writeHead" in res && !res.headersSent) {
              res.writeHead(503, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  error: `Connexion internet ou liaison vers Supabase interrompue (${err.message}).`,
                })
              );
            }
          });
        },
      },
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
  plugins: [
    react(),
    VitePWA({
      disable: mode === "development",
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.ico',
        'favicon.svg',
        'favicon.png',
        'apple-touch-icon.png',
        'og-image.png',
        'robots.txt',
      ],
      manifest: {
        id: "/",
        name: "DawJang — Studio Académique IA",
        short_name: "DawJang",
        description:
          "Studio IA de révision universitaire : Constructeur QCM, Synthèses structurées, Flashcards & Smart Flashcards FSRS-6 et Examens blancs.",
        lang: "fr",
        dir: "ltr",
        theme_color: "#C96442",
        background_color: "#FAF8F5",
        display: "standalone",
        display_override: ["standalone", "minimal-ui"],
        orientation: "portrait-primary",
        scope: "/",
        start_url: "/dashboard",
        categories: ["education", "productivity", "medical"],
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-maskable-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          {
            name: "Constructeur QCM",
            short_name: "QCM",
            url: "/qcm",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
          {
            name: "Smart Flashcards",
            short_name: "Smart",
            url: "/smart-flashcards",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
          {
            name: "Flashcards FSRS-6",
            short_name: "Flashcards",
            url: "/flashcards",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
          {
            name: "Examen Blanc",
            short_name: "Examen",
            url: "/examen-blanc",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
          {
            name: "Synthèses & Résumés",
            short_name: "Synthèses",
            url: "/summaries",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/supabase-proxy\//],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        globIgnores: ['**/ocr/**', '**/draco/**', '**/models/**', '**/office-viewer-vendor*.js'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5 MB limit
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith('/fonts/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'static-pdf-fonts-v1',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/ocr/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'static-ocr-v7',
              expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              (url.pathname.startsWith('/models/') ||
                url.pathname.startsWith('/draco/') ||
                url.pathname.endsWith('.glb') ||
                url.pathname.endsWith('.gltf')),
            handler: 'CacheFirst',
            options: {
              cacheName: 'static-3d-v1',
              expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              !url.pathname.startsWith('/draco/') &&
              (url.pathname.startsWith('/lottie/') || url.pathname.endsWith('.wasm') || url.pathname.endsWith('.lottie')),
            handler: 'CacheFirst',
            options: {
              cacheName: 'static-lottie-v1',
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: { statuses: [0, 200] }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: { statuses: [0, 200] }
            }
          }
        ]
      }
    })
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    holdUntilCrawlEnd: false,
    entries: ["index.html"],
    include: [
      "react",
      "react-dom",
      "react-router-dom",
      "react-resizable-panels",
      "vaul",
    ],
    exclude: [
      "three",
      "@react-three/fiber",
      "@react-three/drei",
    ],
  },
  build: {
    // Never ship source maps to production
    sourcemap: mode === 'development',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'ui-vendor': ['framer-motion', 'lucide-react'],
          'pdf-vendor': ['@react-pdf/renderer'],
          'office-viewer-vendor': ['docx-preview', 'pptx-preview'],
        }
      }
    }
  },
}));
