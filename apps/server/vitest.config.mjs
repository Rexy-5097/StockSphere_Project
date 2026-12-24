import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Every test file shares one IP address, and with Redis running also one request
    // counter, so the default limit would reject integration tests at random.
    env: { RATE_LIMIT_MAX: '100000' },
  },
});
