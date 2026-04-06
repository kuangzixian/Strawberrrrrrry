import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      JWT_SECRET: 'test-jwt-secret-for-testing-only',
      ENCRYPTION_KEY: 'a'.repeat(64),
    },
  },
});
