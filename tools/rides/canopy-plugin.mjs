// Instrument factory results in this test build only. This includes nested
// groups (the port, for example), without touching the application or its API.
const factories = new Map([
  ['trees/index.ts', 'createTrees'],
  ['grunewald/render.ts', 'render'],
  ['nordgruen/render.ts', 'renderTrees'],
  ['krefeld/grove.ts', 'createGrove'],
  ['world/film/index.ts', 'createFilm'],
])

export const canopyPlugin = {
  name: 'strom:canopy',
  enforce: 'pre',
  transform(src, id) {
    const key = id.replaceAll('\\', '/').split('?', 1)[0].split('/src/').pop()
    const name = factories.get(key)
    if (!name) return
    const signature = 'export function ' + name + '('
    if (!src.includes(signature)) throw Error('Canopy test needs ' + name + ' in ' + id)
    const instrument = name === 'createFilm' ? 'film' : 'trees'
    return (
      src.replace(signature, 'function originalFactory(') +
      '\n' +
      signature +
      '...args) {return globalThis.stromCanopy.' +
      instrument +
      '(originalFactory(...args))}\n'
    )
  },
}
