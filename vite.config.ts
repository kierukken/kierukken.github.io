import { defineConfig } from 'vitest/config';
import { tokenizePlugin } from './build/tokenizePlugin.ts';

export default defineConfig({
  root: 'site',
  plugins: [tokenizePlugin()],
  build: { outDir: '../dist', emptyOutDir: true },
  test: {
    root: '.',
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    passWithNoTests: true,
  },
});
