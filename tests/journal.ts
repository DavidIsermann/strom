import type { Page } from '@playwright/test'
import type { Entry } from '../src/storage/journal'
import type { RideFrame } from '../src/ride'

type Chunk = { id: string; start: number; samples: RideFrame[] }

export async function journal(page: Page): Promise<[Entry[], Chunk[]]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('strom-local')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const tx = db.transaction(['rides', 'chunks'])
      return (await Promise.all(
        ['rides', 'chunks'].map(
          (name) =>
            new Promise<unknown[]>((resolve, reject) => {
              const req = tx.objectStore(name).getAll()
              req.onsuccess = () => resolve(req.result)
              req.onerror = () => reject(req.error)
            }),
        ),
      )) as [Entry[], Chunk[]]
    } finally {
      db.close()
    }
  })
}

/** Add a synthetic activity in the test browser after the app has prepared its store. */
export async function insertRide(page: Page, entry: Entry, samples: readonly RideFrame[]) {
  await page.evaluate(
    async ({ entry, samples }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('strom-local')
        open.onsuccess = () => resolve(open.result)
        open.onerror = () => reject(open.error)
      })
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['rides', 'chunks'], 'readwrite')
          tx.oncomplete = () => resolve()
          tx.onabort = () => reject(tx.error)
          tx.objectStore('rides').add(entry)
          tx.objectStore('chunks').add({ id: entry.id, start: 0, samples })
        })
      } finally {
        db.close()
      }
    },
    { entry, samples },
  )
}
