import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The modules under test only use fetch, so Node is enough. No browser needed.
    environment: 'node',
    coverage: {
      provider: 'v8',
      // Only the two modules that call the APIs count toward coverage.
      include: ['src/weather.ts', 'src/places.ts'],
      reporter: ['text', 'html'],
    },
  },
});
