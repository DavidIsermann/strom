import { Group } from 'three'
import { lacquer, type Finishes } from './finishes'
import type { RiderStyle } from './index'
import { Surface, X, Y, mix, section, sides, tau, tint, v } from './geometry'

export const axle = v(0, .272, .095)
export const crankLength = .1725
export const pedalWidth = .101
export const tireRadius = .34
export const hood = (side: number) => v(side * .194, .947, -.547)
const black = 0x14161b, rubber = 0x23252b, carbon = 0x30333a, alloy = 0xa2a8b1
const rear = v(0, tireRadius, .502), front = v(0, tireRadius, -.502)
const seat = v(0, .787, .252), top = v(0, .828, -.36), bottom = v(0, .69, -.402)
// Actual lens centres, shared with the two small additive glows at twilight.
export const rearLens = v(0, .866, .319)
export const frontLens = v(0, .879, -.525)

function lights(parts: Surface, fittings: Surface) {
  // Soft loop on the aero post, angled saddle and two flush lenses. Build
  // into the existing finishes to keep the number of draws unchanged.
  parts.tube([v(0,.857,.274),v(0,.875,.279)],.0163,rubber,12,1.8,X,.65)
  parts.tube([v(0,.866,.292),v(0,.866,.303),v(0,.866,.314)],
    [.013,.014,.012],black,12,1.62,X,.58)
  fittings.tube([v(0,.866,.313),v(0,.866,.317),rearLens],
    [.0118,.011,.009],0xc01524,12,1.62,X,.69)
  parts.tube([v(0,.879,-.454),v(0,.879,-.478),v(0,.879,-.508),v(0,.879,-.523)],
    [.017,.019,.018,.02],carbon,12,.87,X,.65)
  fittings.tube([v(0,.879,-.52),frontLens],[.0178,.016],0xe8f5fb,12,.88,X,.68)
}

function wheel(parent: Group, back: boolean, aero: boolean, materials: Finishes) {
  const group = new Group()
  parent.add(group)
  group.position.copy(back ? rear : front)
  group.name = back ? 'Rear wheel' : 'Front wheel'
  const center = v()
  const rim = new Surface(),
    metal = new Surface(),
    tire = new Surface()
  const depth = aero ? 0.262 : 0.291
  const gap = aero ? 0.012 : 0.006
  // The unmarked slick is rotationally symmetric except for the loaded
  // contact patch. Keep that patch under the axle as the rim rotates.
  const casing = [
    [-0.011, 0.312],
    [-0.014, 0.317],
    [-0.0148, 0.322],
    [-0.0148, 0.323],
    [-0.0146, 0.327],
    [-0.013, 0.332],
    [-0.01, 0.336],
    [-0.006, 0.339],
    [0, tireRadius],
    [0.006, 0.339],
    [0.01, 0.336],
    [0.013, 0.332],
    [0.0146, 0.327],
    [0.0148, 0.323],
    [0.0148, 0.322],
    [0.014, 0.317],
    [0.011, 0.312],
  ]
  const rubberTones = [
    0x73492f, 0xb18a61, 0xaf8055, 0x211d1c, 0x29272a, 0x1e1f21, 0x262528, 0x27282b, 0x333337,
  ]
  tire.grid(
    128,
    casing.length,
    (a, j) => {
      const [x, r] = casing[j]
      const y = r * Math.cos(a),
        z = r * Math.sin(a)
      const compression = y < 0 ? 0.00048 * Math.max(0, 1 - (z / 0.046) ** 2) : 0
      return v(x, Math.max(-tireRadius, y - compression), z)
    },
    (_, j) => rubberTones[Math.min(j, casing.length - 1 - j)],
    true,
  )
  rim.lathe(
    center,
    [
      [-0.012, 0.314],
      [-0.014, 0.313],
      [-0.0145, 0.307],
      [-0.0135, depth + gap],
      [-0.009, depth + 0.003],
      [0, depth],
      [0.009, depth + 0.003],
      [0.0135, depth + gap],
      [0.0145, 0.307],
      [0.014, 0.313],
      [0.012, 0.314],
    ].reverse() as [number, number][],
    (_, j) => (j === 0 || j === 10 ? carbon : 0x1d2027),
    96,
  )
  // Low contrast, angled rim graphics also make wheel rotation legible.
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const a = (i * tau) / 3 + j * 0.065
        rim.grid(
          3,
          2,
          (u, k) => {
            const t = a + u * (0.054 - j * 0.01) + k * (aero ? 0.06 : 0.023)
            const r = k ? 0.306 : depth + gap
            return v(s * (0.0138 + 0.001 * k), r * Math.cos(t), r * Math.sin(t))
          },
          j === 0 ? 0x70747e : 0x434751,
          false,
          s > 0,
        )
      }
    }
  }
  const hub = back ? 0.066 : 0.047
  rim.line(v(-hub), v(hub), 0.013, black, 16)
  const count = aero ? 24 : 28
  for (const s of sides) {
    const flange = s > 0 && back ? 0.026 : s < 0 ? -0.026 : 0.036
    rim.line(v(flange - 0.003), v(flange + 0.003), 0.023, carbon, 20)
    metal.line(v(s * (hub - 0.01)), v(s * hub), 0.009, alloy, 12)
    for (let i = 0; i < count / 2; i++) {
      const t = (tau * (i * 2 + (s === 1 ? 1 : 0))) / count
      const a = t + (i % 2 ? 0.93 : -0.93)
      const end = v(0, depth * Math.cos(t), depth * Math.sin(t))
      const start = v(flange, 0.02 * Math.cos(a), 0.02 * Math.sin(a))
      rim.line(start, end, 0.00115, carbon, 5)
      metal.line(mix(start, end, 0.975), end, 0.0016, alloy, 5)
    }
  }
  rim.line(v(0, -depth), v(0, -depth + 0.022), 0.0025, black)
  metal.line(v(0, -depth + 0.022), v(0, -depth + 0.026), 0.0027, alloy)
  const rotorX = back ? -0.053 : -0.038
  rotor(metal, rotorX)
  const slick = tire.standard(group, 'Tyre and sidewalls', 0.79)
  rim.mesh(group, 'Carbon rim and spokes', materials.carbon)
  metal.standard(group, 'Rotor and hardware', 0.265, 0.67)
  return (rotation: number, steering: number) => {
    group.rotation.set(-rotation, back ? 0 : steering, 0, 'YXZ')
    slick.rotation.x = rotation
  }
}

