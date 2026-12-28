import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { LanePainter, measure, type Band, type Light, type Size } from './lanes'

/** The current size of the window. Keeps the object while nothing changed. */
export function refit(size: Size, width: number, height: number) {
  return size.width === width && size.height === height ? size : measure(width, height)
}

/** Every menu page is a full-window dialog with its own lane canvas and the design scale. */
export function useLanePage(layout?: (size: Size) => Size) {
  const page = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const painter = useRef<LanePainter | null>(null)
  const [viewport, setSize] = useState(() => measure(innerWidth, innerHeight))
  const size = useMemo(() => layout?.(viewport) ?? viewport, [layout, viewport])
  useLayoutEffect(() => {
    const dialog = page.current!
    const lanes = new LanePainter(canvas.current!)
    painter.current = lanes
    // A page hidden behind the 3D review keeps its state but hears no resize events.
    setSize((old) => refit(old, innerWidth, innerHeight))
    dialog.showModal()
    return () => {
      lanes.stop()
      dialog.close()
    }
  }, [])
  // The labels use the same pixels, so the drawing must never be stretched to another size.
  useLayoutEffect(() => {
    const { style } = canvas.current!
    style.width = size.width + 'px'
    style.height = size.height + 'px'
  }, [size])
  useEffect(() => {
    const fit = () => setSize((old) => refit(old, innerWidth, innerHeight))
    // Moving between screens can change the pixel ratio without a resize.
    let resolution = matchMedia(`(resolution: ${devicePixelRatio}dppx)`)
    const density = () => {
      resolution.removeEventListener('change', density)
      resolution = matchMedia(`(resolution: ${devicePixelRatio}dppx)`)
      resolution.addEventListener('change', density)
      painter.current?.refitDensity()
    }
    resolution.addEventListener('change', density)
    window.addEventListener('resize', fit)
    return () => {
      window.removeEventListener('resize', fit)
      resolution.removeEventListener('change', density)
    }
  }, [])
  return { page, canvas, painter, size }
}

/** Shows a shape and its light. The first shape grows out of the page that was open before. */
export function useLaneShape(
  painter: RefObject<LanePainter | null>,
  size: Size,
  bands: Band[],
  light: Light | null,
  duration?: number,
) {
  const seen = useRef<{ lanes?: LanePainter; size?: Size }>({})
  const time = useRef(duration)
  time.current = duration
  const shine = useRef(light)
  shine.current = light
  useLayoutEffect(() => {
    const lanes = painter.current!
    const { lanes: before, size: old } = seen.current
    seen.current = { lanes, size }
    if (before !== lanes || old !== size) lanes.resize(size.width, size.height)
    const ms = before !== lanes ? (time.current ?? 850) : old !== size ? 0 : (time.current ?? 550)
    lanes.show(bands, shine.current, ms)
  }, [painter, size, bands])
  useEffect(() => painter.current?.shine(light), [painter, light])
}
