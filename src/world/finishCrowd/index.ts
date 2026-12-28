import { BufferAttribute, BufferGeometry, DataTexture, Group } from 'three'
import { footing } from '../../havelmenschen/footing'
import { completePortraits, type Face } from '../../portraits'
import { makeAtlas } from '../../promenade-people/atlas'
import { createFigureBatches } from '../../promenade-people/batches'
import { tailor, type Detail } from '../../promenade-people/model'
import type { Motion } from '../../promenade-people/motion'
import { contacts } from '../../supporters/contact'
import type { Circuit } from '../course'
import type { Stage } from '../renderer'
import { crew, outfit } from './crew'
import { createPose } from './pose'
import { along, gather, prepareSites, type Ground, type Spot } from './sites'

export type { Spot } from './sites'

/** Distances in metres to the rider. A stronger graphics level can raise them. */
export const range = {
  /** Everyone appears here. Stop moving the target once the rider is closer. */
  people: 168,
  /** Hands with fingers, props of the clothing and a shadow of their own. */
  medium: 42,
  /** Portraits and tailored clothing. */
  near: 17,
  /** Soft shade below the shoes. */
  contact: 28,
  /** How long the audience stays behind the rider, for the wide camera and the replay. */
  behind: 60,
} as const
/** Density of the finest level: this many people wear a portrait at the same time. */
export const portraits = 6

/** Smaller shifts of the target are not visible and leave everyone in place. */
const still = 0.02

export interface FinishCrowd extends Stage {
  /** Prepare a timed finish without inventing a position. */
  prepare(): void
  /**
   * Gathers the people beside a position in metres of `Motion.distanceM`, which counts on over several laps.
   * `null` sends them away. Returns the places, which are empty where the survey found no safe room.
   */
  place(metres: number | null): readonly Spot[]
  readonly spots: readonly Spot[]
}

type Actor = Spot & { state: Motion; distance: number }
const nobody: readonly Spot[] = []

/** Attributes as the finished clothes have them, so that the shaders can be compiled with the world. */
function placeholder() {
  const geometry = new BufferGeometry()
  for (const [name, size] of [
    ['position', 3],
    ['color', 3],
    ['figureJoints', 4],
    ['uv', 2],
    ['normal', 3],
  ] as const)
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(3 * size), size))
  return geometry
}

/** A small audience beside the finish. The first finish takes its clothes from the other people of the world. */
export function createFinishCrowd(course: Circuit, ground: Ground, faces?: Face[]): FinishCrowd {
  const root = new Group()
  root.name = 'Zielpublikum'
  root.visible = false
  const pages = completePortraits(faces)
  const models = (
    [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
      [1, 0],
      [0, 0],
    ] as [Detail, number][]
  ).map(([detail, style]) => ({
    detail,
    style,
    geometry: placeholder(),
    name: `Zielpublikum · LOD${2 - detail}.${style}`,
    casts: detail > 0,
    portrait: !!pages && detail === 2,
  }))
  const cloth = new DataTexture(new Uint8Array(4).fill(255), 1, 1)
  // The materials exist from the start, because the lamps and the shader compiler visit them only once.
  const batches = createFigureBatches(models, crew.length, cloth, 1.5, true, pages, portraits)
  for (const [i, head] of batches.portraits.entries()) head.name = `Zielpublikum · Porträt ${i + 1}`
  let level: number | undefined
  const feet = footing((x, z) => level ?? ground(x, z))
  const shade = contacts(feet.floor, crew.length)
  shade.mesh.name = 'Zielpublikum · Bodenkontakt'
  shade.mesh.visible = false
  root.add(...batches.meshes, shade.mesh)
  const pose = createPose()
  const looks = crew.map((_, i) => outfit(i))

  let ready = false,
    disposed = false
  let at: number | null = null
  let spots = nobody
  let actors: Actor[] = []
  const visible: Actor[] = []

  function cut() {
    if (ready) return
    ready = true
    // Placeholders that reached the graphics card would stay there after the exchange.
    release()
    for (const { geometry, detail, style, portrait } of models) tailor(detail, style, portrait, geometry)
    makeAtlas(cloth)
  }
  /** Frees the graphics memory. The arrays stay, so another finish does not need the tailor again. */
  function release() {
    for (const { geometry } of models) geometry.dispose()
    cloth.dispose()
  }
  function clear() {
    if (!root.visible) return
    root.visible = false
    batches.reset()
    batches.finish()
    shade.finish()
  }

  return {
    root,
    prepare() {
      if (disposed || ready) return
      prepareSites(course)
      cut()
    },
    get spots() {
      return spots
    },
    place(metres) {
      if (disposed) return nobody
      if (metres === null || !Number.isFinite(metres)) {
        if (at !== null) release()
        at = null
        spots = nobody
        actors = []
        clear()
      } else if (at === null || Math.abs(at - metres) > still) {
        at = metres
        spots = gather(course, metres, ground)
        if (spots.length) cut()
        else clear()
        actors = spots.map((spot) => {
          const { x, y, z, heading } = spot
          const state = { x, y, z, heading, distance: 0, speedFraction: 0, slope: 0, turn: 0 }
          return { ...spot, state, distance: 0 }
        })
      }
      return spots
    },
    update(x, z, time, distanceM) {
      if (at === null || !actors.length) return
      let nearest = Infinity
      for (const actor of actors) {
        actor.distance = Math.hypot(actor.x - x, actor.z - z)
        nearest = Math.min(nearest, actor.distance)
      }
      // The same place passes by on every lap, and on the dike once in each direction.
      const ahead = distanceM === undefined ? nearest : at - distanceM
      if (nearest > range.people || ahead > range.people + along || ahead < -range.behind) return clear()
      visible.length = 0
      let close = 0
      for (const actor of actors) {
        if (actor.distance > range.people) continue
        visible.push(actor)
        if (actor.distance < range.near) close++
      }
      if (close > portraits) visible.sort((a, b) => a.distance - b.distance)
      batches.reset()
      close = 0
      for (const [row, actor] of visible.entries()) {
        const { member, state, distance, heading, paved } = actor
        const look = looks[member]
        const dx = x - actor.x,
          dz = z - actor.z
        const c = Math.cos(heading),
          s = Math.sin(heading)
        const gaze = Math.atan2(s * dz - c * dx, -s * dx - c * dz)
        const joints = pose(member, look, state, time, gaze, ahead)
        if (distance < range.contact) {
          level = paved ? actor.y : undefined
          feet.place(state, look, joints, time)
          shade.add(state, look, joints, distance ** 2)
        }
        const model =
          distance < range.near && close < portraits ? look.style : distance < range.medium ? 4 : 5
        if (model < 4) close++
        batches.add(row, model, state, look, joints, time, crew[member].face)
      }
      batches.finish()
      shade.finish()
      root.visible = true
    },
    dispose() {
      if (disposed) return
      disposed = true
      at = null
      spots = nobody
      actors = []
      root.removeFromParent()
      root.clear()
      batches.dispose()
      shade.dispose()
    },
  }
}
