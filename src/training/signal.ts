// Visual check of incoming watt packets, separate from one-second ride samples.
// Only a short volatile time window. A gap must not turn into a zero reading.
export const signalWindowMs = 15_000
const capacity = 512
type Point = { at: number; watts: number }
export class PowerTrace {
  private ring: Point[] = []
  private cursor = 0

  push(at: number, watts: number) {
    this.ring[this.cursor] = { at, watts }
    this.cursor = (this.cursor + 1) % capacity
  }
  clear() {
    this.ring.length = 0
    this.cursor = 0
  }
  view(now: number) {
    const dots: { age: number; watts: number }[] = []
    let max = 0
    for (let i = 1; i <= this.ring.length; i++) {
      const point = this.ring[(this.cursor - i + capacity) % capacity]
      const age = now - point.at
      if (age >= signalWindowMs) break
      if (age < 0) continue
      dots.push({ age, watts: point.watts })
      max = Math.max(max, point.watts)
    }
    const last = this.ring[(this.cursor + capacity - 1) % capacity]
    return { dots, max, lastMs: last && Math.max(0, now - last.at), limited: dots.length === capacity }
  }
}
