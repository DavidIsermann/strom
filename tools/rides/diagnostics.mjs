/** A failed GL program need not throw a JS error. Chrome can also emit
 * WebGL errors as warnings while the rest of the world keeps drawing. */
export function captureError(errors, item) {
  const message = item.text()
  if (
    item.type() === 'error' ||
    /\bWebGL(?:2)?:\s*(?:INVALID_|OUT_OF_MEMORY|CONTEXT_LOST)|\bGL_INVALID_|Shader Error|VALIDATE_STATUS false|program not valid/i.test(
      message,
    )
  ) {
    const snippet = message.slice(0, 650)
    if (!errors.includes(snippet)) errors.push(snippet)
  }
}
