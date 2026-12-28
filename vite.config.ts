// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import { liveVoiceDev } from "./live-vite-plugin";

export default defineConfig({
  vite: {
    plugins: [liveVoiceDev(), VitePWA({
      strategies: 'generateSW', outDir: 'dist/client', filename: 'sw.js',
      manifest: false, injectRegister: null, registerType: 'autoUpdate',
      devOptions: { enabled: false },
      workbox: {
        navigateFallback: null,
        maximumFileSizeToCacheInBytes: 4000000,
        globPatterns: ['exai-offline/**/*.{html,js,mjs,css}'],
        runtimeCaching: [{
          urlPattern: ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin && (url.pathname === '/exai' || url.pathname.startsWith('/exai-offline/')) && !url.pathname.startsWith('/~oauth'),
          handler: 'NetworkFirst',
          options: { cacheableResponse: { statuses: [203] }, precacheFallback: { fallbackURL: '/exai-offline/index.html' } },
        }],
      },
    })],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
