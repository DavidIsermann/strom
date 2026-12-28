// node tools/welcome/cut.mjs [clips] [target]
// Joins the rendered shots to a film that runs in a loop, and saves its first picture as poster.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { FADE, SECONDS, shots } from './shots.mjs'

const clips = process.argv[2] ?? join(homedir(), '.cache/strom-welcome/clips')
const target = process.argv[3] ?? 'public/scenes'
const grade = 'curves=all=0/0 0.2/0.18 0.5/0.505 0.8/0.83 1/1,vibrance=intensity=0.08'
const even = 'fps=30,settb=1/30,scale=1920:1080:flags=lanczos,format=yuv420p'
const ff = (...args) =>
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' })

// One part per shot, from the end of its first dissolve to the end of its last. Only two clips are
// open at a time, which keeps the memory small. The last shot dissolves into the first.
const work = mkdtempSync(join(tmpdir(), 'strom-welcome-'))
try {
  const parts = shots.map(({ id }, i) => {
    const next = shots[(i + 1) % shots.length].id
    const part = join(work, i + '.mp4')
    const graph = [
      `[0]trim=${FADE}:${SECONDS},setpts=PTS-STARTPTS,${even}[a]`,
      `[1]trim=0:${FADE},setpts=PTS-STARTPTS,${even}[b]`,
      `[a][b]xfade=duration=${FADE}:offset=${(SECONDS - 2 * FADE).toFixed(3)},${grade},format=yuv420p[film]`,
    ]
    ff(
      ...['-i', join(clips, id + '.mp4'), '-i', join(clips, next + '.mp4')],
      ...['-filter_complex', graph.join(';'), '-map', '[film]', '-an'],
      ...['-frames:v', String(Math.round((SECONDS - FADE) * 30)), '-threads', '4'],
      ...['-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-maxrate', '8M', '-bufsize', '12M'],
      ...['-g', '60', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709'],
      ...['-color_trc', 'bt709', '-video_track_timescale', '15360', part],
    )
    return part
  })
  const list = join(work, 'list.txt')
  writeFileSync(list, parts.map((part) => `file '${part}'`).join('\n'))
  const film = join(target, 'auftakt.mp4')
  ff('-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', film)
  ff('-i', film, '-frames:v', '1', '-quality', '82', join(target, 'auftakt.webp'))
} finally {
  rmSync(work, { recursive: true })
}
