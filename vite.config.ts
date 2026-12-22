import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // The tests read models straight from disk.
  assetsInclude: ['**/*.glb', '**/*.bin'],
  build: { chunkSizeWarningLimit: 1200 },
});
