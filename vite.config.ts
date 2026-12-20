import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:3000' } },
}));
