import { describe, expect, it } from 'vitest'
import { fanSpots } from '../messe'
import * as geography from '../long-course'
import { readSites } from '../nordgruen/plan'
import trees from '../nordgruen/sites.csv?raw'
import { createMotion, groupSpeeds } from '../promenade-people/motion'
import { dress } from '../promenade-people/wardrobe'
import { horizontal, offset, Path, type XYZ } from '../world/path'
import { layout } from './layout'

const { road, people, benches } = layout(geography, () => 4)
const paths = people.map((p) => (p.path ? new Path([p, ...p.path], false) : undefined))

const samples = people.map((p, i) => paths[i]?.sections(0.9) ?? [p])

describe('Golzheim – Uerdingen on foot', () => {
  it('reserves the riding lines in both directions, including cyclists and the side camera', () => {
    // Opposing traffic hugs the left side on single dikes (1.12 m plus
    // stagger), or rides 0.62 m right of the other line on the shared road.
    let nearest = Infinity
    let camera = Infinity
    let bikes = Infinity
    for (const q of samples.flat()) {
      const { distance, separation } = road.project(q)
      nearest = Math.min(nearest, separation)
      const p = road.at(distance)
      const lateral = (q.z - p.z) * p.dx - (q.x - p.x) * p.dz
      const shared = geography.shared.some(({ from, to }) => from <= distance && distance <= to)
      const traffic = shared ? 0.62 : -1.12
      bikes = Math.min(bikes, Math.abs(lateral - traffic) - 0.09)
      if (lateral < 0) camera = Math.min(camera, -lateral - 2.8)
    }
    expect(nearest).toBeGreaterThan(2.2)
    expect(bikes).toBeGreaterThan(1.5)
    expect(camera).toBeGreaterThan(1.2)
  })

  it('avoids tree trunks, shrubs, the fan sites and the Wittlaer 759 marker', () => {
    const sites = readSites(trees)
    expect(sites.length).toBeGreaterThan(3000)
    const points = samples.flat()
    let treeGap = Infinity
    for (const tree of sites) {
      for (const q of points) {
        if (Math.abs(q.z - tree.z) > 8) continue
        treeGap = Math.min(
          treeGap,
          Math.hypot(q.x - tree.x, q.z - tree.z) - (tree.kind === 'bush' ? 2 : 0.6),
        )
      }
    }
    expect(treeGap).toBeGreaterThan(1)
    for (const site of [...fanSpots, road.at(24526)]) {
      const distance = Math.min(...points.map((q) => Math.hypot(q.x - site.x, q.z - site.z)))
      expect(distance).toBeGreaterThan(160)
    }
  })

  it('keeps walkers together through reversals and separates neighbouring paths', () => {
    const speeds = groupSpeeds(
      people,
      people.map((p, i) => dress(p, i).speed),
    )
    const sample = people.map((p, i) => createMotion(p, speeds[i]))
    let pairs = 0
    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      for (let j = 0; j < i; j++) {
        const q = people[j]
        if (p.path && q.path && horizontal(p, q) < 1.8) {
          pairs++
          for (const t of [0, 0.18, 19, 57, 134, 2841, 15000]) {
            const a = sample[i](t),
              b = sample[j](t)
            expect(horizontal(a, b)).toBeCloseTo(horizontal(p, q), 5)
            expect(a.heading).toBeCloseTo(b.heading, 5)
          }
        }
        // No intersections, even if an actor changes speed or reverses.
        const first = paths[i],
          second = paths[j]
        if (horizontal(p, q) > (first?.length ?? 0) + (second?.length ?? 0) + 2) continue
        const gap = Math.min(...samples[i].map((a) => second?.project(a).separation ?? horizontal(a, q)))
        expect(gap).toBeGreaterThan(p.action === 'sit' ? 0.85 : 0.94)
      }
    }
    expect(pairs).toBeGreaterThanOrEqual(7)
  })

  it('faces the Rhine from the benches and looks at the palace from the opposite verge', () => {
    const bank = new Path(geography.eastBank, false)
    const looks = (p: XYZ & { heading: number }, q: XYZ) =>
      ((p.x - q.x) * Math.sin(p.heading) + (p.z - q.z) * Math.cos(p.heading)) / horizontal(p, q)
    for (const b of benches) {
      const shore = bank.position(bank.project(b).distance)
      expect(looks(b, shore)).toBeGreaterThan(0.85)
    }
    const palace = geography.landmarks.find((p) => p.name === 'Kaiserpfalz')!.point
    const visitors = people.filter((p) => horizontal(p, road.at(28323)) < 5)
    expect(visitors).toHaveLength(2)
    for (const p of visitors) expect(looks(p, palace)).toBeGreaterThan(0.56)
    const pier = offset(road.at(28086.27), 3.88)
    const waiting = people.find((p) => horizontal(p, pier) < 1.6)!
    expect(looks(waiting, pier)).toBeGreaterThan(0.95)
  })
})
