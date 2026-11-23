import { ProviderError, type LyricsProvider, type LyricsResult } from './types'

const API = 'https://lrclib.net/api'
// LRCLIB asks clients to identify themselves. Browsers can't set User-Agent,
// but LRCLIB explicitly allows this header through CORS.
const CLIENT = `get-lyrics-website/${__APP_VERSION__}`

interface LrclibRecord {
  id: number
  trackName: string
  artistName: string
  albumName: string | null
  duration: number | null
  instrumental: boolean
  plainLyrics: string | null
  syncedLyrics: string | null
  hasWordSync?: boolean
  lyricsfile?: string | null
}

function toResult(r: LrclibRecord): LyricsResult {
  return {
    key: `lrclib:${r.id}`,
    provider: 'lrclib',
    id: String(r.id),
    title: r.trackName ?? '',
    artist: r.artistName ?? '',
    album: r.albumName ?? '',
    duration: typeof r.duration === 'number' ? r.duration : null,
    instrumental: !!r.instrumental,
    plainLyrics: r.plainLyrics || null,
    syncedLyrics: r.syncedLyrics || null,
    lyricsfile: r.lyricsfile || null,
    hasWordSync: !!r.hasWordSync,
  }
}

async function request(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<LrclibRecord[]> {
  const url = `${API}${path}?${new URLSearchParams(params)}`
  const timeout = AbortSignal.timeout(20000)
  const merged = signal ? AbortSignal.any([signal, timeout]) : timeout
  let res: Response
  try {
    res = await fetch(url, { headers: { 'Lrclib-Client': CLIENT }, signal: merged })
  } catch (e) {
    if ((e as Error).name === 'AbortError' && signal?.aborted) throw e
    if (timeout.aborted) throw new ProviderError('timeout')
    throw new ProviderError('network')
  }
  if (res.status === 404) return []
  if (res.status === 429) {
    const ra = Number(res.headers.get('retry-after'))
    throw new ProviderError('rate-limit', isFinite(ra) && ra > 0 ? ra : undefined)
  }
  if (!res.ok) throw new ProviderError('http', undefined, `HTTP ${res.status}`)
  const data = await res.json()
  return Array.isArray(data) ? data : data ? [data] : []
}

export const lrclib: LyricsProvider = {
  id: 'lrclib',
  name: 'LRCLIB',
  homepage: 'https://lrclib.net',
  async search(q, signal) {
    const title = q.title.trim()
    const artist = q.artist?.trim() ?? ''
    // Run a structured search and a free-text search in parallel; the latter
    // rescues tracks whose tags are formatted differently in the database.
    const jobs: Promise<LrclibRecord[]>[] = []
    if (artist) jobs.push(request('/search', { track_name: title, artist_name: artist }, signal))
    else jobs.push(request('/search', { track_name: title }, signal))
    jobs.push(request('/search', { q: [title, artist].filter(Boolean).join(' ') }, signal))

    const settled = await Promise.allSettled(jobs)
    const seen = new Map<number, LrclibRecord>()
    let firstError: unknown = null
    for (const s of settled) {
      if (s.status === 'fulfilled') {
        for (const r of s.value) if (!seen.has(r.id)) seen.set(r.id, r)
      } else if (!firstError) {
        firstError = s.reason
      }
    }
    if (!seen.size && firstError) throw firstError
    return [...seen.values()].map(toResult)
  },
}

