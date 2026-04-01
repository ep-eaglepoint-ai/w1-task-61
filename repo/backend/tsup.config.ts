import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/server.ts', 'src/scripts/migrate.ts', 'src/scripts/seed.ts', 'src/scripts/worker.ts'],
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  sourcemap: true,
  clean: true,
  noExternal: ['@leaseops/shared'],
})
