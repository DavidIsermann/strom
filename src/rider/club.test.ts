import {
  Color,
  Raycaster,
  Vector3,
  type DataTexture,
  type Mesh,
  type MeshStandardMaterial,
  type BufferGeometry,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { callSign, printDraft, raceNumber } from './club'
import { createJerseyPreview, type RiderStyle } from './index'
import { word } from './lettering'
import { Print, printUV } from './print'

describe('club lettering', () => {
  it('keeps an unfinished second word in the editor without printing spaces at either end', () => {
    const first = printDraft('  frei  ')
    expect(first).toBe('FREI ')
    expect(callSign(first)).toBe('FREI')
    expect(printDraft(first + 'Rad')).toBe('FREI RAD')
  })
  it('resolves fine contours without dropping subpixel strokes or bleeding across panels', () => {
    const sheet = new Print(4)
    sheet.band(80, 500, 0)
    sheet.fill(0xffffff, [0, 100, 0.28, 100, 0.28, 200, 0, 200])
    sheet.fill(0xffffff, [215, 100, 250, 100, 250, 200, 215, 200])
    const map = sheet.texture()
    const { data, width, height } = map.image
    const [u, v] = printUV(0, 150, 'back')
    const start = 4 * (Math.floor(v * height) * width + u * width)
    expect(data![start]).toBeGreaterThan(100)
    expect(data![start]).toBeLessThan(160)
    expect(data![start + 384 * 4]).toBe(0)
    map.dispose()
  })

  it('keeps German letters, initials and spaces and measures the expanded print', () => {
    expect(callSign('  ää  o\u0308.ü-9  ')).toBe('ÄÄ Ö.Ü-9')
    expect(callSign('groß + ẞ! 💨')).toBe('GROSS SS')
    expect(callSign('abcdefghijß123')).toBe('ABCDEFGHIJSS')
    expect(callSign('abcdefghijk 1')).toBe('ABCDEFGHIJK')
    expect(callSign('🛞@*/')).toBe('')
  })

  it('keeps up to four digits including leading zeroes', () => {
    expect(raceNumber('00-3 72')).toBe('0037')
    expect(raceNumber('0')).toBe('0')
    expect(raceNumber('0000')).toBe('0000')
    expect(raceNumber('-')).toBe('')
  })

  it('ignores malformed fields without coercing them to strings', () => {
    for (const raw of [null, undefined, {}, ['ABC'], 42, true]) {
      expect(callSign(raw)).toBe('')
      expect(raceNumber(raw)).toBe('')
    }
  })

  it('can print the full alphabet and digits with distinct outlines', () => {
    const sheet = new Print(4)
    const glyphs = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789.- ')
    const cells = glyphs.map((label, i) => {
      // Use whole-pixel spacing so an identical glyph cannot pass by shifting a fraction of a pixel.
      const x = (i % 7) * 54 - 162,
        y = 520 - Math.floor(i / 7) * 72
      word(sheet, label, x, y, 35, 38, 0xffffff, 1, 0)
      return printUV(x, y, 'back')
    })
    const map = sheet.texture()
    const { width, height, data } = map.image
    const outlines = cells.map(([u, v]) => {
      const buffer = Buffer.alloc(80 * 110)
      for (let j = 0; j < 110; j++) {
        const row = Math.round(v * height) + j - 45
        const offset = row * width + Math.round(u * width) - 40
        for (let i = 0; i < 80; i++) buffer[80 * j + i] = data![4 * (offset + i)]
      }
      return buffer.toString('base64')
    })
    expect(new Set(outlines).size).toBe(glyphs.length)
    map.dispose()
  })
})

const style: RiderStyle = {
  kit: 'club',
  jersey: '#123d54',
  trimColor: '#f99b50',
  bike: '#ffffff',
  helmet: '#ffffff',
  skin: '#bd7855',
  build: 'regular',
  wheels: 'aero',
}

function swatch(fields: Partial<RiderStyle> = {}) {
  const { root, dispose } = createJerseyPreview({ ...style, ...fields })
  const shirt = root.getObjectByName('Jersey, pockets and binding') as Mesh<
    BufferGeometry,
    MeshStandardMaterial
  >
  const map = shirt.material.map as DataTexture
  const { width, height, data } = map.image
  const sample = (x: number, y: number, panel: 'front' | 'back' = 'back') => {
    const [u, v] = printUV(x, y, panel)
    const i = 4 * (Math.floor(v * height) * width + Math.floor(u * width))
    return (data![i] << 16) | (data![i + 1] << 8) | data![i + 2]
  }
  return { map, sample, dispose }
}

describe('club jersey', () => {
  it('keeps plain and club colours independent without duplicating matching fabric textures', () => {
    const original = swatch()
    const alternate = swatch({ jersey: '#ff00bb', clubColor: style.jersey })
    const printed = swatch({ clubColor: '#ff00bb' })
    const plain = swatch({ kit: 'solid', clubColor: '#ff00bb' })
    const otherPlain = swatch({ kit: 'solid' })
    expect(alternate.map === original.map).toBe(true)
    expect(printed.map === original.map).toBe(false)
    expect(plain.map === otherPlain.map).toBe(true)
    for (const shirt of [original, alternate, printed, plain, otherPlain]) shirt.dispose()
  })
  it('covers the gap at the hips beneath the fitted gripper in the riding view', () => {
    const shirt = createJerseyPreview({ ...style, athlete: 'woman' })
    const cloth = shirt.root.getObjectByName('Jersey, pockets and binding')!
    // Trace upwards through the turned edge at each hip. Stop before the
    // ray reaches the inside of the opposite panel of the double-sided preview.
    const direction = new Vector3(0, 0.6, -0.8)
    for (const side of [-1, 1])
      for (let mm = 149; mm <= 157; mm++) {
        const origin = new Vector3(0.001 * mm * side, 0.078, 0.06).addScaledVector(direction, -0.05)
        const ray = new Raycaster(origin, direction, 0, 0.064)
        ray.ray.applyMatrix4(cloth.matrixWorld)
        expect(ray.intersectObject(cloth, false).length).toBeGreaterThan(0)
      }
    shirt.dispose()
  })

  it('matches the printed bands across both side seams', () => {
    const shirt = swatch()
    for (const x of [-180, 180]) {
      for (let y = 130; y < 388; y++) {
        expect(shirt.sample(x, y, 'back')).toBe(shirt.sample(-x, y, 'front'))
      }
    }
    shirt.dispose()
  })

  it('shares only equivalent, live prints across fittings', () => {
    const first = swatch({ callsign: '  weiß!', raceNumber: '00-7' })
    const same = swatch({ callsign: 'WEISS', raceNumber: '007', jersey: '#123D54', athlete: 'woman' })
    expect(first.map === same.map).toBe(true)
    const freed = vi.spyOn(first.map, 'dispose')
    const before = Buffer.from(same.map.image.data!.buffer)
    first.dispose()
    for (const fields of [
      { jersey: '#223355' },
      { trimColor: '#fac231' },
      { callsign: 'WR' },
      { raceNumber: '7' },
    ]) {
      const other = swatch({ callsign: 'WEISS', raceNumber: '007', ...fields })
      expect(other.map === same.map).toBe(false)
      expect(before.equals(Buffer.from(other.map.image.data!.buffer))).toBe(false)
      other.dispose()
    }
    expect(freed).not.toHaveBeenCalled()
    same.dispose()
    expect(freed).toHaveBeenCalledOnce()
    const fresh = swatch({ callsign: 'WEISS', raceNumber: '007' })
    expect(fresh.map === first.map).toBe(false)
    fresh.dispose()
  })

  it('uses the same default accent for a missing or invalid dye and never reuses a solid print', () => {
    const plain = swatch({ kit: 'solid' })
    const implicit = swatch({ trimColor: undefined })
    const malformed = swatch({ trimColor: 'n/a' })
    expect(implicit.map === malformed.map).toBe(true)
    expect(implicit.map === plain.map).toBe(false)
    for (const shirt of [plain, implicit, malformed]) shirt.dispose()
  })

  it('prints either or both fields above the pocket openings', () => {
    const impressions = new Set<string>()
    for (const callsign of ['', 'A.B-Ö'])
      for (const raceNumber of ['', '0']) {
        const shirt = swatch({ callsign, raceNumber })
        const samples = []
        for (let y = 315; y < 470; y += 4) {
          for (let x = -90; x < 90; x += 4) samples.push(shirt.sample(x, y))
        }
        // Even the unpersonalised back carries a light mark on the dark dye.
        expect(samples.some((rgb) => rgb >> 16 > 225)).toBe(true)
        impressions.add(samples.join())
        shirt.dispose()
      }
    expect(impressions.size).toBe(4)
  })

  it.each(['#000000', '#ffffff', '#777777', '#ff3820'])(
    'retains contrasting type with matching %s dyes',
    (jersey) => {
      const shirt = swatch({ jersey, trimColor: jersey, raceNumber: '88' })
      const values = []
      for (let y = 355; y < 430; y += 3) {
        for (let x = -60; x < 60; x += 3) {
          const c = new Color(shirt.sample(x, y))
          values.push(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b)
        }
      }
      values.sort((a, b) => a - b)
      const decile = values.length / 10
      expect((values[9 * decile] + 0.05) / (values[decile] + 0.05)).toBeGreaterThan(4.5)
      shirt.dispose()
    },
  )
})
