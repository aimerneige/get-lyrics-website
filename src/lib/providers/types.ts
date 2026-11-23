export interface TrackQuery {
  title: string
  artist?: string
  album?: string
  /** seconds */
  duration?: number | null
}

export interface LyricsResult {
  /** Globally unique: `${provider}:${id}` */
  key: string
  provider: string
  id: string
  title: string
  artist: string
  album: string
  /** seconds */
  duration: number | null
  instrumental: boolean
  plainLyrics: string | null
  syncedLyrics: string | null
  /** Provider supplied word-level timing data (LRCLIB YAML lyricsfile) */
  lyricsfile: string | null
  hasWordSync: boolean
}

/**
 * A lyrics source. To add a source (e.g. NetEase / QQ Music / Musixmatch,
 * as wrapped by projects like sunamu), implement this interface and register it
 * in `providers/index.ts`. Sources without CORS support need a small proxy.
 */
export interface LyricsProvider {
  id: string
  name: string
  homepage: string
  search(query: TrackQuery, signal?: AbortSignal): Promise<LyricsResult[]>
}

export class ProviderError extends Error {
  constructor(
    public code: 'network' | 'rate-limit' | 'http' | 'timeout',
    public retryAfter?: number,
    message?: string,
  ) {
    super(message ?? code)
  }
}
