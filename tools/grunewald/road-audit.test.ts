import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { Matrix4, Texture, Vector3, type InstancedMesh } from 'three'
import { expect, it } from 'vitest'
import { Path, wrap, type XYZ } from '../../src/world/path'
import { model, species } from '../../src/grunewald/growth'
import { plan, type Section } from '../../src/grunewald/plan'
import { render } from '../../src/grunewald/render'

const filename = process.env.GRUNEWALD_ROUTE
const terrain = process.env.TERRAIN_DIR
type Route = { route: XYZ[]; sections: Section[]; spans: { from: number; to: number }[] }

// Use the integrated terrain and road profile if present. The forest itself
// has no dependency on either module. Omit external masks to test more trees.
it.skipIf(!terrain || !filename)(
  'prüft Ast- und Blattspitzen an der Fahrbahnkante auf beiden Geländevarianten',
  async () => {
    const load = (name: string) => import(/* @vite-ignore */ resolve(terrain!, name + '.ts'))
    const { sampler, decode } = await load('field')
    const { fitRoad, profile } = await load('road')
    const { fallback } = await load('fallback')
    const { refine } = await load('lod')
    const { route, sections, spans } = JSON.parse(readFileSync(filename!, 'utf8')) as Route
    const course = Object.assign(new Path(route), { geography: { spans } })
    const grid = { points: route, distances: course.distances, sections, spans }
    const models = species.map((_, i) => model(i))
    const pack = join(
      process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets'),
      'havel-terrain/grunewald-v1.bin',
    )
    for (const mode of ['dgm', 'base']) {
      const field =
        mode === 'base'
          ? fallback(grid)
          : await decode(
              new Response(readFileSync(pack)).body!.pipeThrough(new DecompressionStream('gzip')),
            )
      fitRoad(field, grid)
      refine(field)
      const trees = await plan(course, sections, sampler(field), [])
      const stage = render(trees, models, new Texture())
      const seen = new Set<string>()
      const v = new Vector3(),
        matrix = new Matrix4()
      let wood = Infinity,
        worst = Infinity,
        at = 0,
        tested = 0
      // Each course vertex is 3.6 m from its neighbours. Use a short window
      // of the unmodified course for exact projection, including the lap join.
      for (let k = 0; k < route.length; k += 2) {
        const focus = route[k]
        stage.update(focus.x, focus.z, 0)
        const first = wrap(k - 10, route.length)
        const path = new Path(
          Array.from({ length: 21 }, (_, i) => route[(first + i) % route.length]),
          false,
        )
        for (const mesh of stage.root.children as InstancedMesh[]) {
          if (!mesh.visible || mesh.name.endsWith('far')) continue
          const { position, detail } = mesh.geometry.attributes
          for (let j = 0; j < mesh.count; j++) {
            mesh.getMatrixAt(j, matrix)
            const e = matrix.elements,
              x = e[12],
              z = e[14],
              y = e[13]
            if (Math.hypot(x - focus.x, z - focus.z) > 17) continue
            const key = mesh.name + x + ':' + z
            if (seen.has(key)) continue
            seen.add(key)
            const mix = x * 0.271 + z * 0.592
            const seed = mix - Math.floor(mix)
            for (let i = 0; i < position.count; i++) {
              const h = position.getY(i)
              if (y + h * e[5] > focus.y + 5) continue
              // Match the static bend in material.ts and reserve the maximum
              // combined horizontal excursion of both gusts and leaf flutter.
              v.fromBufferAttribute(position, i)
              v.x +=
                (seed - 0.5) * Math.max(0, h - 0.22) * 0.14 +
                h * Math.sin(h * 6.28 + seed * 6.28) * (detail.getZ(i) > 1 ? 0.087 : 0.032)
              v.applyMatrix4(matrix)
              const { separation, distance } = path.project(v)
              if (separation > 7.5) continue
              const station = wrap(course.distances[first] + distance, course.length)
              const p = course.at(station)
              const above = v.y - p.y
              if (above < -0.05 || above > 3.15) continue
              const right = (v.z - p.z) * p.dx - (v.x - p.x) * p.dz > 0
              const width = profile(sections, course.length, station)[right ? 'right' : 'left']
              const gust =
                (Math.max(0, detail.getX(i)) * (0.0037 * 1.42 + 0.001) * (e[0] ** 2 + e[2] ** 2)) / e[5]
              const margin = separation - width - gust
              tested++
              if (detail.getX(i) < 0) wood = Math.min(wood, margin)
              if (margin < worst) {
                worst = margin
                at = station
              }
            }
          }
        }
      }
      stage.dispose()
      console.log(mode, { trees: trees.length, tested, wood, worst, at })
      expect(tested).toBeGreaterThan(100000)
      expect(worst, `Fahrbahnkante bei ${at} m (${mode})`).toBeGreaterThan(0)
    }
  },
  120000,
)
