/** Playwright's "chrome" channel can invoke /opt/google/chrome directly,
 * skipping a local launcher. An explicit software run always wins. */
export function graphicsArgs(args = ['--enable-gpu'], env = process.env) {
  const software = env.SOFTWARE === '1'
  if (!software && env.STROM_VULKAN !== '1') return args
  const rest = args.filter(
    (a) =>
      !/^--(?:use-angle=|use-gl=|enable-gpu$|ignore-gpu-blocklist$|enable-unsafe-swiftshader$|disable-gpu-compositing$)/.test(
        a,
      ),
  )
  return software
    ? [
        ...rest,
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--disable-gpu-compositing',
      ]
    : [...rest, '--enable-gpu', '--use-angle=vulkan']
}
