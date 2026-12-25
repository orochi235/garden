import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'planner',
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
});
