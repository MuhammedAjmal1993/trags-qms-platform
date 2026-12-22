import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { scopeCss } from './tools/scope-css';
export default defineConfig({
  plugins: [scopeCss(), react()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2500 },
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});
