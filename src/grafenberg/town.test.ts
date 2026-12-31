import { Color, Group, MeshStandardMaterial, Mesh, Triangle, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { buildingGround } from './buildingGround'
import { field } from './site.fixture'
import { buildings } from './sites.json'
import { landscape } from './terrain'
import { district } from './town'

const step = async () => {}

it('matches both terrain triangles and the fans at changes of resolution', async () => {
  // A coarse cell joined to finer neighbours on all four sides.
  const patch = {
    ...field,
    width: 3,
    depth: 3,
    grid: { ...field.grid, x: 0, z: 0 },
    subdivisions: (i: number, j: number) => (i === 1 && j === 1 ? 2 : 4),
    ground: (x: number, z: number) => Math.sin(x) * Math.cos(z),
  }
  const surface = buildingGround(patch)
  const land = await landscape(patch, step)
  const mesh = land.root.children[0] as Mesh
  const {
    index,
    attributes: { position },
  } = mesh.geometry
  const triangle = new Triangle(),
    p = new Vector3()
  let error = 0
  for (let i = 0; i < index!.count; i += 3) {
    triangle.setFromAttributeAndIndices(position, index!.getX(i), index!.getX(i + 1), index!.getX(i + 2))
    triangle.getMidpoint(p)
    error = Math.max(error, Math.abs(p.y - surface(p.x, p.z)))
  }
  land.dispose()
  expect(error).toBeLessThan(0.00001)
})

async function houses(rows: number[][], ground = field.ground) {
  const site = ground === field.ground ? field : { ...field, ground, subdivisions: () => 8 }
  const road = { root: new Group(), asphalt: new MeshStandardMaterial() }
  const town = await district(site, step, { buildings: rows, streets: [] }, road)
  const walls = []
  const stone = new Color(0x9b9180)
  const surface = buildingGround(site)
  let exposed = 0
  for (const mesh of town.root.children) {
    if (!(mesh instanceof Mesh)) continue
    const { position, uv, color } = mesh.geometry.attributes
    if (mesh.name === 'Dächer') {
      for (let i = 0; i < position.count; i++) {
        if (Math.abs(color.getX(i) - stone.r) > 0.00001) continue
        const base = surface(position.getX(i), position.getZ(i))
        exposed = Math.max(exposed, position.getY(i) - base)
      }
    }
    if (mesh.name !== 'Fassaden') continue
    for (let i = 0; i < position.count; i += 6) {
      const x = position.getX(i),
        z = position.getZ(i)
      walls.push({
        x,
        z,
        dx: position.getX(i + 5) - x,
        dz: position.getZ(i + 5) - z,
        bottom: position.getY(i),
        top: position.getY(i + 1),
        v: uv.getY(i),
        end: uv.getY(i + 1),
        u: uv.getX(i),
        width: uv.getX(i + 5) - uv.getX(i),
      })
    }
  }
  town.dispose()
  for (const item of road.root.children) if (item instanceof Mesh) item.geometry.dispose()
  road.asphalt.dispose()
  expect(exposed).toBeGreaterThan(0)
  expect(exposed).toBeLessThan(0.19)
  return walls
}

const block = [64, 1, 0, 0, 120, 0, 120, 60, 0, 60]

it('keeps one level threshold and a continuous roof when the opposite wall is uphill', async () => {
  for (const row of [block, [64, 1, 0, 0, 0, 60, 120, 60, 120, 0]]) {
    const walls = await houses([row], (_, z) => Math.max(0, z) * 0.25)
    expect(walls.every((w) => Math.abs(w.top - 8.11) < 0.001)).toBe(true)
    const entries = walls.filter((w) => w.v === 0)
    expect(entries).toHaveLength(1)
    expect(entries[0].z).toBe(0)
    expect(entries[0].bottom).toBeCloseTo(0.03)
  }
})

it('rejects entrances above dips between equal corners and over steep approaches', async () => {
  const walls = await houses([block], (x, z) =>
    Math.min(0, x, 12 - x, z, 6 - z, -(Math.sin((Math.PI * x) / 12) ** 2)),
  )
  expect(walls.every((w) => w.v > 0)).toBe(true)
})

it('continues complete window rows down a steep bank without adding a basement entrance', async () => {
  const walls = await houses([[64, 0, 0, 0, 300, 0, 300, 60, 0, 60]], (x) => 0.24 * x)
  const front = walls.filter((w) => w.z === 0 && w.dz === 0)
  const upper = front.find((w) => w.dx === 30)!
  const lower = front.filter((w) => w.top === upper.bottom)
  expect(lower.length).toBeGreaterThan(0)
  expect(lower.every((w) => w.v > 0 && w.bottom >= 0.24 * (w.x + w.dx) - 0.15)).toBe(true)
})

it('grounds the door and gate atlas cells along the whole fallback route', async () => {
  const walls = await houses(buildings)
  const surface = buildingGround(field)
  let gap = 0,
    buried = 0,
    entrances = 0
  for (const w of walls) {
    if (w.v !== 0) continue
    entrances++
    // Only the first and fourth cells of the lowest row depict entrances.
    expect([0, 0.75]).toContain(w.u)
    expect(w.width).toBe(0.25)
    const steps = Math.ceil(Math.hypot(w.dx, w.dz) / 0.25)
    for (let i = 0; i <= steps; i++) {
      const x = w.x + (w.dx * i) / steps,
        z = w.z + (w.dz * i) / steps
      for (const ground of [field.ground, surface]) {
        const d = w.bottom - ground(x, z)
        gap = Math.max(gap, d)
        buried = Math.max(buried, -d)
      }
    }
  }
  expect(gap).toBeLessThan(0.16)
  expect(buried).toBeLessThan(0.04)
  expect(entrances).toBeGreaterThan(0)
  expect(entrances).toBeLessThanOrEqual(buildings.length)
  expect(walls.every((w) => w.top > w.bottom && w.end > w.v && w.end <= 1)).toBe(true)
})
