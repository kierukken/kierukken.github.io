import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'site',
  plugins: [],
  build: { outDir: '../dist', emptyOutDir: true },
  test: {
    root: '.',
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    passWithNoTests: true,
  },
});
