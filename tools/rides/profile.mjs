import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const folder = process.argv[2] ?? process.env.STROM_REPORT
const name = process.argv[3] ?? 'city'
if (!folder) throw Error('node tools/rides/profile.mjs FOLDER [COURSE]')
const file = async (extension) => JSON.parse(await readFile(join(folder, name + extension), 'utf8'))
const { frameGaps, cpu, warmup, startedAt } = await file('.json')
const { startTime, samples, timeDeltas, nodes } = await file('.cpuprofile')
if (!Number.isFinite(cpu?.origin)) throw Error('Missing NavigationStart')
const stack = new Map()
const parent = new Map()
for (const node of nodes) {
  stack.set(node.id, node.callFrame.functionName || '[anonymous]')
  for (const id of node.children ?? []) parent.set(id, node.id)
}
function path(id) {
  const parts = []
  for (let i = 0; i < 9 && id; i++, id = parent.get(id)) parts.push(stack.get(id))
  return parts.reverse().join(' > ')
}
// CDP gives the profile timestamps in microseconds on the monotonic clock,
// NavigationStart in seconds and window.performance.now() relative to it in ms.
let t = startTime / 1000 - cpu.origin * 1000
const timeline = timeDeltas.map((delta) => (t += delta / 1000))
function describe(start, length, label) {
  const counts = new Map()
  let sampled = 0
  let longest = 0
  for (let i = 0; i < samples.length; i++) {
    if (timeline[i] < start) continue
    if (timeline[i] >= start + length) break
    const id = samples[i]
    counts.set(id, (counts.get(id) ?? 0) + 1)
    sampled++
    longest = Math.max(longest, timeDeltas[i] / 1000)
  }
  console.log(label, { length, sampled, longest })
  for (const [id, n] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5))
    console.log(Math.round((n / sampled) * 100) + '%', path(id))
}
console.log(name, 'time range in ms', Math.round(timeline[0]), Math.round(timeline.at(-1)))
if (!frameGaps.length) describe(startedAt ?? timeline[0], warmup, 'Startup')
for (const gap of frameGaps)
  describe(gap.start, gap.dt, gap.at + ' m · ' + gap.submitted + ' ms of draw time')
