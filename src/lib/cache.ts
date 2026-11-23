import { createStore, get, set, del, keys, clear } from 'idb-keyval'

/**
 * Client-side lyrics cache (IndexedDB). Search responses are stored per
 * normalised query so repeated look-ups are instant and work offline.
 */
const TTL = 7 * 24 * 3600 * 1000
const store = typeof indexedDB !== 'undefined' ? createStore('get-lyrics', 'cache') : null
const memory = new Map<string, { t: number; v: unknown }>()

interface Entry<T> {
  t: number
  v: T
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const hit = memory.get(key)
  if (hit && Date.now() - hit.t < TTL) return hit.v as T
  if (!store) return null
  try {
    const e = (await get(key, store)) as Entry<T> | undefined
    if (!e) return null
    if (Date.now() - e.t > TTL) {
      void del(key, store)
      return null
    }
    memory.set(key, e)
    return e.v
  } catch {
    return null
  }
}

export async function cacheSet<T>(key: string, value: T): Promise<void> {
  const e = { t: Date.now(), v: value }
  memory.set(key, e)
  if (!store) return
  try {
    await set(key, e, store)
  } catch {
    /* quota or private mode: memory cache still works */
  }
}

export async function cacheCount(): Promise<number> {
  if (!store) return memory.size
  try {
    return (await keys(store)).length
  } catch {
    return memory.size
  }
}

export async function cacheClear(): Promise<void> {
  memory.clear()
  if (store) await clear(store).catch(() => {})
}
