import { defineConfig } from 'vite';
import { rules } from './server/rules.ts';

export default defineConfig(({ command }) => ({
  // While developing, the rules change under a running server, so the two are not compared.
  define: { __RULES__: JSON.stringify(command === 'build' ? rules('shared') : '') },
  root: 'client', base: './',
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 },
  server: { port: 5173, proxy: { '/ws': { target: 'ws://localhost:3000', ws: true }, '/engine': { target: 'ws://localhost:3000', ws: true } }, fs: { allow: ['..'] } },
}));
