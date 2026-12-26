import { svelte } from '@sveltejs/vite-plugin-svelte';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// public/_headers is the one definition of the response headers; preview serves the same ones.
const headers = Object.fromEntries(
  [...readFileSync('public/_headers', 'utf8').matchAll(/^ {2}([\w-]+): (.+)$/gm)].map((m) => [m[1]!, m[2]!]),
);

/** Both engines' licences require their notices to travel with the binaries. */
function licences(): Plugin {
  return {
    name: 'engine-licences',
    apply: 'build',
    writeBundle({ dir }) {
      const out = `${dir}/licenses`;
      const vera = 'node_modules/@typfolio/verapdf-wasm';
      const epub = 'node_modules/epubcheck-standalone';
      mkdirSync(out, { recursive: true });
      cpSync(`${vera}/generated/licenses`, `${out}/verapdf`, { recursive: true });
      writeFileSync(
        `${out}/index.txt`,
        [
          `${epub}/LICENSE`,
          `${epub}/THIRD-PARTY-NOTICES.txt`,
          `${vera}/LICENSE`,
          `${vera}/LICENSE-APACHE`,
          `${vera}/generated/THIRD_PARTY_NOTICES.md`,
        ]
          .map((file) => readFileSync(file, 'utf8'))
          .join('\n\n----------------------------------------\n\n'),
      );
    },
  };
}

export default defineConfig({
  plugins: [
    svelte(),
    licences(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: 'PDF and EPUB conformance checker',
        short_name: 'Conformance',
        display: 'standalone',
        start_url: '/',
      },
      workbox: {
        // Both engines are precached so that checks work offline after the first visit.
        globPatterns: ['**/*.{html,js,css,wasm}'],
        maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
        clientsClaim: true,
        // The notices are a real file; without this the service worker answers their link with the app.
        navigateFallbackDenylist: [/^\/licenses\//],
      },
    }),
  ],
  worker: { format: 'es' },
  // The engine packages locate their files relative to their own modules; pre-bundling would move them.
  optimizeDeps: { exclude: ['@typfolio/verapdf-wasm', 'epubcheck-standalone'] },
  build: { target: 'es2024' },
  preview: { headers },
});
