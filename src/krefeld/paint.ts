import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three'

// One procedural, mipmapped atlas. White steel and container skins are tinted
// in the vertex buffer, brick, glazing, stencils and rust carry their own colour.
export const columns = 8,
  rows = 5,
  inset = 6 / 256
export enum Tile {
  Plain,
  Brick,
  Blind,
  Mill,
  Warehouse,
  Schou,
  Tower,
  Concrete,
  Metal,
  Glass,
  Gate,
  Container,
  Doors,
  Fence,
  Track,
  Clock,
  MillSign,
  Port,
  Stop,
  Entry,
  Warning,
  Stripes,
  Guard,
  Grille,
  Wheel,
  Side,
  Windscreen,
  Hopper,
  Loading,
  Fluting,
  Quay,
  Terminal,
  Asphalt,
  Pavers,
  Blossom,
  Yield,
  Circle,
  KeepRight,
  Board,
}

export function paint(dusk = { value: false }) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.79,
    metalness: 0.055,
    alphaTest: 0.32,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.portDusk = dusk
    shader.vertexShader =
      'attribute vec3 harbourLight; varying vec3 vHarbourLight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvHarbourLight = harbourLight;',
      )
    shader.fragmentShader =
      'uniform bool portDusk; varying vec3 vHarbourLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        if(portDusk){
          vec3 spill = vec3(.91,.437,.145)*vHarbourLight.y + vec3(.64,.586,.466)*vHarbourLight.z;
          outgoingLight += diffuseColor.rgb * spill;
          float pane = 2. * (1.-diffuseColor.a) * vHarbourLight.x;
          outgoingLight += vec3(1.,.51,.19) * pane;
        }
        #include <opaque_fragment>`,
      )
  }
  if (typeof document === 'undefined') return material
  const canvas = document.createElement('canvas')
  canvas.width = columns * 256
  canvas.height = rows * 256
  const context = canvas.getContext('2d')
  if (!context) return material
  const g = context
  let seed = 1906
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function rect(x: number, y: number, w: number, h: number, c: string) {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  function line(a: number, b: number, x: number, y: number, width: number, color: string) {
    g.beginPath()
    g.moveTo(a, b)
    g.lineTo(x, y)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  function text(s: string, y: number, h: number, color: string, width = 228) {
    g.fillStyle = color
    g.font = 'bold ' + h + 'px Arial, sans-serif'
    g.textAlign = 'center'
    g.save()
    g.translate(128, y)
    g.scale(width / g.measureText(s).width, 1)
    g.fillText(s, 0, 0)
    g.restore()
  }
  function arch(x: number, y: number, w: number, h: number, r: number, c: string) {
    g.beginPath()
    g.roundRect(x, y, w, h, [r, r, 0, 0])
    g.fillStyle = c
    g.fill()
  }
  // Store the window mask in the opaque half of the existing atlas alpha.
  // Glazing bars, clock hands and sills painted afterwards stay unlit.
  function mask(x: number, y: number, w: number, h: number, r: number, strength: number) {
    g.save()
    g.globalCompositeOperation = 'destination-out'
    g.globalAlpha = 0.5 * strength
    arch(x, y, w, h, r, '#000')
    g.restore()
  }
  const dark = '#24343b',
    cream = '#eee6d4',
    gold = '#ecb642'
  function pane(x: number, y: number, w: number, h: number, r = 0) {
    arch(x - 3, y - 3, w + 6, h + 6, r, '#322b28')
    arch(x, y, w, h, r, rand() > 0.24 ? '#39464b' : '#535859')
    mask(x, y, w, h, r, 0.08 + 0.9 * Math.max(0, Math.sin(0.19 * x + 0.051 * y)))
    rect(x, y + h - 5, w, 5, '#1b2024')
    rect(x, y + h + 2, w, 3, '#b1a38b')
    for (let i = 1; i < 4; i++) rect(x + (w * i) / 4 - 1, y + r / 2, 2, h - r / 2, '#26282b')
    rect(x, y + h * 0.51, w, 2, '#25272a')
  }
  function bricks(w: number, h: number) {
    rect(0, 0, 256, 256, '#937766')
    for (let j = 0; j < 256 / h; j++)
      for (let i = -1; i < 256 / w; i++) {
        const v = Math.floor(rand() * 27)
        rect(
          (i + (j % 2) * 0.5) * w,
          j * h,
          w - 0.7,
          h - 0.6,
          'rgb(' + (106 + v * 1.6) + ',' + (62 + v) + ',' + (47 + v) + ')',
        )
      }
  }
  for (let i = 0; i < columns * rows; i++) {
    g.save()
    g.translate((i % columns) * 256, Math.floor(i / columns) * 256)
    g.beginPath()
    g.rect(0, 0, 256, 256)
    g.clip()
    rect(0, 0, 256, 256, 'white')
    switch (i) {
      case Tile.Brick:
        bricks(15, 6)
        break
      case Tile.Blind:
        bricks(16, 1.6)
        g.save()
        g.scale(1, 0.24)
        arch(15, 18, 226, 1060, 111, '#291c19b0')
        arch(27, 30, 212, 1050, 105, '#32282265')
        arch(36, 37, 201, 1050, 100, '#a4785da6')
        g.restore()
        for (let x = 35; x < 235; x += 5) {
          rect(x, 29, rand() * 7, rand() * 199, '#291e191a')
          rect(x, 251, rand() * 9, -rand() * 36, '#29271f26')
        }
        break
      case Tile.Mill:
      case Tile.Warehouse: {
        const old = i === Tile.Warehouse
        bricks(12, 4)
        if (old) rect(0, 0, 256, 256, '#5e4523a0')
        for (let j = 0; j < 2; j++) {
          const x = j * 122 + 16
          arch(x - 6, 9, 112, 250, 42, '#4e3228')
          arch(x, 15, 106, 244, 38, old ? '#95724d' : '#7e5141')
          for (let k = 0; k < 3; k++) {
            pane(x + 17, 30 + k * 76, 72, 48, k === 0 ? 22 : 3)
            rect(x + 11, 82 + k * 76, 83, 4, '#42312d')
          }
        }
        break
      }
      case Tile.Schou:
      case Tile.Tower:
        rect(0, 0, 256, 256, '#dfdcd0')
        for (let x = 12; x < 250; x += 61) {
          rect(x, 0, 5, 256, '#857b70')
          rect(x + 5, 0, 8, 256, '#f8f2e7')
          if (i === Tile.Schou) for (let y = 21; y < 242; y += 43) pane(x + 25, y, 18, 19)
        }
        rect(0, 0, 256, 14, '#55585a')
        rect(0, 15, 256, 5, '#ae9983')
        if (i === Tile.Tower) for (let y = 30; y < 250; y += 24) rect(123, y, 10, 8, dark)
        break
      case Tile.Concrete:
      case Tile.Quay:
        rect(0, 0, 256, 256, '#e1ddda')
        for (let x = 0; x < 256; x += 2)
          rect(x, 0, 2, rand() * 256, 'rgba(61,50,37,' + rand() * 0.19 + ')')
        for (let y = 6; y < 255; y += 48) {
          rect(0, y, 256, 2, '#63493149')
          for (let x = 12; x < 256; x += 60) rect(x, y + 6, 3, 3, '#5a443e69')
        }
        if (i === Tile.Quay) {
          for (let x = 6; x < 250; x += 16) {
            rect(x, 0, 5, 256, '#40312983')
            rect(x + 5, 0, 1.5, 256, '#e6b684')
          }
          rect(0, 201, 256, 55, '#25252088')
          rect(0, 226, 256, 30, '#181d19ae')
        }
        break
      case Tile.Metal:
      case Tile.Fluting:
      case Tile.Container:
      case Tile.Doors: {
        const container = i === Tile.Container,
          doors = i === Tile.Doors
        if (!doors)
          for (let x = 6; x < 250; x += container ? 6 : 11) {
            rect(x, 0, container ? 2 : 4, 256, '#b5b1ae')
            rect(x, 0, 1, 256, '#938c86')
            rect(x + 3, 0, 1, 256, '#fffffe')
          }
        if (i === Tile.Fluting) {
          for (let y = 6; y <= 250; y += 48) {
            rect(0, y, 256, 3, '#847e72')
            rect(0, y + 3, 256, 2, '#fff')
          }
        }
        if (!container && !doors) break
        rect(0, 234, 256, 14, '#b6aea4')
        rect(0, 13, 256, 7, '#a29e94')
        for (const x of [6, doors ? 128 : 247, 247]) rect(x, 0, 4, 256, '#8e8b87')
        if (doors) {
          for (const x of [30, 98, 153, 222]) {
            rect(x - 4, 9, 9, 232, '#615f5a')
            rect(x, 9, 5, 232, '#eee8df')
            rect(x - 12, 166, 22, 6, '#a8a095')
          }
          rect(173, 57, 38, 22, '#251f1c')
        } else {
          rect(17, 33, 45, 43, '#fffae4')
          rect(20, 41, 38, 6, '#292725')
          rect(20, 55, 26, 12, '#635749')
          rect(214, 49, 21, 32, '#373238')
          for (let y = 51; y < 80; y += 9) rect(217, y, 15, 4, '#ede7d7')
        }
        break
      }
      case Tile.Glass:
      case Tile.Windscreen:
      case Tile.Side: {
        const gradient = g.createLinearGradient(0, 0, 0, 250)
        gradient.addColorStop(0, '#83a0af')
        gradient.addColorStop(0.51, '#41596a')
        gradient.addColorStop(0.55, '#324753')
        gradient.addColorStop(1, '#19282f')
        g.fillStyle = gradient
        g.fillRect(0, 0, 256, 256)
        if (i === Tile.Glass) {
          for (let x = 5; x < 256; x += 48)
            mask(x, 21, 48, 215, 0, x < 100 ? 0.41 : x < 178 ? 0.83 : 0.12)
        }
        if (i === Tile.Glass) for (let x = 5; x < 256; x += 48) rect(x, 0, 6, 256, '#1a272d')
        if (i === Tile.Side) rect(72, 0, 8, 256, dark)
        if (i === Tile.Windscreen)
          for (const x of [48, 155]) line(x - 35, 236, x + 44, 217, 5, '#14202a')
        rect(0, 0, 256, 21, '#192325')
        rect(0, 236, 256, 20, '#14202a')
        break
      }
      case Tile.Gate:
      case Tile.Grille:
        rect(0, 0, 256, 256, i === Tile.Gate ? '#535c5b' : '#171e23')
        for (let y = 6; y < 256; y += 16) rect(0, y, 256, 5, '#84908e')
        if (i === Tile.Gate) pane(22, 87, 212, 32)
        break
      case Tile.Fence:
      case Tile.Guard:
        g.clearRect(0, 0, 256, 256)
        if (i === Tile.Fence) {
          for (let x = 6; x < 250; x += 10) rect(x, 0, 2, 256, '#394d51')
          for (let y = 14; y < 256; y += 21) rect(0, y, 256, 2, '#5e7071')
        }
        for (const y of [10, 123, 238]) rect(0, y, 256, 7, '#455553')
        rect(6, 0, 5, 256, '#384747')
        break
      case Tile.Track:
        rect(0, 0, 256, 256, '#827971')
        for (let j = 0; j < 3200; j++)
          rect(
            rand() * 256,
            rand() * 256,
            rand() * 6,
            rand() * 5,
            rand() > 0.5 ? '#b9b2a57a' : '#392d2680',
          )
        for (let x = 7; x < 250; x += 24) {
          rect(x, 22, 11, 214, '#483e38')
          rect(x, 22, 2, 214, '#8b7b63')
        }
        break
      case Tile.Clock:
        g.clearRect(0, 0, 256, 256)
        g.beginPath()
        g.arc(128, 128, 121, 0, Math.PI * 2)
        g.fillStyle = cream
        g.fill()
        g.save()
        g.globalCompositeOperation = 'destination-out'
        g.globalAlpha = 0.46
        g.fill()
        g.restore()
        for (let j = 0; j < 12; j++) {
          const a = (j * Math.PI) / 6
          line(
            128 + Math.cos(a) * 87,
            128 + Math.sin(a) * 87,
            128 + Math.cos(a) * 108,
            128 + Math.sin(a) * 108,
            8,
            dark,
          )
        }
        line(128, 128, 62, 91, 11, dark)
        line(128, 128, 189, 76, 8, dark)
        break
      case Tile.MillSign:
        rect(0, 0, 256, 256, '#843b32')
        text('ROTERS + BUDDENBERG', 201, 202, cream)
        break
      case Tile.Port:
        rect(0, 0, 256, 256, '#174071')
        text('RHEINHAFEN KREFELD', 193, 188, 'white')
        break
      case Tile.Stop:
        rect(0, 0, 256, 256, '#b73328')
        g.strokeStyle = cream
        g.lineWidth = 5
        g.strokeRect(12, 12, 232, 232)
        text('HALT', 155, 119, cream, 195)
        text('WERKVERKEHR', 213, 38, cream, 199)
        break
      case Tile.Entry:
        rect(0, 0, 256, 256, '#154474')
        text('KREFELD', 88, 89, 'white')
        text('CONTAINER TERMINAL', 138, 45, cream)
        text('← LKW', 223, 66, gold)
        break
      case Tile.Warning:
        rect(0, 0, 256, 256, gold)
        text('ACHTUNG', 94, 90, '#231d18')
        text('HAFENBAHN', 197, 81, '#231d18')
        break
      case Tile.Stripes:
        for (let x = -64; x < 300; x += 64) line(x, 256, x + 64, 0, 30, '#cf3327')
        break
      case Tile.Wheel:
        g.clearRect(0, 0, 256, 256)
        for (const [r, c] of [
          [121, '#171a1c'],
          [101, '#262626'],
          [72, '#979591'],
          [61, '#44413b'],
          [36, '#9b9b9a'],
        ] as const) {
          g.beginPath()
          g.arc(128, 128, r, 0, Math.PI * 2)
          g.fillStyle = c
          g.fill()
        }
        for (let j = 0; j < 8; j++)
          rect(
            122 + Math.cos((j * Math.PI) / 4) * 51,
            122 + Math.sin((j * Math.PI) / 4) * 51,
            12,
            12,
            '#b5b8b8',
          )
        break
      case Tile.Hopper:
        rect(0, 0, 256, 256, '#e1d8ce')
        for (let x = 8; x < 250; x += 48) {
          rect(x, 0, 7, 256, '#918375')
          rect(x, 0, 3, 256, '#eee6da')
        }
        rect(15, 61, 44, 58, '#6f6356')
        break
      case Tile.Loading:
        bricks(9, 4)
        for (let x = 13; x < 240; x += 122) {
          arch(x, 18, 108, 238, 53, '#392820')
          arch(x + 8, 28, 92, 228, 45, '#655342')
          rect(x + 50, 28, 4, 228, '#43372d')
        }
        break
      case Tile.Terminal:
        rect(0, 0, 256, 256, '#184e78')
        g.strokeStyle = cream
        g.lineWidth = 5
        g.strokeRect(12, 12, 232, 232)
        text('RHEINHAFEN', 96, 77, 'white', 205)
        text('KREFELD', 207, 103, cream, 204)
        break
      case Tile.Asphalt:
        rect(0, 0, 256, 256, '#dcdad6')
        for (let j = 0; j < 5200; j++) {
          const v = Math.floor(150 + rand() * 105)
          rect(
            rand() * 256,
            rand() * 256,
            1 + rand() * 1.8,
            1 + rand() * 1.8,
            `rgba(${v},${v},${v},.55)`,
          )
        }
        break
      case Tile.Pavers:
        rect(0, 0, 256, 256, '#a79f97')
        for (let y = 0; y < 256; y += 16)
          for (let x = -32; x < 256; x += 32) {
            const v = Math.floor(205 + rand() * 50)
            rect(x + ((y / 16) % 2) * 16 + 1, y + 1, 30, 14, `rgb(${v},${v - 5},${v - 9})`)
          }
        break
      case Tile.Blossom:
        // Leaves and petals. The gaps stay open through the alpha test.
        g.clearRect(0, 0, 256, 256)
        for (let j = 0; j < 760; j++) {
          const a = rand() * Math.PI * 2,
            d = Math.sqrt(rand()) * 112
          const v = Math.floor(120 + rand() * 135 - d * 0.22)
          const petal = rand() > 0.42
          g.save()
          g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d)
          g.rotate(rand() * Math.PI)
          g.beginPath()
          g.ellipse(0, 0, 7 + rand() * 5, 3.4 + rand() * 2.2, 0, 0, Math.PI * 2)
          g.fillStyle = petal ? '#fffdf0' : `rgb(${v - 62},${v - 18},${v - 92})`
          g.fill()
          g.restore()
        }
        break
      case Tile.Yield:
        g.clearRect(0, 0, 256, 256)
        for (const [r, c] of [
          [122, '#c22a24'],
          [79, '#f7f5ee'],
        ] as const) {
          g.beginPath()
          for (let k = 0; k < 3; k++) {
            const a = (k * 2 * Math.PI) / 3 + Math.PI / 2
            g.lineTo(128 + Math.cos(a) * r * 1.13, 104 + Math.sin(a) * r * 1.13)
          }
          g.closePath()
          g.fillStyle = c
          g.fill()
        }
        break
      case Tile.Circle:
      case Tile.KeepRight:
        g.clearRect(0, 0, 256, 256)
        for (const [r, c] of [
          [122, '#f4f4ef'],
          [114, '#1d5aa6'],
        ] as const) {
          g.beginPath()
          g.arc(128, 128, r, 0, Math.PI * 2)
          g.fillStyle = c
          g.fill()
        }
        for (let k = 0; k < (i === Tile.Circle ? 3 : 1); k++) {
          g.save()
          g.translate(128, 128)
          if (i === Tile.Circle) {
            g.rotate((k * Math.PI * 2) / 3)
            g.beginPath()
            g.arc(0, 0, 66, 0.35, 1.75)
            g.strokeStyle = 'white'
            g.lineWidth = 22
            g.stroke()
            g.rotate(0.3)
            g.translate(66, 0)
            g.rotate(Math.PI)
          } else {
            g.rotate(Math.PI / 4)
            rect(-68, -13, 100, 26, 'white')
            g.translate(36, 0)
            g.rotate(Math.PI / 2)
          }
          g.beginPath()
          g.moveTo(-32, 4)
          g.lineTo(0, -46)
          g.lineTo(32, 4)
          g.closePath()
          g.fillStyle = 'white'
          g.fill()
          g.restore()
        }
        break
      case Tile.Board:
        // Direction board of the junction: roundabout with its three main arms.
        rect(0, 0, 256, 256, '#f0c419')
        g.strokeStyle = '#1d1c18'
        g.lineWidth = 5
        g.strokeRect(9, 9, 238, 238)
        g.lineWidth = 15
        g.beginPath()
        g.arc(128, 150, 37, 0, Math.PI * 2)
        g.stroke()
        line(128, 187, 128, 238, 19, '#1d1c18')
        line(91, 150, 42, 150, 15, '#1d1c18')
        line(128, 113, 128, 78, 15, '#1d1c18')
        text('Uerdingen', 58, 41, '#1d1c18', 150)
        break
    }
    g.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  material.map = texture
  return material
}
