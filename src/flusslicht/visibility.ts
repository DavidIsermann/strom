/** The plane fills the frustum even on dry land. Test the actual water draw,
 * after the opaque world, without a depth pre-pass or a blocking readback. */
export function waterVisibility() {
  let gl: WebGL2RenderingContext | undefined
  let query: WebGLQuery | null = null
  let active = false,
    pending = false,
    visible = true,
    skip = 0

  function release() {
    gl?.canvas?.removeEventListener('webglcontextlost', release)
    if (gl && query) gl.deleteQuery(query)
    gl = undefined
    query = null
    active = pending = false
    visible = true
    skip = 0
  }

  return {
    visible(context: WebGLRenderingContext | WebGL2RenderingContext) {
      if (!('createQuery' in context)) return true
      if (gl !== context) {
        release()
        gl = context
        gl.canvas?.addEventListener('webglcontextlost', release)
      }
      if (pending && query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        visible = Boolean(gl.getQueryParameter(query, gl.QUERY_RESULT))
        pending = false
        skip = visible ? 7 : 0
      }
      return visible
    },
    begin() {
      if (!gl || pending) return
      if (skip > 0) {
        skip--
        return
      }
      query ??= gl.createQuery()
      if (!query) return
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, query)
      active = true
    },
    end() {
      if (!active || !gl) return
      gl.endQuery(gl.ANY_SAMPLES_PASSED)
      active = false
      pending = true
    },
    dispose: release,
  }
}
