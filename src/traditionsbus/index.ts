import { DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh } from 'three'
import { cabin } from './cabin'
import { contactShadow } from './contact'
import { bus } from './dimensions'
import { finish, v } from './fabric'
import { coachMaterial, glassMaterial } from './finishes'
import { printSigns } from './lettering'
import { leaf, poseLeaf, poseWheel, wheel } from './running'
import { shell } from './shell'
import { front, node } from './surface'

export { bus as traditionsbusDimensions } from './dimensions'

export interface Traditionsbus {
  root: Group
  /** Metres travelled forwards, night lighting, and the front door from 0 to 1. */
  update(travelM: number, dusk: boolean, open?: number): void
  dispose(): void
}

/** Büssing DE double-decker as line 218 towards Pfaueninsel. Local -Z is
 * forwards. The caller owns the position, heading and visibility of the root. */
export function createTraditionsbus(): Traditionsbus {
  const root = new Group()
  root.name = 'Traditionsbus · 218 Pfaueninsel'
  const dusk = { value: 0 }
  const signs = printSigns()
  const coach = coachMaterial(dusk, signs),
    glazing = glassMaterial(dusk)

  const { body, panes } = shell()
  cabin(body)
  // Two soft discs share the glass draw. They disappear in daylight.
  for (const side of [-1, 1]) {
    const c = node(front, side * 0.92, 0.88, 0.085).p,
      r = 0.42
    panes.face(
      [
        v(c.x + r, c.y - r, c.z),
        v(c.x - r, c.y - r, c.z),
        v(c.x - r, c.y + r, c.z),
        v(c.x + r, c.y + r, c.z),
      ],
      [0xffffff, finish.halo],
      1,
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    )
  }
  const contact = contactShadow()
  const shellMesh = new Mesh(body.geometry(), coach)
  shellMesh.name = 'Traditionsbus · Karosserie'
  const glass = new Mesh(panes.geometry(), glazing)
  glass.name = 'Traditionsbus · Fenster'
  const wheels = new InstancedMesh(wheel().geometry(), coach, 4)
  wheels.name = 'Traditionsbus · Räder'
  const { g, panes: leafPanes } = leaf()
  const doors = new InstancedMesh(g.geometry(), coach, 8)
  doors.name = 'Traditionsbus · Falttüren'
  const doorGlass = new InstancedMesh(leafPanes.geometry(), glazing, 8)
  doorGlass.name = 'Traditionsbus · Türfenster'
  // Both door layers follow one matrix buffer.
  doorGlass.instanceMatrix = doors.instanceMatrix
  for (const mesh of [wheels, doors]) mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  for (const mesh of [shellMesh, wheels, doors]) mesh.receiveShadow = true
  root.add(contact, shellMesh, wheels, doors, glass, doorGlass)

  const pose = new Matrix4()
  const girth = 2 * Math.PI * bus.tyreRadius
  let turned: number | undefined, opened: number | undefined
  function update(travelM: number, night: boolean, open = 0) {
    dusk.value = Number(night)
    // Whole turns are discarded before the trigonometry loses precision.
    const angle = ((travelM % girth) / girth) * 2 * Math.PI
    if (angle !== turned) {
      turned = angle
      for (let i = 0; i < 4; i++) wheels.setMatrixAt(i, poseWheel(pose, i, angle))
      wheels.instanceMatrix.needsUpdate = true
    }
    const amount = Math.max(0, Math.min(1, open))
    if (amount !== opened) {
      opened = amount
      for (let i = 0; i < 4; i++) doors.setMatrixAt(i, poseLeaf(pose, 'frontDoor', i, amount))
      for (let i = 0; i < 4; i++) doors.setMatrixAt(i + 4, poseLeaf(pose, 'middleDoor', i, 0))
      doors.instanceMatrix.needsUpdate = true
    }
  }
  update(0, false)
  for (const mesh of [wheels, doors, doorGlass]) mesh.computeBoundingSphere()

  let disposed = false
  return {
    root,
    update,
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      for (const mesh of [contact, shellMesh, glass, wheels, doors, doorGlass]) mesh.geometry.dispose()
      for (const mesh of [wheels, doors, doorGlass]) mesh.dispose()
      for (const material of [coach, glazing, contact.material]) material.dispose()
      signs.dispose()
    },
  }
}
