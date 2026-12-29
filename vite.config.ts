import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  cacheDir: process.env.VITEST ? 'node_modules/.vite-vitest' : 'node_modules/.vite',
  plugins: [react()],
  define: {
    // The survey and unit tests supply their own buildings through fetch.
    'import.meta.env.STROM_SIMPLE_PADERBORN':
      !process.env.VITEST && !existsSync(new URL('./public/paderborn/stadt.bin', import.meta.url)),
    'import.meta.env.STROM_PADERBORN_PREVIEWS': ['day', 'sunset', 'dusk'].every((light) =>
      ['jpg', 'mp4', 'webp'].every((ext) =>
        existsSync(new URL(`./public/scenes/haxterberg-${light}.${ext}`, import.meta.url)),
      ),
    ),
  },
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
            { name: 'paderborn-relief', test: /\/src\/paderborn\/relief\.json$/ },
            { name: 'paderborn-umgebung', test: /\/src\/paderborn\/(buildings|trees|streets)\.json$/ },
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
