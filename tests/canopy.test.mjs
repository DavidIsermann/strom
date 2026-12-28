import { describe, expect, it, vi } from 'vitest'
import { compareCanopy, comparePasses } from '../tools/rides/canopy-comparison.mjs'
import { canopyPlugin } from '../tools/rides/canopy-plugin.mjs'

describe('canopy difference maps', () => {
  it('only counts the green channel and distinguishes strict thresholds in both directions', () => {
    const before = Uint8ClampedArray.from([0, 5, 0, 50, 0, 180, 0, 200, 0, 50, 0, 255, 0, 255, 0, 255])
    const after = Uint8ClampedArray.from([
      255, 15, 255, 0, 0, 169, 0, 200, 0, 110, 0, 255, 0, 194, 0, 255,
    ])
    const expected = { changed: 3, large: 1, mean: 142 / 4, block: 142 / 1024, x: 0, y: 0 }
    expect(compareCanopy(before, after, 2, 2)).toEqual(expected)
    expect(compareCanopy(after, before, 2, 2)).toEqual(expected)
  })

  it('locates the hottest 32 px tile even on the last row and column', () => {
    const before = new Uint8Array(65 * 33 * 4)
    const after = before.slice()
    after[1] = 100
    after[after.length - 3] = 230
    expect(compareCanopy(before, after, 65, 33)).toMatchObject({
      changed: 2,
      large: 2,
      x: 64,
      y: 32,
      block: 230 / 1024,
    })
    expect(compareCanopy(before, before, 65, 33)).toEqual({
      changed: 0,
      large: 0,
      x: 0,
      y: 0,
      block: 0,
      mean: 0,
    })
  })

  it('rejects incomplete or empty crops instead of hiding a missing readback', () => {
    expect(() => compareCanopy([], [], 0, 0)).toThrow('RGBA')
    expect(() => compareCanopy(new Uint8Array(4), new Uint8Array(3), 1, 1)).toThrow('RGBA')
  })
})

describe('two passes at a fixed camera pose', () => {
  it('changes only the tree position for the second draw, retaining wind and station', () => {
    const log = []
    const probe = comparePasses(() => log.length)
    const stage = (name) =>
      probe.trees({
        root: { name },
        update(...args) {
          log.push([this.root.name, ...args])
        },
      })
    const grove = stage('port'),
      trees = stage('river')
    const film = probe.film({
      draw(...args) {
        log.push(['draw', ...args])
      },
    })
    const draw = () => {
      grove.update(52, 13, 71, 408)
      trees.update(52, 13, 71, 408)
      film.draw('camera', 2)
    }
    const pair = probe.sample({ x: 51, z: 12 }, draw)
    expect(probe.groups).toEqual(['port', 'river'])
    expect(pair).toEqual([3, 6])
    expect(log).toEqual([
      ['port', 51, 12, 71, 408],
      ['river', 51, 12, 71, 408],
      ['draw', 'camera', 2],
      ['port', 52, 13, 71, 408],
      ['river', 52, 13, 71, 408],
      ['draw', 'camera', 2],
    ])
    draw()
    expect(log).toHaveLength(9)
  })

  it('fails closed without both draws and clears pending updates after an interrupted frame', () => {
    const update = vi.fn()
    const probe = comparePasses(() => 0)
    const scene = probe.trees({ root: { name: 'wood' }, update })
    const film = probe.film({ draw() {} })
    const start = { x: 1, z: 2 }
    expect(() => probe.sample(start, () => scene.update(3, 4, 0, 0))).toThrow('graded scene')
    expect(() => probe.sample(start, () => film.draw())).toThrow('advancing trees')
    expect(() => probe.sample(start, () => probe.sample(start, () => {}))).toThrow('another sample')
    expect(
      probe.sample(start, () => {
        scene.update(5, 6, 0, 0)
        film.draw()
      }),
    ).toEqual([0, 0])
    expect(update.mock.calls).toEqual([
      [1, 2, 0, 0],
      [1, 2, 0, 0],
      [5, 6, 0, 0],
    ])
  })

  it('instruments only the requested factories in the private Vite build', () => {
    expect(canopyPlugin.transform('nothing', '/src/ride/index.ts')).toBeUndefined()
    expect(
      canopyPlugin.transform('export function createTrees() {}', '/workspace/src/trees/index.ts?x'),
    ).toContain('stromCanopy.trees(')
    expect(
      canopyPlugin.transform('export function createFilm() {}', '/workspace/src/world/film/index.ts'),
    ).toContain('stromCanopy.film(')
    expect(() => canopyPlugin.transform('bad', '/src/trees/index.ts')).toThrow('createTrees')
  })
})
