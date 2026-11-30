import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  // Next's tsconfig uses `jsx: preserve`; compile TSX with the automatic runtime for tests.
  esbuild: { jsx: 'automatic' },
  // Default env is node; files that need a DOM declare `// @vitest-environment jsdom`.
  test: { include: ['src/**/*.test.{ts,tsx}'], environment: 'node', setupFiles: ['./vitest.setup.ts'] },
});
