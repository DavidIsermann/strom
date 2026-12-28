import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { circuits } from '../../world/course'
import { disposeGroup } from '../../world/geometry'
import { clamp } from '../../world/path'
import { stations } from '../profile'
import { lowerWalk, pavingGeometry } from './index'
import { aggregate } from './aggregate'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Unteres Rheinwerft', () => {
  it('does not project the downtown promenade onto the shared northern dike', () => {
    const geo = pavingGeometry(stations(circuits.long))
    expect(geo.getIndex()?.count).toBe(0)
    geo.dispose()
  })

  for (const route of [circuits.city, circuits.north]) {
    it('joins the panels and preserves signed metres across the lap on ' + route.id, () => {
      const profile = stations(route)
      const geo = pavingGeometry(profile)
      const { position, uv, quay } = geo.attributes
      const indices = geo.index!.array
      const open = new Set<string>()
      const coordinates = new Map<string, string>()
      const p = (i: number) => [position.getX(i), position.getY(i), position.getZ(i)].join(',')
      for (let i = 0; i < position.count; i++) {
        const key = p(i)
        const st = [uv.getX(i), uv.getY(i)].join(',')
        if (coordinates.has(key) && coordinates.get(key) !== st)
          throw new Error('UV discontinuity at ' + key)
        coordinates.set(key, st)
      }
      for (let j = 0; j < indices.length; j += 3) {
        for (let k = 0; k < 3; k++) {
          const a = indices[j + k],
            b = indices[j + ((k + 1) % 3)]
          if (open.delete(p(b) + '/' + p(a))) continue
          open.add(p(a) + '/' + p(b))
        }
      }
      // Two long boundaries and three short spans at either end.
      expect(open.size).toBe(2 * (profile.last - profile.first) + 6)
      const start = -profile.first * 8
      expect(uv.getY(start - 8)).toBeCloseTo(-4, 1)
      expect(uv.getY(start)).toBe(0)
      expect(uv.getY(start + 8)).toBeCloseTo(4, 1)
      // The first fitting crosses a panel boundary. Its origin must be
      // identical on both panels, including in the weathered surround.
      expect(quay.getW(start + 5)).toBeCloseTo(-0.5, 2)
      expect(quay.getW(start + 5)).toBe(quay.getW(start + 9))
      expect(quay.getZ(start + 5)).toBe(quay.getZ(start + 9))
      geo.dispose()
    })
  }

  it('wraps the slope calculation on both axes before mip filtering', () => {
    const { bed, rock } = aggregate()
    const { width: w, height: h } = rock.image
    const data = rock.image.data!
    const channel = (x: number, y: number, n: number) => data[4 * (w * y + x) + n]
    for (const x of [0, 13, w - 1]) {
      expect(channel(x, 0, 3)).toBe(clamp(128 + channel(x, h - 1, 0) - channel(x, 1, 0), 0, 255))
    }
    for (const y of [0, 47, h - 1]) {
      expect(channel(0, y, 2)).toBe(clamp(128 + channel(w - 1, y, 0) - channel(1, y, 0), 0, 255))
    }
    expect(rock.wrapS).toBe(THREE.RepeatWrapping)
    expect(rock.wrapT).toBe(THREE.RepeatWrapping)
    expect(rock.generateMipmaps).toBe(true)
    expect(rock.minFilter).toBe(THREE.LinearMipmapLinearFilter)
    rock.dispose()
    bed.dispose()
  })

  it('uses one shadow receiver, needs no downloads and releases all three maps', () => {
    const context = new Proxy({}, { get: () => () => {} })
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
    const load = vi.spyOn(THREE.TextureLoader.prototype, 'load')
    const release = vi.spyOn(THREE.Texture.prototype, 'dispose')
    const root = new THREE.Group()
    const floor = lowerWalk(stations(circuits.city))
    root.add(floor)
    expect(floor.receiveShadow).toBe(true)
    expect(floor.geometry.index!.count / 3).toBeLessThan(2100)
    expect(load).not.toHaveBeenCalled()
    disposeGroup(root)
    expect(release).toHaveBeenCalledTimes(3)
    const maps = new Set(release.mock.contexts)
    expect(maps.size).toBe(3)
    for (const map of maps) {
      if (!(map instanceof THREE.CanvasTexture || map instanceof THREE.DataTexture))
        throw new Error('Unexpected texture type')
      expect(map.image.width * map.image.height).toBeLessThanOrEqual(512 * 512)
    }
  })
})
