import { defineConfig } from 'vitest/config';
import { tokenizePlugin } from './build/tokenizePlugin.ts';

export default defineConfig({
  root: 'site',
  plugins: [tokenizePlugin()],
  assetsInclude: ['**/*.bin'], // Label Lab data
  build: { outDir: '../dist', emptyOutDir: true },
  test: {
    root: '.',
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    passWithNoTests: true,
    css: true, // lets tests read stylesheets via ?raw (no node:fs, no @types/node)
  },
});
