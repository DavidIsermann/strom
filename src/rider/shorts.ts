import { CatmullRomCurve3 } from 'three'
import type { Vector3 } from 'three'
import { mix, section, smooth, tau, tint, v } from './geometry'
import type { Surface, Ring } from './geometry'
import type { RiderStyle } from './index'
import { bib, ink, lean } from './kit'

// Each half starts along the waistband and the centre seam over the chamois.
// The following closed cross-sections round the hip into a flexed thigh.
// Millimetres in the pelvis frame, beginning on the outer hip.
const pattern = [
  [
    [141,83,-91],[123,119,-67],[74,143,-45],[0,152,-38],
    [0,57,127],[0,-46,109],[0,-89,24],[0,-83,-59],
    [0,-52,-114],[0,6,-148],[74,13,-142],[123,45,-121],
  ],
  [
    [159,52,-46],[140,97,5],[101,120,40],[48,121,68],
    [30,45,133],[22,-51,116],[17,-95,20],[13,-90,-63],
    [20,-59,-136],[38,-7,-150],[88,0,-141],[143,14,-109],
  ],
  [
    [166,23,-12],[150,58,50],[121,79,98],[77,76,122],
    [52,17,138],[44,-67,105],[33,-103,-7],[23,-95,-76],
    [32,-57,-142],[54,-9,-157],[106,6,-140],[151,9,-92],
  ],
  [
    [170,-10,-14],[154,-2,67],[124,8,121],[90,4,139],
    [68,-45,123],[64,-85,79],[44,-105,-21],[25,-99,-86],
    [36,-52,-148],[70,0,-161],[120,4,-138],[157,-9,-81],
  ],
  [
    [171,-39,-53],[158,-57,19],[128,-62,73],[91,-60,115],
    [65,-82,84],[55,-103,26],[28,-108,-45],[20,-96,-95],
    [33,-43,-152],[79,7,-164],[132,2,-143],[157,-16,-101],
  ],
]

export function shorts(surface: Surface, side: number, scale: number, origin: Vector3, thigh: Ring[],
  color?: string, athlete?: RiderStyle['athlete']) {
  const base = color ?? bib
  const insert = color ? tint(color,.63) : ink
  const gripper = color ? tint(color,.29) : 0x12141d
  const thread = color ? tint(color,.37) : 0x151721
  const count = 36
  const sections = pattern.map((row,i) => new CatmullRomCurve3(row.map(([x,y,z]) => {
    if (athlete === 'woman') {
      // Take in the waist under the jersey and drop the front crease below
      // its gripper. The top edge is fixed to the pelvis throughout the stroke.
      const waist = smooth((Math.cos(lean)*y + Math.sin(lean)*z - 46)/57)
      x *= 1 - .068*waist
      if (i > 0) z += 25*waist
      // Round the rear panel over the outer hip, leaving the chamois and inseam fixed.
      const fullness = smooth((z-12)/80) * smooth(x/70) * smooth((y+85)/75)
      x += 6 * fullness
      z += 13 * fullness
      y += 5 * fullness
    }
    return v(x*scale*side,y,z).multiplyScalar(.001).add(origin)
  }),true))
  const meridians = Array.from({length:count},(_,i) => {
    const a = i*tau/count
    const u = (side===1 ? i/count : 1.5-i/count)%1
    const path = sections.map((ring,j) => {
      const p = ring.getPoint(u)
      if (j===0 && u>=.25 && u<=.75) p.x=0
      return p
    })
    path.push(thigh[0](a),thigh[1](a))
    // Ease the front insert over the inguinal fold, including with the
    // thigh at the top of its stroke. Keep the waistband and crotch fixed.
    const blend = .64*smooth((-Math.sin(a)-.25)/.72)
    return new CatmullRomCurve3(path.map((p,j) =>
      j>0 && j<5 ? mix(p,mix(path[j-1],path[j+1],.5),blend) : p))
  })
  const weight = [0,.043,.15,.317,.598,.93]
  const transition = Array.from({length:15},(_,j) => {
    const row = Math.floor(j/3)
    const w = weight[row] + (weight[row+1]-weight[row])*(j%3)/3
    return (a: number) => {
      surface.skin(0,1,w)
      return meridians[(Math.round(a*count/tau)+count)%count].getPoint(j/18)
    }
  })
  const panels = [...transition,...thigh]
  surface.loft(panels,(a,j) => {
    const outside = Math.cos(a)*side
    if (j>=panels.length-5) return j>=panels.length-2 ? gripper : tint(insert,j===panels.length-5 ? .68 : .89)
    const seam = .79-.29*Math.min(1,j/13)
    const shade = outside<-.63 ? .68 : 1
    return tint(outside>seam ? insert : base,shade*(j<2 ? .78 : 1))
  },count,false)

  // A low raised join down the chamois. Both halves share the centre
  // meridian and its rigid pelvic weight.
  if (side===1) {
    surface.skin(0,1,0)
    const center = Array.from({length:7},(_,i) => panels[0]((9+i)*tau/count))
    surface.tube(center,.0014,thread,6)
  }

  // Flatlock piping follows the same skin weights as the fabric. Calculating
  // its local frame on the panel keeps it flush even as the knee comes up.
  for (const sign of [-1,1]) {
    const a = (side===1 ? 0 : Math.PI)+sign*side*Math.PI/3
    const points = panels.map(ring=>ring(a))
    const seams = panels.slice(1,-5).map((ring,i) => {
      const along = points[i+2].clone().sub(points[i]).normalize()
      const across = ring(a+tau/count).sub(ring(a-tau/count))
      const normal = across.cross(along).normalize()
      const tangent = along.cross(normal)
      const center = points[i+1].clone().addScaledVector(normal,.0004)
      const edge = section(center,normal.multiplyScalar(.0009),tangent.multiplyScalar(.0018))
      return (angle: number) => {
        ring(a)
        return edge(angle)
      }
    })
    surface.loft(seams,angle=>tint(thread,1.3+.46*Math.cos(angle)),6,false)
  }
}
