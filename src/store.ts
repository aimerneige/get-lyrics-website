import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { i18n } from './i18n'
import { toast } from './composables/toast'
import { isAudioFile, readAudioInfo, type AudioInfo } from './lib/metadata'
import { searchLyrics } from './lib/search'
import { cacheClear, cacheCount } from './lib/cache'
import { ProviderError, type TrackQuery } from './lib/providers'
import type { RankedResult } from './lib/match'
import { formatDuration } from './lib/lrc'
import { apiState } from './lib/api'

const t = i18n.global.t

export type SearchStatus = 'idle' | 'loading' | 'done' | 'error'
export type ResultFilter = 'all' | 'synced' | 'word' | 'plain'

export const form = reactive({ title: '', artist: '', album: '', duration: '' })

export const file = shallowRef<File | null>(null)
export const audioUrl = ref<string | null>(null)
export const audioInfo = shallowRef<AudioInfo | null>(null)
export const reading = ref(false)

export const status = ref<SearchStatus>('idle')
export const results = shallowRef<RankedResult[]>([])
export const fromCache = ref(false)
export interface SearchError {
  code: string
  retryAfter?: number
  message?: string
}
export const searchError = shallowRef<SearchError | null>(null)

/** Translated lazily so the message follows locale switches */
export function describeError(e: SearchError | null): string {
  if (!e) return ''
  switch (e.code) {
    case 'rate-limit':
      return e.retryAfter ? t('toast.rateLimited', { s: e.retryAfter }) : t('toast.rateLimitedNoTime')
    case 'timeout':
      return t('toast.timeout')
    case 'network':
      return t('toast.network')
    case 'auth':
      return t('token.expired')
    default:
      return e.message ?? e.code
  }
}
export const selectedKey = ref<string | null>(null)
export const filter = ref<ResultFilter>('all')
export const cachedCount = ref(0)
/** Bumped on every search so the UI can replay entrance animations */
export const searchSeq = ref(0)

export const selected = computed(() => results.value.find((r) => r.key === selectedKey.value) ?? null)

export const filteredResults = computed(() => {
  const f = filter.value
  return results.value.filter((r) =>
    f === 'all' ? true : f === 'synced' ? !!r.syncedLyrics : f === 'word' ? r.hasWordSync : !r.syncedLyrics,
  )
})

/** "4:16", "256", "1:02:03" → seconds */
export function parseDuration(v: string): number | null {
  const s = v.trim()
  if (!s) return null
  if (/^\d+(\.\d+)?$/.test(s)) return +s
  const m = /^(?:(\d+):)?(\d{1,3}):(\d{1,2})$/.exec(s)
  if (!m) return null
  return (+(m[1] ?? 0)) * 3600 + +m[2] * 60 + +m[3]
}

export const durationSeconds = computed(() => parseDuration(form.duration))
export const durationInvalid = computed(() => !!form.duration.trim() && durationSeconds.value == null)

export async function refreshCacheCount() {
  cachedCount.value = await cacheCount()
}

export async function clearCache() {
  await cacheClear()
  await refreshCacheCount()
  toast(t('toast.cacheCleared'), 'success')
}

let readSeq = 0

export async function loadFile(f: File) {
  if (!isAudioFile(f)) {
    toast(t('toast.notAudio'), 'warning')
    return
  }
  const seq = ++readSeq
  reading.value = true
  try {
    const info = await readAudioInfo(f)
    if (seq !== readSeq) return
    clearFile(false)
    file.value = f
    audioUrl.value = URL.createObjectURL(f)
    audioInfo.value = info
    form.title = info.title
    form.artist = info.artist
    form.album = info.album
    form.duration = info.duration ? formatDuration(info.duration) : ''
    if (info.fromTags) toast(t('toast.metaRead', { title: info.title }), 'success')
    else toast(t('toast.metaGuessed'), 'info')
    if (form.title) void runSearch()
  } catch {
    if (seq === readSeq) toast(t('toast.metaFail'), 'error')
  } finally {
    if (seq === readSeq) reading.value = false
  }
}

export function clearFile(resetForm = true) {
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
  if (audioInfo.value?.coverUrl) URL.revokeObjectURL(audioInfo.value.coverUrl)
  audioUrl.value = null
  audioInfo.value = null
  file.value = null
  if (resetForm) resetForm_()
}

function resetForm_() {
  form.title = form.artist = form.album = form.duration = ''
}

export function resetAll() {
  clearFile(true)
  abort?.abort()
  status.value = 'idle'
  results.value = []
  selectedKey.value = null
  filter.value = 'all'
}

let abort: AbortController | null = null

export async function runSearch(opts: { titleOnly?: boolean } = {}) {
  const title = form.title.trim()
  if (!title) {
    toast(t('toast.titleRequired'), 'warning')
    return false
  }
  const q: TrackQuery = {
    title,
    artist: opts.titleOnly ? '' : form.artist.trim(),
    album: opts.titleOnly ? '' : form.album.trim(),
    duration: durationSeconds.value,
  }
  if (opts.titleOnly) form.artist = form.album = ''
  abort?.abort()
  const ctrl = new AbortController()
  abort = ctrl
  status.value = 'loading'
  searchError.value = null
  try {
    const out = await searchLyrics(q, ctrl.signal)
    if (ctrl.signal.aborted) return false
    results.value = out.results
    fromCache.value = out.fromCache
    status.value = 'done'
    searchSeq.value++
    filter.value = 'all'
    // Auto-select the top hit when it's a confident match
    const top = out.results[0]
    selectedKey.value = top && top.score >= 70 ? top.key : null
    void refreshCacheCount()
    // A secondary source failing shouldn't block results, but say so once
    const ne = out.failures.find((f) => f.provider === 'netease')
    if (ne) {
      const code = ne.error instanceof ProviderError ? ne.error.code : ''
      toast(code === 'auth' ? t('token.expired') : t('extras.unavailable'), 'warning', 4500)
    }
    return true
  } catch (e) {
    if ((e as Error).name === 'AbortError') return false
    status.value = 'error'
    searchError.value =
      e instanceof ProviderError
        ? { code: e.code, retryAfter: e.retryAfter, message: e.message }
        : { code: 'unknown', message: String((e as Error)?.message ?? e) }
    toast(describeError(searchError.value), 'error')
    return false
  } finally {
    if (abort === ctrl) abort = null
  }
}

// After a token is verified, redo the current search so NetEase results appear
watch(apiState, (now, before) => {
  if (now === 'ready' && before === 'locked' && status.value === 'done' && form.title.trim()) void runSearch()
})
