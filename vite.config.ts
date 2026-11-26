import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700, // three.js pesa ~600 KB sin comprimir y se carga diferido
    // three.js va en su propio chunk y se carga recién cuando el hero lo pide
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } },
  },
});