// A 156 mm steel track, punched through both faces. Polar sectors share
// their boundary angles so the little windows read from either side.
function rotor(metal: Surface, x: number) {
  const count = 24,
    half = 0.00095
  const steel = 0xc3c7c7
  const radial = (r: number, t: number, side = 0) => v(x + side * half, r * Math.cos(t), r * Math.sin(t))
  metal.lathe(
    v(),
    [
      [x - half, 0.078],
      [x + half, 0.078],
    ],
    alloy,
    96,
  )
  metal.lathe(
    v(),
    [
      [x + half, 0.061],
      [x - half, 0.061],
    ],
    carbon,
    96,
  )
  for (let i = 0; i < count; i++) {
    const t = (tau * i) / count
    const hole = (a: number, s: number) =>
      radial(0.0695 + 0.003 * Math.cos(a), t + 0.061 * Math.sin(a), s)
    const edge = (a: number, s: number) => {
      const c = Math.cos(a),
        d = Math.sin(a)
      const scale = 1 / Math.max(Math.abs(c), Math.abs(d))
      return radial(0.0695 + 0.0085 * c * scale, t + (Math.PI / count) * d * scale, s)
    }
    for (const s of sides) {
      metal.grid(
        8,
        2,
        (a, j) => (j ? edge(a, s) : hole(a, s)),
        (_, j) => (j ? steel : alloy),
        true,
        s > 0,
      )
    }
    metal.grid(8, 2, (a, j) => hole(a, j ? 1 : -1), carbon, true, true)
    if (i % 4) continue
    const pin = radial(0.063, t + 0.45)
    metal.tube(
      [radial(0.014, t), radial(0.047, t + 0.28), pin],
      [0.002, 0.0016, 0.0017],
      carbon,
      8,
      4.2,
      X,
    )
    metal.line(
      pin.clone().addScaledVector(X, -0.002),
      pin.clone().addScaledVector(X, 0.002),
      0.0035,
      alloy,
      9,
    )
  }
}

