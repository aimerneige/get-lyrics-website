import { parse as parseYaml } from 'yaml'

export interface LyricWord {
  /** start time in ms */
  time: number
  text: string
}

export interface LyricLine {
  /** start time in ms */
  time: number
  /** end time in ms, when known */
  end?: number
  text: string
  words?: LyricWord[]
  /** Human translation (NetEase) */
  translation?: string
  /** Human romaji (NetEase) */
  romaji?: string
}

export interface TrackTags {
  title?: string
  artist?: string
  album?: string
  /** seconds */
  duration?: number | null
}

const LEADING_STAMP = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/

function toMs(min: string, sec: string, frac?: string): number {
  let ms = 0
  if (frac) ms = frac.length === 1 ? +frac * 100 : frac.length === 2 ? +frac * 10 : +frac
  return (+min * 60 + +sec) * 1000 + ms
}

/** Parse a (line-synced) LRC document. Supports multiple timestamps per line and an [offset:] tag. */
export function parseLrc(source: string): LyricLine[] {
  const lines: LyricLine[] = []
  let offset = 0
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const off = /^\[offset:\s*([+-]?\d+)\s*\]$/i.exec(line)
    if (off) {
      offset = +off[1]
      continue
    }
    const stamps: number[] = []
    let rest = line
    let m: RegExpExecArray | null
    // Consume all leading timestamps
    while ((m = LEADING_STAMP.exec(rest))) {
      stamps.push(toMs(m[1], m[2], m[3]))
      rest = rest.slice(m[0].length)
    }
    // Lines without a timestamp are metadata tags ([ar:...]) or junk
    if (!stamps.length) continue
    // Strip inline word timestamps <mm:ss.xx> if present
    const text = rest.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').trim()
    for (const t of stamps) lines.push({ time: t, text })
  }
  // LRC offset: positive value => lyrics appear earlier
  if (offset) for (const l of lines) l.time = Math.max(0, l.time - offset)
  lines.sort((a, b) => a.time - b.time)
  for (let i = 0; i < lines.length - 1; i++) lines[i].end = lines[i + 1].time
  return lines
}

interface LyricsfileDoc {
  lines?: Array<{
    text?: string
    start_ms?: number
    end_ms?: number
    words?: Array<{ text?: string; start_ms?: number }>
  }>
}

/** Parse LRCLIB's YAML "lyricsfile" format, which carries word-level timing. */
export function parseLyricsfile(source: string): LyricLine[] | null {
  try {
    const doc = parseYaml(source) as LyricsfileDoc
    if (!doc || !Array.isArray(doc.lines)) return null
    const lines: LyricLine[] = []
    for (const l of doc.lines) {
      if (typeof l.start_ms !== 'number') continue
      const words = Array.isArray(l.words)
        ? l.words
            .filter((w) => typeof w.start_ms === 'number' && typeof w.text === 'string')
            .map((w) => ({ time: w.start_ms as number, text: String(w.text) }))
        : undefined
      lines.push({
        time: l.start_ms,
        end: typeof l.end_ms === 'number' ? l.end_ms : undefined,
        text: String(l.text ?? '').trim(),
        words: words && words.length ? words : undefined,
      })
    }
    lines.sort((a, b) => a.time - b.time)
    return lines.length ? lines : null
  } catch {
    return null
  }
}

/** True when the lines carry real word-level timing (more than one word in some line). */
export function hasRealWordTiming(lines: LyricLine[] | null | undefined): boolean {
  return !!lines?.some((l) => (l.words?.length ?? 0) > 1)
}

