import { apiGet, apiState } from '../api'
import type { LyricsProvider, LyricsResult } from './types'

interface NeteaseSong {
  id: number
  title: string
  artist: string
  album: string
  duration: number | null
  lrc: string | null
  tlyric: string | null
  romalrc: string | null
  instrumental: boolean
  credits: { lyric: string | null; translation: string | null; romaji: string | null }
}

const HAS_STAMP = /^\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/m

/**
 * NetEase Cloud Music, reached through our own server (server/index.mjs)
 * because NetEase doesn't allow browser CORS. Provides human-made Chinese
 * translations and romaji — never machine translation.
 */
export const netease: LyricsProvider = {
  id: 'netease',
  name: 'NetEase Cloud Music',
  homepage: 'https://music.163.com',
  isEnabled: () => apiState.value === 'ready',
  async search(q, signal) {
    const { songs } = await apiGet<{ songs: NeteaseSong[] }>(
      'netease/search',
      { title: q.title.trim(), artist: q.artist?.trim() ?? '', limit: '6' },
      signal,
    )
    return songs.map((s): LyricsResult => {
      const synced = s.lrc && HAS_STAMP.test(s.lrc) ? s.lrc : null
      const plain = s.lrc && !synced ? s.lrc : null
      return {
        key: `netease:${s.id}`,
        provider: 'netease',
        id: String(s.id),
        title: s.title,
        artist: s.artist,
        album: s.album,
        duration: s.duration,
        instrumental: s.instrumental,
        plainLyrics: plain,
        syncedLyrics: synced,
        lyricsfile: null,
        hasWordSync: false,
        translation: s.tlyric,
        romaji: s.romalrc,
        credits: s.credits,
      }
    })
  },
}