function cockpit(parts: Surface, fittings: Surface, {bike, tape}: RiderStyle) {
  const overlap = tape ? tint(tape,.62) : black
  parts.tube([top, v(0,.866,-.349), v(0,.878,-.465)], [.027,.023,.022], black, 12, 1, X, .67)
  fittings.line(v(0,.855,-.354),v(0,.861,-.352),.025,carbon,16)
  for (const s of sides) {
    const p = (y: number, z: number, x = .194) => v(s*x, y, z)
    parts.tube([p(.878,-.465,0),p(.878,-.46,.12),p(.878,-.46,.16),p(.88,-.473,.185),p(.882,-.495)],
      [.015,.010,.011,.013,.014], black, 12, 1.65, Y, .8)
    const drop = [p(.88,-.485),p(.878,-.514),p(.86,-.544),p(.835,-.561),
      p(.808,-.566,.196),p(.781,-.555,.2),p(.765,-.533,.205),p(.759,-.498,.209),
      p(.754,-.456,.212),p(.749,-.412,.215)]
    parts.tube(drop,.0156,tape ?? rubber,12)
    for (let i = 1; i < drop.length; i++) {
      for (const t of [.22,.72]) {
        parts.line(mix(drop[i-1],drop[i],t),mix(drop[i-1],drop[i],t+.035),.01585,overlap,10)
      }
    }
    parts.line(p(.749,-.412,.215),p(.749,-.407,.215),.0154,bike,16)
    fittings.line(p(.749,-.407,.215),p(.749,-.406,.215),.011,carbon,14)
    parts.line(p(.749,-.406,.215),p(.749,-.405,.215),.004,black,6)
    parts.tube([p(.878,-.491),p(.894,-.529),p(.916,-.555),p(.951,-.577),p(.964,-.581),p(.969,-.584),p(.971,-.585)],
      [.016,.019,.02,.018,.014,.011,.007], black, 12, 1.32, X, .77)
    parts.tube([p(.929,-.575),p(.89,-.59),p(.865,-.601),p(.824,-.603),p(.798,-.597)],
      [.011,.011,.007,.006,.007], carbon, 8, .75, X, .7)
    fittings.line(p(.911,-.58,.18), p(.911,-.58,.208),.004,alloy)
  }
}

export const nozzleHeight = .214

function bottles(parent: Group, parts: Surface, {bike, bottle}: RiderStyle) {
  const bidon = new Surface()
  const axis = bottom.clone().sub(axle).normalize()
  const base = axle.clone().addScaledVector(axis, .29).addScaledVector(X.clone().cross(axis), .098)
  for (const down of [true,false]) {
    const dir = down ? axis : seat.clone().sub(axle).normalize()
    const out = X.clone().cross(dir).multiplyScalar(down ? 1 : -1)
    const foot = down ? base : axle.clone().addScaledVector(dir, .106).addScaledVector(out, .074)
    function at(t: number, d = 0, x = 0) {
      return foot.clone().addScaledVector(dir,t).addScaledVector(out,d).addScaledVector(X,x)
    }
    const profile = [[0,.029],[.005,.034],[.014,.036],[.101,.036],[.112,.032],[.122,.027],
      [.134,.027],[.145,.033],[.158,.033],[.16,.034],[.175,.032],[.18,.014],[.19,.01],
      ...(down ? [[.198,.009],[.208,.009],[.21,.011],[nozzleHeight,.01]] : [[.198,.011]])]
    const body = down ? bidon : parts
    const rings = profile.map(([t,r]) => down
      ? section(v(0,t),v(r),v(0,0,-r))
      : section(at(t),v(r),out.clone().multiplyScalar(r)))
    const dye = bottle ?? (down ? 0xe7e6df : 0x505560)
    body.loft(rings, (_,j) => j >= 9 ? black : j < 2 || j === 8 ? bike : dye, 16)
    if (down) {
      // Bolted standoffs span the varying depth of the aero section.
      for (const t of [.012,.076]) {
        parts.line(at(t,-.072),at(t,-.042),.008,carbon,10)
        parts.line(at(t,-.047),at(t,-.044),.010,black,10)
      }
      parts.line(at(0,-.045),at(.094,-.045),.006,black)
    }
    for (const s of sides) {
      // The low lip on the down tube leaves the neck free for a full grip.
      const lip = down ? .094 : .13
      parts.tube([at(0,-.038),at(.01,0,s*.035),at(.04,.023,s*.03),at(lip-.025,.014,s*.035),
        at(lip,-.018,s*(down ? .034 : .023)),at(lip-.002,-.045)],.004,black,7,1.8)
      // The embossed ribs stay attached to the rail when the bottle leaves.
      const rail = (u: number) => mix(at(.04,.023,s*.034),at(.069,.014,s*.039),u)
      for (let j=0;j<3;j++) {
        if (down) parts.line(rail(j*.32),rail(j*.32+.19),.002,carbon,6)
        else parts.line(at(.055+j*.012,0,s*.036),at(.061+j*.012,0,s*.036),.002,bike,6)
      }
    }
  }
  const fixed = parts.standard(parent,'Contact points and cages',.49,.07)
  const bottleMesh = bidon.mesh(parent,'Down tube bottle',fixed.material)
  bottleMesh.position.copy(base)
  bottleMesh.quaternion.setFromUnitVectors(Y,axis)
  return bottleMesh
}

