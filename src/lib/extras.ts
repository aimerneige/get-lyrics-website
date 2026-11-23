import { normalize, similarity } from './match'
import { parseLrc, type LyricLine } from './lrc'
import type { LyricsResult } from './providers'

/**
 * Attaching human translations / romaji (NetEase) to lyric lines.
 *
 * NetEase ships three LRC documents (original, translation, romaji) sharing
 * timestamps. When the lines we display come from another source (LRCLIB,
 * which has word-level timing), we align by estimating a global time offset
 * from identical lines, then matching each line to the closest NetEase line
 * in time whose text is similar enough. Nothing is ever machine-translated.
 */

export interface ExtraEntry {
  time: number
  text: string
  translation?: string
  romaji?: string
}

export interface Alignment {
  lines: LyricLine[]
  matched: number
  total: number
  coverage: number
  hasTranslation: boolean
  hasRomaji: boolean
}

/**
 * One-to-one timestamp matching: each companion line (translation/romaji)
 * attaches to its single closest base line, so a credit line sitting 0.2s
 * before the first lyric can't steal that lyric's translation.
 */
function attach(base: LyricLine[], companion: LyricLine[], tolerance: number): Map<number, string> {
  const out = new Map<number, { text: string; dt: number }>()
  for (const c of companion) {
    if (!c.text) continue
    let lo = 0
    let hi = base.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (base[mid].time < c.time) lo = mid + 1
      else hi = mid
    }
    let idx = -1
    for (const i of [lo - 1, lo]) {
      if (i < 0 || i >= base.length) continue
      const dt = Math.abs(base[i].time - c.time)
      if (dt <= tolerance && (idx < 0 || dt < Math.abs(base[idx].time - c.time))) idx = i
    }
    if (idx < 0) continue
    const dt = Math.abs(base[idx].time - c.time)
    const prev = out.get(idx)
    if (!prev || dt < prev.dt) out.set(idx, { text: c.text, dt })
  }
  return new Map([...out].map(([i, v]) => [i, v.text]))
}

/** NetEase original lines with their translation/romaji (matched by timestamp). */
export function buildEntries(r: LyricsResult): ExtraEntry[] {
  if (!r.syncedLyrics) return []
  const base = parseLrc(r.syncedLyrics)
  const trans = attach(base, r.translation ? parseLrc(r.translation) : [], 300)
  const roma = attach(base, r.romaji ? parseLrc(r.romaji) : [], 300)
  return base.map((l, i) => {
    const tr = trans.get(i)
    const ro = roma.get(i)
    return {
      time: l.time,
      text: l.text,
      translation: tr && tr !== l.text ? tr : undefined,
      romaji: ro && ro !== l.text ? ro : undefined,
    }
  })
}

function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function align(lines: LyricLine[], entries: ExtraEntry[]): Alignment {
  const useful = entries.filter((e) => e.translation || e.romaji)
  const textual = lines.filter((l) => normalize(l.text))
  const empty: Alignment = {
    lines,
    matched: 0,
    total: textual.length,
    coverage: 0,
    hasTranslation: false,
    hasRomaji: false,
  }
  if (!useful.length || !textual.length) return empty

  // 1. Global offset between the two timings, from lines with identical text
  const byText = new Map<string, ExtraEntry[]>()
  for (const e of useful) {
    const k = normalize(e.text)
    if (k) byText.set(k, [...(byText.get(k) ?? []), e])
  }
  const diffs: number[] = []
  for (const l of textual) {
    const same = byText.get(normalize(l.text))
    if (!same) continue
    const closest = same.reduce((a, b) => (Math.abs(b.time - l.time) < Math.abs(a.time - l.time) ? b : a))
    diffs.push(closest.time - l.time)
  }
  const offset = median(diffs)

  // 2. Per line: closest-in-time entry with similar text
  let matched = 0
  let hasT = false
  let hasR = false
  const out = lines.map((l) => {
    if (!normalize(l.text)) return l
    const t = l.time + offset
    let best: ExtraEntry | null = null
    let bestScore = 0
    for (const e of useful) {
      const dt = Math.abs(e.time - t)
      if (dt > 2500) continue
      const sim = similarity(l.text, e.text)
      if (sim < 0.55) continue
      const score = sim - dt / 10000
      if (score > bestScore) {
        best = e
        bestScore = score
      }
    }
    if (!best) return l
    matched++
    if (best.translation) hasT = true
    if (best.romaji) hasR = true
    return { ...l, translation: best.translation, romaji: best.romaji }
  })
  return {
    lines: out,
    matched,
    total: textual.length,
    coverage: matched / textual.length,
    hasTranslation: hasT,
    hasRomaji: hasR,
  }
}

/** Minimum share of lines that must align before we trust a NetEase match. */
export const MIN_COVERAGE = 0.5

export interface SourceCandidate {
  result: LyricsResult
  alignment: Alignment
}

/** NetEase results that can annotate `lines`, best first. */
export function rankSources(lines: LyricLine[], target: LyricsResult, pool: LyricsResult[]): SourceCandidate[] {
  return pool
    .filter((r) => r.provider === 'netease' && r.key !== target.key && r.syncedLyrics && (r.translation || r.romaji))
    .map((r) => ({ result: r, alignment: align(lines, buildEntries(r)) }))
    .filter((c) => c.alignment.coverage >= MIN_COVERAGE && (c.alignment.hasTranslation || c.alignment.hasRomaji))
    .sort((a, b) => {
      const dc = b.alignment.coverage - a.alignment.coverage
      if (Math.abs(dc) > 0.05) return dc
      // Same artist first (covers sink), then closest duration
      const sa = similarity(a.result.artist, target.artist)
      const sb = similarity(b.result.artist, target.artist)
      if (Math.abs(sa - sb) > 0.2) return sb - sa
      const da = a.result.duration && target.duration ? Math.abs(a.result.duration - target.duration) : 99
      const db = b.result.duration && target.duration ? Math.abs(b.result.duration - target.duration) : 99
      return da - db
    })
}
