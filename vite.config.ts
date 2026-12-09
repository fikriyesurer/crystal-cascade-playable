import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The ad never stores anything, and Google App campaigns reject creatives that touch localStorage:
 *  drop Phaser's storage feature probe from the bundle. */
const noStorage = {
  name: 'no-storage',
  transform(code: string, id: string) {
    if (!/phaser[\\/]/.test(id) || !code.includes('localStorage.getItem')) return null;
    return code.replace(/!!localStorage\.getItem/g, 'false');
  },
};

// One self-contained index.html per variant: VARIANT=A|B npm run build
export default defineConfig({
  define: { __VARIANT__: JSON.stringify(process.env.VARIANT || 'A') },
  plugins: [noStorage, viteSingleFile()],
  build: {
    target: 'es2017',
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    outDir: `dist/variant_${process.env.VARIANT || 'A'}`,
    emptyOutDir: true,
    minify: 'esbuild',
    reportCompressedSize: false,
  },
  test: { include: ['src/**/*.test.ts'] },
} as any);
