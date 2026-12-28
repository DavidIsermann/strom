import { CanvasTexture } from 'three'

/** One relief map for the cast-iron fittings. White represents rubbed
 * high points, black the dark sockets. No baked light direction. */
export function ironRelief() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.translate(256, 256)
  // Drawing coordinates are millimetres. Include 20 mm of surround.
  c.scale(0.64, 0.64)
  const circle = (x: number, y: number, r: number, ink: string) => {
    c.fillStyle = ink
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  const path = (points: number[], width: number, ink: string) => {
    c.strokeStyle = ink
    c.lineWidth = width
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.stroke()
  }
  c.fillStyle = '#111'
  c.fillRect(-400, -400, 800, 800)
  // Outer frame, its teeth and the recessed lifting holes.
  circle(0, 0, 380, '#aaa')
  circle(0, 0, 372, '#777')
  for (let i = 0; i < 80; i++) {
    c.rotate(Math.PI / 40)
    path([0, -370, 0, -332], 14, '#444')
    path([9, -367, 9, -337], 4, '#aaa')
  }
  circle(0, 0, 336, '#ccc')
  circle(0, 0, 330, '#111')
  circle(0, 0, 320, '#bbb')
  circle(0, 0, 313, '#666')
  c.lineCap = 'round'
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8)
    path([-21, -283, 21, -283], 50, '#999')
    path([-21, -283, 21, -283], 38, '#262626')
    path([-21, -283, 21, -283], 30, '#000')
    circle(54, -277, 8, '#bbb')
  }
  circle(0, 0, 253, '#ccc')
  circle(0, 0, 247, '#444')
  circle(0, 0, 241, '#888')
  circle(0, 0, 236, '#555')
  circle(0, 0, 197, '#bbb')
  circle(0, 0, 190, '#666')
  c.save()
  const name = 'LANDESHAUPTSTADT DÜSSELDORF'
  c.font = 'bold 30px sans-serif'
  c.textAlign = 'center'
  c.fillStyle = '#eee'
  c.rotate(-1.54)
  for (const letter of name) {
    c.fillText(letter, 0, -205)
    c.rotate(3.08 / (name.length - 1))
  }
  c.restore()

  // A pair of Radschläger, drawn as two mirrored cartwheels.
  c.lineJoin = 'round'
  for (let i = 0; i < 2; i++) {
    c.scale(-1, 1)
    path([24, -138, 15, -131, 28, -27, 80, -61, 126, -42], 27, '#ccc')
    path([27, -29, 52, 29], 46, '#bbb')
    path([16, -2, 50, 42, 106, 65], 36, '#aaa')
    path([36, 34, 32, 115, 22, 126], 19, '#ddd')
    path([78, 48, 129, 86, 145, 85], 20, '#ddd')
    path([53, 1, 69, 38], 9, '#eee')
    circle(65, 72, 25, '#444')
    circle(64, 68, 21, '#ddd')
    path([121, -29, 130, -58], 13, '#ddd')
  }
  // Concentric lathe marks around the foot of the medallion.
  for (let i = 0; i < 5; i++) {
    c.beginPath()
    c.arc(0, 0, 204 + i * 6, 0.15, Math.PI - 0.15)
    c.lineWidth = 3
    c.strokeStyle = '#bbb'
    c.stroke()
  }

  const map = new CanvasTexture(canvas)
  map.anisotropy = 8
  return map
}
