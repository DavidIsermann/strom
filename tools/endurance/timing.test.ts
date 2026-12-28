import { expect, it } from 'vitest'
import { toCsv, toTcx } from '../../src/exports'
import { connect, ftms, isolate, TestRide } from './rig'

isolate()

// The expected clock advances even if no JS callback runs during suspension.
it.each(['demo', 'trainer', 'reload'] as const)(
  'keeps the full wall-clock interval after suspension (%s)',
  async (scenario) => {
    const ride = new TestRide()
    const radio = scenario === 'trainer' ? await connect(ride) : undefined
    ride.start(radio ? 'trainer' : 'demo')
    radio?.channel.send(...ftms(200, 30))
    ride.step(1000)
    radio?.channel.send(...ftms(200, 30))
    if (scenario === 'reload') {
      ride.pause()
      await ride.write
    }
    ride.step(20000)
    expect(ride.phase).toBe('paused')
    const active = radio ? 5.5 : 1
    expect(ride.frame.seconds).toBe(active)
    await ride.write

    let resumed = ride
    if (scenario === 'reload') {
      // A second checkpoint while already paused must not reset the pause start.
      ride.dispose()
      await ride.write
      resumed = new TestRide()
      const [open] = await resumed.journal.list()
      resumed.recover(await resumed.journal.load(open.id))
    }
    resumed.step(3000)
    resumed.resume()
    radio?.channel.send(...ftms(150, 30))
    resumed.step(1000)
    const activity = (await resumed.finish())!
    expect(activity.entry.state.frame.seconds).toBe(active + 1)
    expect(Date.now() - activity.entry.startedAt).toBe(25000)
    const csv = toCsv(activity).trimEnd().split('\r\n').at(-1)!.split(',')
    const tcx = Array.from(toTcx(activity).matchAll(/<Time>(.*?)<\/Time>/g)).at(-1)!
    expect({
      pauses: activity.entry.pauses,
      csvUTC: csv[2],
      elapsed: Number(csv[4]),
      tcxUTC: tcx[1],
    }).toEqual({
      pauses: [{ at: active, duration: 24 - active }],
      csvUTC: new Date().toISOString(),
      elapsed: 25,
      tcxUTC: new Date().toISOString(),
    })
  },
)