function frame(parent: Group, style: RiderStyle) {
  // Slightly darker lower flanks under the clear coat. The highlights
  // themselves follow the environment and sun as the fork banks.
  const paint = (angle: number) => tint(style.bike,.9-.115*Math.sin(angle)+.035*Math.cos(2*angle))
  const enamel = new Surface(), parts = new Surface(), fittings = new Surface()
  lights(parts, fittings)
  // Truncated airfoil sections with enlarged junctions at the BB and headset.
  enamel.tube([axle,mix(axle,bottom,.15),mix(axle,bottom,.68),bottom.clone().add(v(0,.02,.024)),mix(bottom,top,.51)],
    [.039,.028,.023,.025,.02],paint,16,1.45,X,.75)
  enamel.tube([axle,mix(axle,seat,.22),mix(axle,seat,.7),seat,v(0,.806,.258)],
    [.031,.019,.015,.022,.021],paint,16,1.8,X,.72)
  enamel.tube([seat,mix(seat,top,.18),mix(seat,top,.74),top],
    [.021,.016,.018,.026],paint,14,.8,X,.68)
  enamel.tube([v(0,.683,-.405),bottom,mix(top,bottom,.54),top],
    [.026,.028,.023,.027],paint,16,1.45,X,.74)
  enamel.line(axle.clone().addScaledVector(X,-.041),axle.clone().addScaledVector(X,.041),.037,style.bike,18)
  parts.tube([seat,v(0,.917,.292)],.014,black,12,1.84,X,.66)
  parts.tube([v(0,.801,.257),v(0,.807,.259),v(0,.81,.26)],[.0216,.0214,.016],carbon,16,1.79,X,.72)
  parts.line(v(-.02,.909,.291),v(.02,.909,.291),.013,carbon)
  parts.tube([v(0,.949,.102),v(0,.951,.117),v(0,.95,.186),v(0,.944,.244),
    v(0,.942,.305),v(0,.947,.343),v(0,.954,.363),v(0,.955,.371)],
    [.009,.021,.022,.042,.071,.074,.059,.03],black,14,.225,X,.7)
  for (const s of sides) {
    fittings.line(v(s*.02,.805,.263),v(s*.023,.805,.263),.0035,alloy,8)
    fittings.line(v(s*.0225,.805,.263),v(s*.0235,.805,.263),.0019,black,6)
    parts.tube([v(s*.021,.944,.189),v(s*.042,.94,.244),v(s*.071,.938,.305),
      v(s*.073,.942,.343),v(s*.057,.95,.363),v(s*.03,.953,.371)],.00175,carbon,6)
    const dropout = rear.clone().addScaledVector(X, s*.07)
    enamel.tube([v(s*.031,.272,.095),v(s*.043,.273,.177),v(s*.06,.293,.311),dropout],
      [.014,.013,.01,.009],paint,10,1.8,X,.8)
    enamel.tube([dropout,v(s*.043,.555,.33),v(s*.033,.648,.248),v(s*.013,.682,.217)],
      [.009,.006,.007,.012],paint,10,1.53,X,.7)
    enamel.tube([front.clone().addScaledVector(X,s*.05),v(s*.047,.505,-.463),
      v(s*.04,.637,-.421),v(s*.022,.678,-.404),bottom],
      [.009,.01,.012,.014,.017],paint,12,2.1,X,.78)
    fittings.tube([v(s*.02,.942,.177),v(s*.019,.912,.24),v(s*.019,.912,.314),v(s*.03,.942,.344)],.0036,carbon)
    for (const p of [front,rear]) {
      const x = p === front ? .05 : .07
      const end = (d: number) => p.clone().addScaledVector(X,s*(x+d))
      parts.line(end(-.01),end(.011),.012,black,16)
      fittings.line(end(.011),end(.012),.008,alloy,14)
      fittings.line(end(.012),end(.013),.0043,black,6)
    }
    // Offset chevrons follow the down tube and are visible from either side.
    const outward = X.clone().cross(bottom.clone().sub(axle)).normalize()
    for (let i=0;i<4;i++) {
      const mark = mix(axle,bottom,.485 + .042*i).addScaledVector(X,s*(.0267-.0003*i))
      enamel.tube([mark.clone().addScaledVector(outward,-.017),mark.clone().addScaledVector(outward,.017).addScaledVector(Y,.012)],
        .0019, i===3 ? 0xf1552a : 0x25282c,6,4,X,.65)
    }
  }
  for (const p of [front,rear]) {
    const x = p === front ? -.039 : -.055
    parts.tube([p.clone().add(v(x,.069,-.01)),p.clone().add(v(x,.06,.036))],.012,carbon,10,1.5,X,.65)
  }
  cockpit(parts, fittings, style)
  enamel.mesh(parent,'Aero frame and fork',lacquer(.32,.17))
  fittings.standard(parent,'Fittings',.31,.45)
  return bottles(parent,parts,style)
}

