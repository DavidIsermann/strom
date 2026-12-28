import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  cacheDir: process.env.VITEST ? 'node_modules/.vite-vitest' : 'node_modules/.vite',
  plugins: [react()],
  server: {
    watch: { ignored: ['**/renders/**', '**/test-results/**', '**/.cache/**'] },
  },
  build: {
    target: 'es2022',
    // Keep survey data cacheable across changes to the city renderer. The
    // dynamic import of the city loads both files with its module preload.
    rolldownOptions: {
      input: ['index.html', 'entdecken/index.html'],
      output: {
        codeSplitting: {
          groups: [
            { name: 'berliner-kreuzungen', test: /\/src\/eichkamp\/paving\.json(?:\?raw)?$/ },
            { name: 'berliner-wald', test: /\/src\/grunewald\/stands\.csv(?:\?raw)?$/ },
            { name: 'berliner-relief', test: /\/src\/havel-terrain\/contours\.ts$/ },
            { name: 'stadtgrundrisse', test: /\/src\/city\/rhine\.json$/ },
            { name: 'stadtfassaden', test: /\/src\/city\/(?:fronts|occlusion)\.json$/ },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 1100,
  },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.{ts,mjs}', 'tools/**/*.test.ts'],
    maxWorkers: 2,
  },
})
