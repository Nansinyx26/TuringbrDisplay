import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    // mongodb-memory-server baixa o binário na primeira execução.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Uma instância de Mongo em memória por arquivo evita colisão de estado.
    pool: 'forks'
  }
});