function transmission(parent: Group, materials: Finishes) {
  const crank = new Group()
  crank.position.copy(axle)
  crank.name = 'Crank'
  parent.add(crank)
  const moving = new Surface(), metal = new Surface()
  moving.rim(v(),.049,.081,.102,.003,carbon,64)
  moving.rim(v(),.047,.062,.073,.002,black,48)
  moving.line(v(-.067),v(.067),.022,black,20)
  for (let i=0;i<4;i++) {
    const t = tau*i/4+.28
    const hole = v(.052,.085*Math.cos(t),.085*Math.sin(t))
    moving.tube([v(.052),hole],[.006,.004],rubber,8,3,X,.65)
    moving.line(hole,v(.058,hole.y,hole.z),.005,alloy,10)
    moving.line(v(.058,hole.y,hole.z),v(.059,hole.y,hole.z),.0028,black,6)
  }
  for (const s of sides) {
    const end = v(s*.076,0,-s*crankLength)
    moving.tube([v(.059*s,0,.01*s),v(.064*s,0,-.021*s),v(.073*s,0,-.139*s),end],
      [.009,.01,.008,.008],black,10,1.8,X,.69)
    moving.line(end,v(s*.123,0,end.z),.009,carbon,12)
    moving.line(v(.089*s,0,end.z),v(s*.114,0,end.z),.013,rubber,10)
  }
  for (let i=0;i<12;i++) {
    const x = .031+i*.0033, r = .066-i*.0038
    metal.lathe(rear,[[x-.001,.014],[x-.001,r],[x+.001,r],[x+.001,r-.002],[x+.001,.014]],
      (_,j)=>j===1 || j===2 ? 0xd5d9de : 0x747a84,32)
  }
  const jockey = v(.065,.204,.509), guide = v(.066,.274,.556)
  for (const pos of [jockey,guide]) metal.rim(pos,0,.006,.023,.004,carbon,20)
  metal.tube([rear.clone().addScaledVector(X,.077),v(.083,.322,.556),guide,jockey],
    [.014,.021,.012,.008],black,10,1.25,X,.73)
  const path = [v(.05,.374,.095),v(.051,.384,.502),v(.052,.373,.535),v(.054,.336,.548),
    v(.061,.296,.546),v(.064,.269,.579),v(.064,.247,.548),v(.064,.223,.504),
    v(.064,.201,.532),v(.064,.181,.514),v(.05,.17,.095)]
  for (let i=1;i<=16;i++) path.push(v(.05, .272-.102*Math.cos(i*Math.PI/16), .095-.102*Math.sin(i*Math.PI/16)))
  metal.tube(path,.0034,0xb4b6ba,6,1,X,.65)
  for (const j of [0,9]) {
    const a=path[j], b=path[j+1]
    for (let i=0;i<32;i++) {
      metal.line(mix(a,b,i/32),mix(a,b,(i+.47)/32),.004,0x53545a,6)
    }
  }
  moving.mesh(crank,'Cranks, pedals and chainrings',materials.carbon)
  metal.standard(parent,'Rear mech, cassette and chain',.31,.57)
  return crank
}

export function* bicycle(parent: Group, style: RiderStyle, materials: Finishes) {
  const bottle = frame(parent, style)
  yield
  const wheels: ReturnType<typeof wheel>[] = []
  for (const back of [false, true]) {
    wheels.push(wheel(parent, back, style.wheels === 'aero', materials))
    yield
  }
  const crank = transmission(parent, materials)
  function spin(rotation: number, phase: number, curvature: number) {
    // Only the front contact patch steers. Cap the deflection to keep the
    // tyre between the fork blades even on unusually tight imported paths.
    const steer = Math.atan((rear.z - front.z) * Math.max(-0.04, Math.min(0.04, curvature)))
    for (const spin of wheels) spin(rotation, steer)
    crank.rotation.x = -phase
  }
  return { spin, bottle }
}
