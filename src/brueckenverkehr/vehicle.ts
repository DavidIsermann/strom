import { Vector3 } from 'three'
import { Frame } from '../bridges/alignment'
import { Batch } from '../bridges/geometry'
import { bodywork, finishCoordinate, finishIndex, glazing } from '../bridges/surface'

export type Model = 'Kompaktwagen' | 'Kombi' | 'Pkw' | 'Transporter'
const rubber = 0x191d21,
  trim = 0x2a333b,
  chrome = 0xb9c4c9
const p = (x: number, y: number, z: number) => new Vector3(x, y, z)
export const halfWheelbase = (model: Model) => (model === 'Transporter' ? 1.6 : 1.36)

function wheel(g: Batch, x: number, side: number, width: number, van: boolean) {
  const r = van ? 0.354 : 0.326
  const rim = (i: number, radius: number, inset: number) => {
    const angle = (side * i * Math.PI) / 6
    return p(
      x + radius * Math.cos(angle),
      r - 0.004 + radius * Math.sin(angle),
      side * (width + 0.036 - inset),
    )
  }
  // Separate tread and shallow sidewall, with a dark recess between the spokes.
  const hub = p(x, r - 0.004, side * (width + 0.049))
  for (let i = 0; i < 12; i++) {
    const j = i + 1
    const a = rim(i, r, 0),
      b = rim(j, r, 0)
    const u = rim(i, 0.213, -0.008),
      v = rim(j, 0.213, -0.008)
    g.quad(a, rim(i, r, 0.206), rim(j, r, 0.206), b, rubber)
    g.quad(a, b, v, u, 0x24272b)
    g.face([u, v, hub], i % 2 ? chrome : van ? 0x828a8d : 0x4b565f)
  }
  // Close the inboard half visible below the bumper.
  g.face(
    Array.from({ length: 7 }, (_, i) => rim(12 - i, r, 0.206)),
    rubber,
  )
  g.face(
    Array.from({ length: 6 }, (_, i) => rim(2 * i, 0.062, -0.016)),
    trim,
  )
}

/** The local nose is +X. Split normals at the shoulder and glazing reveal the
 * sky even on the shaded side of an overtaking vehicle. */
