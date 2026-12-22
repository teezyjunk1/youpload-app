import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/** The local server inside the app (electron/server.cjs) answers these in development too. */
const LOCAL_SERVER = 'http://127.0.0.1:38521';

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    // `shared` holds the parts that do not know about this app; `@app` lets them reach its modules.
    alias: {
      '@youpload/shared': fileURLToPath(new URL('./shared', import.meta.url)),
      '@app': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: LOCAL_SERVER, changeOrigin: true },
      '/video-cache': { target: LOCAL_SERVER, changeOrigin: true },
    },
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/framer-motion')) return 'framer-vendor';
          if (/node_modules\/(react|react-dom|react-router|scheduler)/.test(id)) return 'react-vendor';
        },
      },
    },
  },
});
