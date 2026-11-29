import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { pwaOptions } from '@freeappstore/sdk/pwa-config';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA(
      pwaOptions({
        workbox: {
          // The narrator is unused at runtime. Recordings load when a poem plays.
          globIgnores: ['assets/narrator.worker-*', '**/*.wasm', '**/*.mp3'],
        },
      }),
    ),
  ],
  // The narrator worker loads its runtime with import(), so it has to be an ES module.
  worker: { format: 'es' },
});