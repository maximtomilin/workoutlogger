import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Databases on one real server share their roles, so two can't be set up at the same time
    fileParallelism: !process.env.TEST_DATABASE_URL,
  },
});
