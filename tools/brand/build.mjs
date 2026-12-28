// node tools/brand/build.mjs
// Writes the Strom mark. Edit the numbers in geometry.mjs, never the generated SVG files.
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { defs, lanes, large, riderPath, slant, small, strokes } from './geometry.mjs'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const tile =
  '<radialGradient id="n" cx=".34" cy=".16" r="1.05"><stop stop-color="#25352f"/><stop offset=".55" stop-color="#141c1a"/><stop offset="1" stop-color="#0b100f"/></radialGradient>'
const icon = (mark, fit, over = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none"><defs>${defs(mark)}${tile}</defs>` +
  `<rect width="512" height="512" rx="120" fill="url(#n)"/><g transform="${fit}">${strokes(mark)}${over}</g></svg>\n`

const rider = riderPath(await readFile(here('rider.txt'), 'utf8'))
await writeFile(here('../../public/strom.svg'), icon(large, 'translate(17 21) scale(.92)', rider))
// The welcome page shows the mark on the open world, cropped to the drawing and without a tile.
await writeFile(
  here('../../public/strom-marke.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="60 34 384 412" fill="none"><defs>${defs(large)}</defs>` +
    `<g transform="translate(17 21) scale(.92)">${strokes(large)}${rider}</g></svg>\n`,
)
await writeFile(here('../../public/strom-klein.svg'), icon(small, 'translate(-2 0)'))
// The header in src/ui/shared.tsx uses the same three lanes without a tile.
console.log(slant(small))
console.log(lanes(small).join('\n'))
