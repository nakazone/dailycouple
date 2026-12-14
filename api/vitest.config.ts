import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['db/tests/**/*.test.js', 'test/**/*.test.ts'], fileParallelism: false } });
