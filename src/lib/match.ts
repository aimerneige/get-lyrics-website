import type { LyricsResult, TrackQuery } from './providers'

/** Normalise a title/artist for fuzzy comparison. */
export function normalize(s: string | undefined | null): string {
  return (s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[([{【「『].*?[)\]}】」』]/g, ' ') // (feat. …), [Remastered], 【…】
    .replace(/\b(feat|ft|featuring)\.?\s.*$/, ' ')
    .replace(/[\s\p{P}\p{S}]+/gu, '')
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>()
  if (s.length < 2) {
    if (s) m.set(s, 1)
    return m
  }
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2)
    m.set(g, (m.get(g) ?? 0) + 1)
  }
  return m
}

/** Sørensen–Dice similarity in [0, 1]. */
export function similarity(a: string, b: string): number {
  const x = normalize(a)
  const y = normalize(b)
  if (!x && !y) return 1
  if (!x || !y) return 0
  if (x === y) return 1
  if (x.includes(y) || y.includes(x)) return 0.85 * (Math.min(x.length, y.length) / Math.max(x.length, y.length)) + 0.15
  const A = bigrams(x)
  const B = bigrams(y)
  let inter = 0
  let total = 0
  for (const [, n] of A) total += n
  for (const [g, n] of B) {
    total += n
    inter += Math.min(n, A.get(g) ?? 0)
  }
  return (2 * inter) / total
}

export interface RankedResult extends LyricsResult {
  score: number
  /** seconds difference vs. query duration, when both known */
  durationDelta: number | null
}

export function rank(results: LyricsResult[], q: TrackQuery): RankedResult[] {
  return results
    .map((r) => {
      const title = similarity(q.title, r.title)
      const artist = q.artist ? similarity(q.artist, r.artist) : 0.5
      const album = q.album ? similarity(q.album, r.album) : 0.5
      const delta = q.duration && r.duration ? r.duration - q.duration : null
      let dur = 0.5
      if (delta != null) {
        const d = Math.abs(delta)
        dur = d <= 2 ? 1 : d >= 20 ? 0 : 1 - (d - 2) / 18
      }
      let score = title * 40 + artist * 25 + album * 7 + dur * 20
      if (r.syncedLyrics) score += 6
      if (r.hasWordSync) score += 2
      if (!r.syncedLyrics && !r.plainLyrics && !r.instrumental) score -= 30
      return { ...r, score, durationDelta: delta }
    })
    .sort((a, b) => b.score - a.score)
}
