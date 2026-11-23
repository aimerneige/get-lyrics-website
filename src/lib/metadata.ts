import { stripExtension } from './download'

export interface AudioInfo {
  title: string
  artist: string
  album: string
  /** seconds */
  duration: number | null
  coverUrl: string | null
  /** e.g. "FLAC · 44.1 kHz · 16 bit" */
  format: string
  /** whether real tags were found (vs. guessed from the file name) */
  fromTags: boolean
}

const AUDIO_EXT = /\.(mp3|flac|m4a|mp4|aac|alac|ogg|oga|opus|wav|wave|aif|aiff|ape|wv|wma|asf|dsf|dff|mka|webm|mpc|spx|tta)$/i

export function isAudioFile(file: File): boolean {
  return file.type.startsWith('audio/') || AUDIO_EXT.test(file.name) || file.type === 'video/mp4'
}

/** "Artist - Title" / "01. Title" style guesses from the file name. */
export function guessFromFilename(name: string): { title: string; artist: string } {
  let base = stripExtension(name).replace(/_/g, ' ').trim()
  base = base.replace(/^\d{1,3}\s*[-.\s]\s*/, '') // track number prefix
  const parts = base.split(/\s+[-–—]\s+/)
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() }
  return { title: base, artist: '' }
}

/**
 * Repairs UTF-8 text that a parser decoded as Latin-1 (common with RIFF INFO
 * and some ID3v1 tags written by CJK software), e.g. "ç±³æ´¥çŽ„å¸«" → "米津玄師".
 */
export function fixMojibake(s: string): string {
  if (!s || !/[\u0080-\u00ff]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s
  try {
    const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return s
  }
}

function probeDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const a = new Audio()
    const done = (v: number | null) => {
      URL.revokeObjectURL(url)
      resolve(v)
    }
    a.preload = 'metadata'
    a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : null)
    a.onerror = () => done(null)
    setTimeout(() => done(null), 5000)
    a.src = url
  })
}

/** Reads tags entirely in the browser; the file is never uploaded. */
export async function readAudioInfo(file: File): Promise<AudioInfo> {
  const guess = guessFromFilename(file.name)
  const { parseBlob } = await import('music-metadata')
  let info: AudioInfo = {
    title: guess.title,
    artist: guess.artist,
    album: '',
    duration: null,
    coverUrl: null,
    format: file.name.split('.').pop()?.toUpperCase() ?? '',
    fromTags: false,
  }
  try {
    const meta = await parseBlob(file, { duration: true, skipCovers: false })
    const c = meta.common
    const f = meta.format
    const pic = c.picture?.find((p) => /front|cover/i.test(p.type ?? '')) ?? c.picture?.[0]
    const fmt: string[] = []
    if (f.codec || f.container) fmt.push(String(f.codec ?? f.container).split(/[\s/]/)[0].toUpperCase())
    if (f.sampleRate) fmt.push(`${(f.sampleRate / 1000).toFixed(1).replace(/\.0$/, '')} kHz`)
    if (f.bitsPerSample) fmt.push(`${f.bitsPerSample} bit`)
    else if (f.bitrate) fmt.push(`${Math.round(f.bitrate / 1000)} kbps`)
    const hasTags = !!(c.title || c.artist)
    const title = fixMojibake(c.title?.trim() ?? '')
    const artist = fixMojibake((c.artist || c.artists?.join(', ') || c.albumartist || '').trim())
    info = {
      title: title || guess.title,
      artist: artist || (title ? '' : guess.artist),
      album: fixMojibake(c.album?.trim() ?? ''),
      duration: f.duration && isFinite(f.duration) ? f.duration : null,
      coverUrl: pic ? URL.createObjectURL(new Blob([pic.data as BlobPart], { type: pic.format })) : null,
      format: fmt.join(' · ') || info.format,
      fromTags: hasTags,
    }
  } catch {
    // Unsupported container: fall back to file name + native duration probe
  }
  if (info.duration == null) info.duration = await probeDuration(file)
  return info
}
