import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { seeded } from '../world/path'

export enum Skin {
  Solid,
  Road,
  Concrete,
  Bays,
  Gutter,
  Track,
  Roller,
  Ribbed,
  Curtain,
  Back,
  Windscreen,
  Side,
  Wheel,
  Grille,
  Freight,
  Warning,
}

// Insets leave room for the first four mip levels. The strips run bottom to top.
export function finish() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.035 })
  material.userData.roadLight = true
  if (typeof document === 'undefined') return material
  const canvas = document.createElement('canvas')
  const size = 384
  canvas.width = canvas.height = 4 * size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return material
  const g = ctx,
    rand = seeded(1910)
  function rect(x: number, y: number, w: number, h: number, c: string) {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  function line(x: number, y: number, u: number, v: number, w: number, c: string) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(u, v)
    g.strokeStyle = c
    g.lineWidth = w
    g.stroke()
  }
  function disk(x: number, y: number, r: number, c: string) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = c
    g.fill()
  }
  function label(t: string, x: number, y: number, h: number, c: string) {
    g.fillStyle = c
    g.textAlign = 'center'
    g.font = 'bold ' + h + 'px Arial,sans-serif'
    g.fillText(t, x, y)
  }
  function tile(id: Skin, base: string, paint: () => void, grain = 0) {
    const u = (id % 4) * size,
      v = (id >> 2) * size
    g.save()
    g.translate(u, v)
    g.beginPath()
    g.rect(0, 0, size, size)
    g.clip()
    rect(0, 0, size, size, base)
    g.scale(size / 256, size / 256)
    paint()
    g.restore()
    if (!grain) return
    const pixels = g.getImageData(u, v, size, size),
      data = pixels.data
    for (let i = 0; i < data.length; i += 4) {
      const f = (rand() + rand() - 1) * grain
      data[i] += f
      data[i + 1] += f
      data[i + 2] += f
    }
    g.putImageData(pixels, u, v)
  }
  function grime() {
    for (let i = 0; i < 80; i++) {
      const x = rand() * 256,
        y = rand() * 256
      const a = g.createRadialGradient(x, y, 0, x, y, 5 + rand() * 43)
      a.addColorStop(0, i % 3 ? '#3e2e1c0c' : '#f4f3df15')
      a.addColorStop(1, '#44393300')
      g.fillStyle = a
      g.fillRect(x - 48, y - 48, 96, 96)
    }
    for (let i = 0; i < 750; i++)
      disk(rand() * 256, rand() * 256, rand() * 0.95, i % 3 ? '#08070430' : '#fff9e948')
  }
  function tyre(x: number) {
    for (let i = 0; i < 40; i++) {
      const u = x + (rand() + rand() - 1) * 12
      line(u, 0, u + rand() * 2 - 1, 256, 0.25 + rand() * 2, '#19191c0d')
    }
  }
  function joint(x: number, y: number, u: number, v: number) {
    line(x, y, u, v, 1.9, '#29262143')
    line(x, y, u, v, 0.65, '#21201d99')
    line(x + 0.67, y + 0.67, u + 0.67, v + 0.67, 0.47, '#ffffff8e')
  }
  tile(Skin.Solid, 'white', () => {})
  tile(
    Skin.Road,
    '#87847f',
    () => {
      for (const x of [30, 107, 149, 226]) tyre(x)
      for (const x of [9, 247]) {
        rect(x - 2, 0, 4, 256, '#28242165')
        joint(x, 0, x, 256)
      }
      rect(126, 8, 4, 67, '#e1dfd1')
      let x = 186
      for (let y = 42; y < 185; y += 4) {
        const next = x + rand() * 4 - 2
        line(x, y, next, y + 4, rand() * 1.25, '#23201e80')
        x = next
      }
      grime()
    },
    49,
  )
  function pavement(bays: boolean) {
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        rect(128 * i, 128 * j, 128, 128, ['#b1aba0', '#afa99c', '#b3ac9f', '#aaa79e'][2 * i + j])
      }
    for (const i of [7, 128, 249]) {
      joint(i, 0, i, 256)
      joint(0, i, 256, i)
    }
    if (bays) {
      for (const i of [11, 245]) rect(i - 1.6, 14, 3.2, 242, '#f3edda')
      rect(10, 14, 236, 4, '#e8e4d6')
      for (const x of [64, 192]) tyre(x)
    } else {
      for (let i = 0; i < 20; i++) {
        g.beginPath()
        g.arc(318, 277, 191 + rand() * 12, 3.27, 4.52)
        g.lineWidth = rand() * 1.9
        g.strokeStyle = '#1f181210'
        g.stroke()
      }
    }
    grime()
  }
  tile(Skin.Concrete, '#b4aea2', () => pavement(false), 38)
  tile(Skin.Bays, '#aca89e', () => pavement(true), 33)
  tile(
    Skin.Gutter,
    '#a9a599',
    () => {
      for (let x = 0; x < 256; x += 64) {
        rect(x, 0, 3, 256, '#393b38')
        rect(x + 3, 0, 2, 256, '#dad7c7')
      }
      for (let y = 0; y < 256; y += 18) {
        rect(10, y, 235, 14, '#5b605e')
        rect(13, y, 228, 12, '#272c2a')
      }
    },
    22,
  )
  tile(
    Skin.Track,
    '#817363',
    () => {
      for (let i = 0; i < 8200; i++)
        disk(
          rand() * 256,
          rand() * 256,
          0.5 + rand() * 2.2,
          ['#5e554d', '#b9ac9c', '#716d68', '#a0978b'][i % 4],
        )
      for (let i = 0; i < 8; i++) {
        const y = 6.4 + 30.4 * (i + 0.5)
        rect(23, y - 6, 210, 14, '#322f2c99')
        rect(25, y - 6, 206, 11, i % 3 ? '#81786b' : '#8c8475')
        rect(25, y - 6, 206, 1, '#c6bbac')
        for (const x of [69, 187]) {
          rect(x - 12, y - 5, 24, 10, '#4e4137')
          for (const s of [-7, 7]) disk(x + s, y, 2.4, '#9b886c')
        }
      }
    },
    31,
  )
  tile(
    Skin.Roller,
    '#a3aaa8',
    () => {
      for (let i = 0; i < 256; i += 9) {
        rect(0, i, 256, 1, '#d8dcdb')
        rect(0, i + 6, 256, 2, '#59615f')
      }
      for (let i = 0; i < 3; i++) {
        const x = 16 + i * 77
        rect(x, 99, 69, 32, '#252e32')
        rect(x + 3, 102, 63, 26, '#546774')
        rect(x + 3, 117, 63, 11, '#35424a')
      }
    },
    13,
  )
  tile(
    Skin.Ribbed,
    '#f2efea',
    () => {
      for (let i = 0; i < 256; i += 11) {
        rect(i, 0, 3, 256, '#adaea9')
        rect(i + 3, 0, 2, 256, '#d9d8d1')
        for (let j = 16; j < 250; j += 73) disk(i + 8, j, 1, '#7c8079')
      }
    },
    9,
  )
  tile(
    Skin.Curtain,
    '#f1f0eb',
    () => {
      for (let i = 0; i < 150; i++) {
        const x = rand() * 256
        line(x, 0, x + rand() * 4 - 2, 235, 0.35 + rand() * 2, '#2b2b3209')
        line(x, 221, x + rand() * 9, 221 - rand() * 45, 1, '#191d2212')
      }
      for (let i = 11; i < 252; i += 11) {
        rect(i, 189, 1.4, 61, '#444a52')
        rect(i - 0.4, 211, 2.4, 19, '#c3c4c0')
        rect(i, 215, 1.4, 8, '#52514d')
      }
      rect(6, 234, 244, 2, '#fff9d8')
      rect(6, 8, 244, 4, '#d7d9d7')
    },
    8,
  )
  tile(
    Skin.Back,
    '#d4d7d4',
    () => {
      rect(126, 0, 4, 256, '#393d40')
      for (const x of [8, 36, 95, 160, 219, 245]) {
        rect(x - 2, 0, 6, 256, '#52575a')
        rect(x, 0, 3, 256, '#eef0ee')
        rect(x - 5, 189, 11, 22, '#697277')
        rect(x - 5, 192, 11, 3, '#e9eced')
        for (const y of [45, 110, 170, 230]) rect(x - 3, y, 9, 5, '#8b9396')
      }
      for (const x of [14, 143]) rect(x, 231, 96, 10, '#e3ac37')
      label('80', 65, 169, 16, '#303238')
    },
    10,
  )
  function glass() {
    const a = g.createLinearGradient(0, 20, 0, 213)
    a.addColorStop(0, '#2b414e')
    a.addColorStop(0.58, '#8fa6ac')
    a.addColorStop(0.6, '#4e6268')
    a.addColorStop(1, '#152126')
    g.fillStyle = a
    g.fillRect(10, 9, 236, 237)
    for (let i = 0; i < 2; i++) {
      const x = 16 + 122 * i
      rect(x, 86, 52, 134, '#10172244')
      line(x + 24, 246, x + 88, 193, 2, '#151921')
      line(x + 63, 206, x + 107, 181, 3, '#141a1d')
    }
  }
  tile(Skin.Windscreen, '#1c2123', glass)
  tile(Skin.Side, '#151a1e', () => {
    glass()
    rect(66, 0, 6, 256, '#15181a')
  })
  tile(
    Skin.Wheel,
    '#191d1f',
    () => {
      for (const [r, c] of [
        [121, '#232426'],
        [113, '#373739'],
        [103, '#202224'],
        [87, '#0e1114'],
        [78, '#b9bec0'],
        [69, '#495157'],
        [57, '#acafb1'],
        [31, '#454e52'],
      ] as const)
        disk(128, 128, r, c)
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5
        for (const r of [43, 64])
          disk(
            128 + r * Math.sin(a),
            128 + r * Math.cos(a),
            r === 43 ? 4 : 8,
            r === 43 ? '#505559' : '#111619',
          )
      }
    },
    10,
  )
  tile(Skin.Grille, '#121719', () => {
    for (let y = 0; y < 256; y += 14) {
      rect(0, y, 256, 6, '#383d41')
      rect(0, y, 256, 2, '#767a7c')
    }
  })
  tile(Skin.Freight, '#192e42', () => {
    rect(11, 11, 234, 234, '#e4e6dc')
    rect(16, 16, 224, 224, '#1b334b')
    label('LKW', 128, 109, 66, '#faf9ef')
    label('ANMELDUNG', 128, 160, 32, '#faf9ef')
    rect(70, 193, 116, 8, '#ffb83d')
    line(103, 177, 71, 197, 8, '#ffb83d')
    line(103, 216, 71, 197, 8, '#ffb83d')
  })
  tile(Skin.Warning, '#e3b03f', () => {
    for (let x = -256; x < 300; x += 67) line(x, 256, x + 164, 0, 32, '#2e3131')
  })
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  material.map = texture
  return material
}
