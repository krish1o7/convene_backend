import { defineConfig } from 'vitest/config';

// Each test file uses its own Mongo database on the same local mongod. Running
// files in parallel contends on connect/dropDatabase, so run them sequentially
// with generous timeouts for the DB setup hooks.
//
// As the schema grew to 100+ Mongoose models, building autoIndexes across every
// collection on each test-DB connect pushed the heaviest setup hook close to the
// old 30s ceiling (and over it under concurrent load). A global setup file turns
// autoIndex off for tests (indexes aren't needed to assert behaviour), and the
// timeouts have headroom so the suite stays green under load.
export default defineConfig({
  test: {
    fileParallelism: false,
    setupFiles: ['./tests/setup.js'],
    hookTimeout: 60000,
    testTimeout: 60000
  }
});
