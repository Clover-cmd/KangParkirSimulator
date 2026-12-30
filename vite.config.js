import { defineConfig } from 'vite';
// Build kompatibel WebView lama: satu bundle klasik IIFE ES2018,
// nanti di-inline ke index.html agar tidak kena CORS file://.
export default defineConfig({
  base: './',
  build: {
    target: 'es2018',
    cssTarget: 'chrome80',
    modulePreload: false,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'KangParkir',
        inlineDynamicImports: true,
      },
    },
  },
});