export function vehicle(name: Model) {
  const g = new Batch()
  const van = name === 'Transporter',
    wagon = name === 'Kombi'
  const rear = van ? -2.54 : wagon ? -2.31 : -2.08
  const front = van ? 2.43 : 2.14
  const width = van ? 0.968 : 0.905
  const belt = van ? 1.12 : wagon ? 0.961 : 0.919
  const roof = van ? 2.26 : wagon ? 1.535 : 1.448
  const back = rear + (van ? 0.1 : wagon ? 0.41 : 0.85)
  const brow = van ? 0.86 : 0.366
  const base = rear + (van ? 0.09 : 0.173),
    dash = front - (van ? 0.75 : 0.99)
  const sill = width - 0.048,
    crown = width - (van ? 0.106 : 0.211)
  const frame = new Frame(p(0, 0, 0), p(0, 0, 0), p(1, 0, 0))
  const block = (x: number, y: number, z: number, l: number, h: number, w: number, c: number) => {
    frame.center.x = x
    g.block(frame, z, y, l, w, h, c)
  }
  const section = (x: number, w: number, h: number, low: number) => {
    const edge = (s: number) => [
      p(x, h, s * (w - 0.054)),
      p(x, h - 0.106, s * w),
      p(x, 0.392, s * (w - 0.008)),
      p(x, low, s * (w - 0.061)),
    ]
    return [...edge(-1).reverse(), ...edge(1)]
  }
  const body = [
    section(rear, width - 0.092, belt - 0.044, 0.255),
    section(rear + 0.239, width, belt, 0.196),
    section(dash, width, belt - 0.033, 0.196),
    section(front - 0.19, width - 0.035, belt - 0.129, 0.222),
    section(front, width - 0.161, belt - 0.211, 0.268),
  ]
  for (let i = 1; i < body.length; i++)
    g.sweep(body[i - 1], body[i], [
      bodywork,
      bodywork,
      bodywork,
      bodywork,
      bodywork,
      bodywork,
      bodywork,
      trim,
    ])
  g.face(body[0].reverse(), bodywork)
  g.face(body.at(-1)!, bodywork)

  const side = (sign: number, colour: number, ...points: Vector3[]) =>
    g.face(sign > 0 ? points : points.reverse(), colour)
  // Top and shoulder of the shallow crowned roof.
  const top = (x: number) => [
    p(x, roof - 0.058, -crown),
    p(x, roof, 0.072 - crown),
    p(x, roof, crown - 0.072),
    p(x, roof - 0.058, crown),
  ]
  const a = top(back),
    b = top(brow)
  g.sweep(a, b, [bodywork, bodywork, bodywork, -1])
  const low = belt - 0.055,
    high = roof - 0.058
  g.face([p(base, low, -sill), p(base, low, sill), ...a.slice().reverse()], van ? bodywork : glazing)
  g.face([...b, p(dash, low, sill), p(dash, low, -sill)], glazing)

  if (van) {
    // Split rear doors. Follow the small rake and taper of the upper panel.
    const hatch = (z: number, t: number) =>
      p(base + (back - base) * t - 0.012, low + (high - low) * t, z)
    for (const s of [-1, 1]) {
      const l = s * 0.41 - 0.347,
        r = s * 0.41 + 0.347
      g.quad(hatch(l, 0.18), hatch(r, 0.18), hatch(r, 0.84), hatch(l, 0.84), glazing)
    }
    g.quad(hatch(-0.012, 0.031), hatch(0.012, 0.031), hatch(0.012, 1), hatch(-0.012, 1), trim)
    block(back - 0.028, roof - 0.051, 0, 0.068, 0.044, 0.455, 0xc92d28)
  }
  for (const s of [-1, 1]) {
    const panel = (from: number, to: number, left: number, right: number, c: number) =>
      side(
        s,
        c,
        p(from, low, s * sill),
        p(to, low, s * sill),
        p(right, high, s * crown),
        p(left, high, s * crown),
      )
    const post = van ? 0.18 : -0.212
    const quarter = wagon ? -1.35 : -1.13
    panel(base, base + 0.175, back, back + 0.157, bodywork)
    if (wagon) {
      panel(base + 0.175, quarter, back + 0.157, quarter - 0.122, glazing)
      panel(quarter, quarter + 0.077, quarter - 0.122, quarter - 0.045, trim)
      panel(quarter + 0.077, post, quarter - 0.045, post - 0.062, glazing)
      block((back + brow) / 2, roof + 0.029, s * 0.559, brow - back - 0.156, 0.061, 0.05, trim)
    } else panel(base + 0.175, post, back + 0.157, post - 0.062, van ? bodywork : glazing)
    panel(post, post + 0.093, post - 0.062, post + 0.044, van ? bodywork : trim)
    panel(post + 0.093, dash - 0.1, post + 0.044, brow - 0.086, glazing)
    panel(dash - 0.1, dash, brow - 0.086, brow, bodywork)
    const stripe = (x0: number, x1: number, y: number, h: number, w: number, c: number) =>
      side(s, c, p(x0, y, s * w), p(x1, y, s * w), p(x1, y + h, s * w), p(x0, y + h, s * w))
    stripe(base, dash, low, 0.028, sill + 0.003, trim)
    stripe(-0.967, 0.967, 0.218, 0.073, width - 0.02, trim)
    stripe(post, post + 0.014, 0.28, belt - 0.404, width + 0.002, 0x555c60)
    for (const x of [post + 0.163, van ? -0.13 : quarter + 0.14]) {
      stripe(x - 0.113, x + 0.113, belt - 0.188, 0.047, width + 0.005, trim)
      stripe(x - 0.098, x + 0.098, belt - 0.168, 0.025, width + 0.009, chrome)
    }
    const mirror = dash - 0.223
    block(mirror, belt + 0.058, s * (width + 0.043), 0.182, 0.124, 0.233, trim)
    block(mirror + 0.031, belt + 0.079, s * (width + 0.061), 0.134, 0.087, 0.205, bodywork)
    if (van) {
      for (const [h, thickness, c] of [
        [0.38, 0.15, 0x24727d],
        [0.55, 0.045, 0xd78c35],
      ]) {
        const at = (x: number, y: number) =>
          p(x, low + y, s * (sill + 0.005 + ((crown - sill) * y) / (high - low)))
        const from = rear + 0.335,
          to = post - 0.097
        side(s, c, at(from, h), at(to, h), at(to, h + thickness), at(from, h + thickness))
      }
    }
    const half = halfWheelbase(name)
    for (const x of [-half, half]) wheel(g, x, s, width, van)
  }
  // Flush inserts on the end panels. Each quarter lamp also wraps around the
  // bevel, so a broadside view still sees a narrow edge of the lit lens.
  const insert = (end: number, z: number, y: number, w: number, h: number, c: number, depth = 0.008) => {
    const x = end + Math.sign(end) * depth
    side(
      -Math.sign(end),
      c,
      p(x, y, z - w / 2),
      p(x, y, z + w / 2),
      p(x, y + h, z + w / 2),
      p(x, y + h, z - w / 2),
    )
  }
  for (const s of [-1, 1]) {
    const tailY = belt - 0.257,
      headY = belt - 0.363
    g.light.use('tail', () => {
      const outer = width - 0.086
      insert(rear, (s * (0.396 + outer)) / 2, tailY, outer - 0.396, 0.114, 0xe52319)
      insert(rear, s * 0.72, tailY - 0.068, 0.127, 0.074, 0xb9241b)
      side(
        s,
        0xd92917,
        p(rear - 0.008, tailY, s * outer),
        p(rear + 0.239, tailY + 0.022, s * (width + 0.009)),
        p(rear + 0.239, tailY + 0.109, s * (width + 0.009)),
        p(rear - 0.008, tailY + 0.114, s * outer),
      )
      side(
        s,
        0xd92917,
        p(rear + 0.239, tailY + 0.022, s * (width + 0.009)),
        p(rear + 0.482, tailY + 0.081, s * (width + 0.008)),
        p(rear + 0.482, tailY + 0.11, s * (width + 0.008)),
        p(rear + 0.239, tailY + 0.109, s * (width + 0.009)),
      )
    })
    g.light.use('front', () => {
      insert(front, (s * (0.353 + width - 0.153)) / 2, headY, width - 0.506, 0.103, 0xfff8dd)
      side(
        s,
        0xfff4db,
        p(front - 0.19, headY + 0.046, s * (width - 0.027)),
        p(front + 0.008, headY, s * (width - 0.153)),
        p(front + 0.008, headY + 0.103, s * (width - 0.153)),
        p(front - 0.19, headY + 0.134, s * (width - 0.027)),
      )
    })
    insert(rear, s * 0.57, tailY + 0.024, 0.179, 0.024, 0xffc270, 0.017)
    insert(rear, s * 0.679, 0.335, 0.141, 0.04, 0xcb3021)
    insert(front, s * 0.684, headY + 0.016, 0.054, 0.061, 0xe5a344, 0.018)
  }
  insert(front, 0, 0.329, 1.117, 0.18, trim)
  insert(front, 0, 0.528, 0.69, 0.126, rubber)
  insert(front, 0, 0.593, 0.715, 0.023, chrome, 0.012)
  insert(rear, 0, 0.267, 1.39, 0.073, trim)
  insert(rear, 0, belt - 0.234, 0.596, 0.033, chrome)
  if (van) insert(rear, 0, 0.372, 0.019, belt - 0.452, trim)
  else {
    block(back - 0.071, roof - 0.026, 0, 0.166, 0.057, 2 * crown - 0.057, bodywork)
    block(back - 0.156, roof - 0.049, 0, 0.018, 0.034, 0.418, 0xa21d19)
    block(base + 0.081, belt + 0.066, 0.084, 0.053, 0.025, 0.5, trim)
  }
  for (const end of [rear, front]) {
    const y = end === rear ? 0.464 : 0.371
    insert(end, 0, y, 0.515, 0.118, 0xf6f5e7, 0.022)
    insert(end, Math.sign(end) * 0.228, y, 0.05, 0.118, 0x184b9a, 0.03)
    for (const z of [-0.131, 0, 0.131]) insert(end, z, y + 0.031, 0.087, 0.055, trim, 0.03)
  }
  const geo = g.geometry()
  const { color, position, uv, uv1 } = geo.attributes
  const finish = (c: number) => finishCoordinate(finishIndex(c))
  const paint = finish(bodywork),
    glass = finish(glazing)
  for (let i = 0; i < position.count; i++) {
    const kind = Math.round(uv1.getX(i) * 255)
    const y = position.getY(i)
    if (kind === glass) {
      const t = (y - low) / (roof - low)
      const tint = position.getX(i) < -0.3 ? 0.66 : 1
      color.setXYZ(i, tint * (0.024 + 0.135 * t), tint * (0.056 + 0.176 * t), tint * (0.089 + 0.218 * t))
    }
    uv.setXY(i, kind === paint ? 1 : kind === glass ? 2 : 0, 0)
  }
  return geo
}
