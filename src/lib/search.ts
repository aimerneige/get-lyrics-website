import { apiChecked } from './api'
import { cacheGet, cacheSet } from './cache'
import { normalize, rank, type RankedResult } from './match'
import { providers, type LyricsResult, type TrackQuery } from './providers'

export interface SearchOutcome {
  results: RankedResult[]
  fromCache: boolean
  /** Per-provider failures that didn't abort the whole search */
  failures: { provider: string; error: unknown }[]
}

function cacheKey(q: TrackQuery, providerId: string): string {
  return `search:v1:${providerId}:${normalize(q.title)}|${normalize(q.artist)}`
}

export async function searchLyrics(q: TrackQuery, signal?: AbortSignal): Promise<SearchOutcome> {
  // Don't race the startup check of the optional server
  await apiChecked
  const active = providers.filter((p) => p.isEnabled?.() ?? true)
  let allCached = true
  const failures: SearchOutcome['failures'] = []
  const lists = await Promise.all(
    active.map(async (p) => {
      const key = cacheKey(q, p.id)
      const cached = await cacheGet<LyricsResult[]>(key)
      if (cached) return cached
      allCached = false
      try {
        const res = await p.search(q, signal)
        void cacheSet(key, res)
        return res
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw e
        failures.push({ provider: p.id, error: e })
        return [] as LyricsResult[]
      }
    }),
  )
  const merged = lists.flat()
  if (!merged.length && failures.length) throw failures[0].error
  return { results: rank(merged, q), fromCache: allCached, failures }
}
