import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

function previews(route: string) {
  return ['day', 'sunset', 'dusk'].every((light) =>
    ['jpg', 'mp4', 'webp'].every((ext) =>
      existsSync(new URL(`./public/scenes/${route}-${light}.${ext}`, import.meta.url)),
    ),
  )
}

export default defineConfig({
  cacheDir: process.env.VITEST ? 'node_modules/.vite-vitest' : 'node_modules/.vite',
  plugins: [react()],
  define: {
    'import.meta.env.STROM_PADERBORN_PREVIEWS': previews('haxterberg'),
    'import.meta.env.STROM_SEENTOUR_PREVIEWS': previews('seentour'),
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
            { name: 'seentour-relief', test: /\/src\/paderborn\/lake-relief\.json$/ },
            { name: 'seentour-umgebung', test: /\/src\/paderborn\/lake-sites\.json$/ },
            { name: 'paderborn-relief', test: /\/src\/paderborn\/relief\.json$/ },
            { name: 'paderborn-umgebung', test: /\/src\/paderborn\/sites\.json$/ },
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
