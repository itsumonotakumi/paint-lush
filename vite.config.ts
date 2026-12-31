import { sitePlugin } from './scripts/site.ts';
import { defineConfig } from 'vitest/config';
import { swPlugin } from './src/sw/precache.ts';

export default defineConfig({
  base: '/paint-lush/',
  plugins: [sitePlugin(), swPlugin()],
  build: { rollupOptions: { input: ['index.html', 'play/index.html'] }, target: 'es2022', sourcemap: false },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
  },
});
