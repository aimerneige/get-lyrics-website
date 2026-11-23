import { cacheGet, cacheSet } from './cache'
import { normalize, rank, type RankedResult } from './match'
import { providers, type LyricsResult, type TrackQuery } from './providers'

export interface SearchOutcome {
  results: RankedResult[]
  fromCache: boolean
}

function cacheKey(q: TrackQuery, providerId: string): string {
  return `search:v1:${providerId}:${normalize(q.title)}|${normalize(q.artist)}`
}

export async function searchLyrics(q: TrackQuery, signal?: AbortSignal): Promise<SearchOutcome> {
  let allCached = true
  let firstError: unknown = null
  const lists = await Promise.all(
    providers.map(async (p) => {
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
        firstError ??= e
        return [] as LyricsResult[]
      }
    }),
  )
  const merged = lists.flat()
  if (!merged.length && firstError) throw firstError
  return { results: rank(merged, q), fromCache: allCached }
}
