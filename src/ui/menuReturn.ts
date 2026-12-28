import { useLayoutEffect, useRef, type RefObject } from 'react'
import { LanePainter, type Band, type Light } from './lanes'

/** The start page stays mounted behind the other menu pages, so that its film stays loaded. A page
 * that opens or closes passes its lanes on by itself. The start page has to do it here. */
type Lanes = { painter: LanePainter; shape: Band[]; light: Light | null }

/** Leave the lanes to the page that opens now. They may still be on their way. */
export function handOver({ painter, shape, light }: Lanes) {
  painter.stop()
  // Rest behind the other page. This also starts the clock of an unfinished swipe again.
  painter.show(shape, light, 0)
}

/** The rider is already moving on. The lanes belong to the swipe or the opening that follows. */
export function settle({ painter, shape, light }: Lanes) {
  if (painter.morphing) painter.show(shape, light, 0)
}

/** Let the lanes flow back out of the page that has just closed. */
export function takeBack({ painter, shape, light }: Lanes, canvas: HTMLCanvasElement) {
  // A new painter starts with the shape that was left behind.
  const left = new LanePainter(canvas)['now']
  if (left) painter.show(left, light, 0)
  painter.show(shape, light, 700)
}

/** What lies over the start page: nothing, a page the film shines through, or a solid one. */
export type Away = '' | 'glass' | 'page'

/** Call it after the effects that create and resize the painter. `data-back` tells home.css what has
 * just closed, so the page can enter again. The first entry from the welcome page keeps its own,
 * longer opening. */
export function useMenuReturn(
  page: RefObject<HTMLElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  away: Away,
  welcome: boolean,
  lanes: () => Lanes,
) {
  const before = useRef(away)
  useLayoutEffect(() => {
    if (welcome) {
      page.current!.removeAttribute('data-back')
      settle(lanes())
    }
    const closed = before.current
    before.current = away
    // Two pages that follow each other pass the lanes on between them.
    if (!closed === !away) return
    if (away) handOver(lanes())
    else if (!welcome) {
      page.current!.setAttribute('data-back', closed)
      takeBack(lanes(), canvas.current!)
    }
  })
}
