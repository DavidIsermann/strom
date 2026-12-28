export interface LinkEvents {
  /** The other side can be reached. May be called again after `lost`, never after `close`. */
  open(): void
  message(text: string): void
  /** The connection is down. A link that recovers by itself calls `open` again. With `final` it never
   * will, and the joint ride is over. */
  lost(final?: boolean): void
}

/** One ordered, reliable text channel. */
export interface Link {
  /** Joins exactly two and only once, so nobody else can come after a goodbye. */
  readonly pair?: boolean
  send(text: string): void
  /** Should still deliver what was sent before, so that a `bye` arrives. */
  close(): void
}

/** Opens nothing until it is called. */
export type OpenLink = (on: LinkEvents) => Link