export function formatStamp(ms: number): string {
  const v = Math.max(0, Math.round(ms / 10))
  const cs = v % 100
  const totalSec = Math.floor(v / 100)
  const s = totalSec % 60
  const m = Math.floor(totalSec / 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

export function formatDuration(sec: number | null | undefined): string {
  if (sec == null || !isFinite(sec)) return '--:--'
  const t = Math.round(sec)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

function srtStamp(ms: number): string {
  const v = Math.max(0, Math.round(ms))
  const h = Math.floor(v / 3600000)
  const m = Math.floor((v % 3600000) / 60000)
  const s = Math.floor((v % 60000) / 1000)
  const r = v % 1000
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`
}

function header(tags: TrackTags | undefined): string[] {
  if (!tags) return []
  const out: string[] = []
  if (tags.title) out.push(`[ti:${tags.title}]`)
  if (tags.artist) out.push(`[ar:${tags.artist}]`)
  if (tags.album) out.push(`[al:${tags.album}]`)
  if (tags.duration) out.push(`[length:${formatDuration(tags.duration)}]`)
  return out
}

const shift = (t: number, offset: number) => Math.max(0, t + offset)

export type ExtrasMode = 'lines' | 'inline'

export interface ExportOptions {
  /** ms; positive = lyrics later */
  offset?: number
  tags?: TrackTags
  /** Which human-made extras to include, and how to lay them out */
  extras?: { translation: boolean; romaji: boolean; mode: ExtrasMode }
}

/** Romaji first (it reads along with the original), then translation. */
function extrasOf(l: LyricLine, opts: ExportOptions): string[] {
  const x = opts.extras
  if (!x || !l.text) return []
  const out: string[] = []
  if (x.romaji && l.romaji) out.push(l.romaji)
  if (x.translation && l.translation) out.push(l.translation)
  return out
}
const INLINE_SEP = ' / '

export function toLrc(lines: LyricLine[], opts: ExportOptions = {}): string {
  const o = opts.offset ?? 0
  const body = lines.flatMap((l) => {
    const stamp = `[${formatStamp(shift(l.time, o))}]`
    const extra = extrasOf(l, opts)
    if (!extra.length) return [stamp + l.text]
    // "lines": same timestamp repeated — players show them as sub-lines
    if (opts.extras!.mode === 'lines') return [stamp + l.text, ...extra.map((e) => stamp + e)]
    return [stamp + [l.text, ...extra].join(INLINE_SEP)]
  })
  return [...header(opts.tags), ...body].join('\n') + '\n'
}

/** Enhanced (A2) LRC: [mm:ss.xx]<mm:ss.xx>word <mm:ss.xx>word<mm:ss.xx> */
export function toEnhancedLrc(lines: LyricLine[], opts: ExportOptions = {}): string {
  const o = opts.offset ?? 0
  const body = lines.flatMap((l) => {
    const start = `[${formatStamp(shift(l.time, o))}]`
    let s = start + l.text
    if (l.words?.length) {
      s = start
      for (const w of l.words) s += `<${formatStamp(shift(w.time, o))}>${w.text}`
      if (l.end != null) s += `<${formatStamp(shift(l.end, o))}>`
      s = s.trimEnd()
    }
    // Word timing stays on the original; extras are untimed companions
    const extra = extrasOf(l, opts)
    if (!extra.length) return [s]
    if (opts.extras!.mode === 'lines') return [s, ...extra.map((e) => start + e)]
    return [`${s} ${INLINE_SEP.trim()} ${extra.join(INLINE_SEP)}`]
  })
  return [...header(opts.tags), ...body].join('\n') + '\n'
}

export function toSrt(lines: LyricLine[], opts: ExportOptions = {}): string {
  const o = opts.offset ?? 0
  const visible = lines.filter((l) => l.text)
  return (
    visible
      .map((l, i) => {
        const start = shift(l.time, o)
        const next = visible[i + 1]
        let end = l.end != null ? shift(l.end, o) : next ? shift(next.time, o) : start + 4000
        if (next) end = Math.min(end, shift(next.time, o))
        if (end <= start) end = start + 1000
        const text = [l.text, ...extrasOf(l, opts)].join('\n')
        return `${i + 1}\n${srtStamp(start)} --> ${srtStamp(end)}\n${text}\n`
      })
      .join('\n') + '\n'
  )
}

/** Plain text rebuilt from lines, used when extras are included. */
export function toPlainWithExtras(lines: LyricLine[], opts: ExportOptions): string {
  const mode = opts.extras?.mode ?? 'lines'
  return (
    lines
      .map((l) => {
        const extra = extrasOf(l, opts)
        return mode === 'lines' ? [l.text, ...extra].join('\n') : [l.text, ...extra].join(INLINE_SEP)
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  )
}

export function toPlain(text: string): string {
  return text.replace(/\r\n/g, '\n').trim() + '\n'
}
