/// <reference types="vitest/config" />

import { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/garden/',
  server: {
    host: '::',
    port: 53305,
    // .claude/worktrees/weasel symlinks the whole weasel repo; its churn would reload the page.
    watch: { ignored: ['**/.claude/**'] },
  },
  plugins: [
    react(),
    {
      name: 'serve-visual-fixtures',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!req.url?.startsWith('/tests/visual/fixtures/')) return next();
          try {
            const filePath = resolve(import.meta.dirname, `.${req.url}`);
            const buf = readFileSync(filePath);
            res.setHeader('Content-Type', 'application/json');
            res.end(buf);
          } catch {
            res.statusCode = 404;
            res.end('not found');
          }
        });
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
    dedupe: ['react', 'react-dom'],
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        'drag-lab': path.resolve(import.meta.dirname, 'drag-lab.html'),
        'geometry-demos': path.resolve(import.meta.dirname, 'geometry-demos.html'),
      },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          include: ['src/**/*.test.{ts,tsx}'],
          globals: true,
          environment: 'jsdom',
          environmentOptions: {
            jsdom: {
              url: 'http://localhost/',
            },
          },
          setupFiles: ['./src/test-setup.ts'],
          exclude: [
            '**/node_modules/**',
            '**/.worktrees/**',
            '**/.claude/**',
            '**/dist/**',
            'tests/visual/**',
            'tests/e2e/**',
          ],
        },
      },
      'packages/planner',
    ],
  },
});
