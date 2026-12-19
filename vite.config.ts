import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

/**
 * Base path do build.
 *
 * GitHub Pages publica sites de projeto em https://<usuario>.github.io/<repo>/,
 * então os assets precisam ser gerados com esse prefixo. Fora do Actions
 * (dev local, preview, Capacitor) o base fica '/' como antes.
 *
 * Pode ser sobrescrito com VITE_BASE_PATH (ex.: VITE_BASE_PATH=/ npm run build).
 */
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const isUserSite = repoName?.endsWith('.github.io');
const pagesBase = repoName && !isUserSite ? `/${repoName}/` : '/';
const base =
  process.env.VITE_BASE_PATH ?? (process.env.GITHUB_ACTIONS === 'true' ? pagesBase : '/');

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    // Aceita hosts de preview (Arena/e2b) e túneis — não altera o build.
    allowedHosts: true,
  },
  preview: {
    port: 4173,
    host: true,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom', 'zustand'],
          'sql-engine': ['sql.js'],
          forms: ['react-hook-form', '@hookform/resolvers/zod', 'zod'],
        },
      },
    },
  },
});
