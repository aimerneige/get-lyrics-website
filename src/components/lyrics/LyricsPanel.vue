<script setup lang="ts">
import { computed, nextTick, provide, ref, toRef, watch, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Captions, Minus, MousePointerClick, Plus, Piano, RotateCcw, X } from 'lucide-vue-next'
import Segmented from '../ui/Segmented.vue'
import PlayerBar from './PlayerBar.vue'
import KaraokeLine from './KaraokeLine.vue'
import ExportPanel from './ExportPanel.vue'
import ExtrasBar from './ExtrasBar.vue'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'
import { usePlayback } from '@/composables/playback'
import { formatDuration, hasRealWordTiming, parseLrc, parseLyricsfile, type LyricLine } from '@/lib/lrc'
import type { RankedResult } from '@/lib/match'
import { audioUrl, durationSeconds, results } from '@/store'
import { align, buildEntries, rankSources, type Alignment, type SourceCandidate } from '@/lib/extras'
import type { LyricsResult } from '@/lib/providers'
import { OffsetKey, PlaybackKey } from './playback-key'

const props = defineProps<{ result: RankedResult | null; inSheet?: boolean; fit?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

/* ── Parse lyrics of the selected result ── */
const base = computed(() => {
  const r = props.result
  if (!r) return { lines: null as LyricLine[] | null, word: false, plain: '' }
  let lines: LyricLine[] | null = null
  let word = false
  if (r.lyricsfile) {
    const lf = parseLyricsfile(r.lyricsfile)
    if (lf && hasRealWordTiming(lf)) {
      lines = lf
      word = true
    }
  }
  if (!lines && r.syncedLyrics) {
    const l = parseLrc(r.syncedLyrics)
    if (l.length) lines = l
  }
  const plain = r.plainLyrics?.trim() || (lines ? lines.map((l) => l.text).join('\n') : '')
  return { lines, word, plain }
})

/* ── Human translation / romaji (NetEase), aligned onto our lines ── */
const extrasChoice = ref<Record<string, string>>({})
interface Extras {
  self: boolean
  source: LyricsResult | null
  alignment: Alignment | null
  candidates: SourceCandidate[]
}
const extras = computed<Extras | null>(() => {
  const r = props.result
  const lines = base.value.lines
  if (!r || !lines) return null
  if (r.provider === 'netease') {
    if (!r.translation && !r.romaji) return null
    return { self: true, source: r, alignment: align(lines, buildEntries(r)), candidates: [] }
  }
  const candidates = rankSources(lines, r, results.value)
  if (!candidates.length) return null
  const choice = extrasChoice.value[r.key]
  const picked = choice === 'none' ? null : (candidates.find((c) => c.result.key === choice) ?? candidates[0])
  return { self: false, source: picked?.result ?? null, alignment: picked?.alignment ?? null, candidates }
})
function pickSource(key: string) {
  if (props.result) extrasChoice.value = { ...extrasChoice.value, [props.result.key]: key }
}

function persisted(key: string, fallback: boolean) {
  const v = ref(localStorage.getItem(key) == null ? fallback : localStorage.getItem(key) === '1')
  watch(v, (x) => localStorage.setItem(key, x ? '1' : '0'))
  return v
}
const showTrans = persisted('gl:showTrans', true)
const showRoma = persisted('gl:showRoma', true)
const hasTrans = computed(() => !!extras.value?.alignment?.hasTranslation)
const hasRoma = computed(() => !!extras.value?.alignment?.hasRomaji)
const transOn = computed(() => hasTrans.value && showTrans.value)
const romaOn = computed(() => hasRoma.value && showRoma.value)

/** What we display and export */
const parsed = computed(() => ({ ...base.value, lines: extras.value?.alignment?.lines ?? base.value.lines }))

type View = 'synced' | 'plain'
const view = ref<View>('synced')
const viewOptions = computed(() => [
  { value: 'synced' as View, label: t('preview.view.synced'), disabled: !parsed.value.lines },
  { value: 'plain' as View, label: t('preview.view.plain'), disabled: !parsed.value.plain },
])

/* ── Playback & timing ── */
const trackDuration = computed(() => {
  const known = props.result?.duration ?? durationSeconds.value
  if (known) return known
  // Fall back to the last timestamp so the silent preview clock has an end
  const last = parsed.value.lines?.at(-1)
  return last ? ((last.end ?? last.time) + 5000) / 1000 : null
})
const pb = usePlayback(audioUrl, trackDuration)
const offset = ref(0)
provide(PlaybackKey, pb)
provide(OffsetKey, offset)

const activeIndex = computed(() => {
  const lines = parsed.value.lines
  if (!lines || view.value !== 'synced') return -1
  const tm = pb.time.value - offset.value
  if (tm < lines[0]?.time) return -1
  let lo = 0
  let hi = lines.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (lines[mid].time <= tm) lo = mid
    else hi = mid - 1
  }
  return lo
})

function nudge(ms: number) {
  offset.value = Math.round((offset.value + ms) / 10) * 10
}
const offsetLabel = computed(() => `${offset.value > 0 ? '+' : offset.value < 0 ? '−' : '±'}${(Math.abs(offset.value) / 1000).toFixed(1)}s`)

/* ── Auto-scroll that yields to the user ── */
const scroller = ref<HTMLElement | null>(null)
let userScrollUntil = 0
function markUserScroll() {
  userScrollUntil = performance.now() + 2500
}
function centerLine(i: number, smooth = true) {
  const box = scroller.value
  const el = box?.querySelector<HTMLElement>(`[data-i="${i}"]`)
  if (!box || !el) return
  box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2, behavior: smooth ? 'smooth' : 'auto' })
}
watch(activeIndex, (i) => {
  if (i >= 0 && pb.playing.value && performance.now() > userScrollUntil) centerLine(i)
})

function seekLine(l: LyricLine, i: number) {
  pb.seek(l.time + offset.value)
  userScrollUntil = 0
  centerLine(i)
  if (!pb.playing.value) void pb.play()
}

/* ── Reset when the selection changes ── */
watch(
  () => props.result?.key,
  async () => {
    pb.pause()
    pb.seek(0)
    offset.value = 0
    view.value = parsed.value.lines ? 'synced' : 'plain'
    await nextTick()
    scroller.value?.scrollTo({ top: 0 })
  },
  { immediate: true },
)

/* Space toggles playback when focus isn't in a text field */
function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space' || !props.result || !parsed.value.lines) return
  const el = e.target as HTMLElement
  if (el.closest('input, textarea, button, [role="slider"], [role="switch"], [role="listbox"]')) return
  e.preventDefault()
  pb.toggle()
}
window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const r = toRef(props, 'result')
</script>

<template>
  <section class="card lp" :class="{ sheet: inSheet, fit: fit && !!r }" aria-labelledby="lp-title">
    <template v-if="r">
      <header class="lp-head">
        <button
          v-if="inSheet"
          v-ripple
          type="button"
          class="btn btn-ghost btn-icon btn-sm back"
          :aria-label="t('preview.back')"
          @click="emit('close')"
        >
          <ArrowLeft />
        </button>
        <div class="lp-title-wrap">
          <h2 id="lp-title" class="lp-title">{{ r.title }}</h2>
          <p class="lp-sub">
            {{ r.artist }}<template v-if="r.album"> · {{ r.album }}</template> · {{ formatDuration(r.duration) }}
          </p>
        </div>
        <button
          v-if="inSheet"
          v-ripple
          type="button"
          class="btn btn-ghost btn-icon btn-sm close"
          :aria-label="t('preview.close')"
          @click="emit('close')"
        >
          <X />
        </button>
      </header>

      <div v-if="r.instrumental && !parsed.lines && !parsed.plain" class="lp-state">
        <Piano :size="30" />
        <p>{{ t('preview.instrumental') }}</p>
      </div>
      <div v-else-if="!parsed.lines && !parsed.plain" class="lp-state">
        <Captions :size="30" />
        <p>{{ t('preview.empty') }}</p>
      </div>

      <template v-else>
        <div class="lp-toolbar">
          <Segmented v-model="view" :options="viewOptions" size="sm" :label="t('preview.section')" />
          <div v-if="view === 'synced' && parsed.lines" class="offset" role="group" :aria-label="t('offset.label')">
            <span v-tooltip="t('offset.hint')" class="offset-label" tabindex="0">{{ t('offset.label') }}</span>
            <button v-ripple v-tooltip="t('offset.earlier')" type="button" class="btn btn-ghost btn-icon btn-sm" :aria-label="t('offset.earlier')" @click="nudge(-100)">
              <Minus />
            </button>
            <span class="offset-val" :class="{ changed: offset !== 0 }">{{ offsetLabel }}</span>
            <button v-ripple v-tooltip="t('offset.later')" type="button" class="btn btn-ghost btn-icon btn-sm" :aria-label="t('offset.later')" @click="nudge(100)">
              <Plus />
            </button>
            <Transition name="fade">
              <button v-if="offset !== 0" v-ripple v-tooltip="t('offset.reset')" type="button" class="btn btn-ghost btn-icon btn-sm" :aria-label="t('offset.reset')" @click="offset = 0">
                <RotateCcw />
              </button>
            </Transition>
          </div>
        </div>

        <ExtrasBar
          v-model:show-translation="showTrans"
          v-model:show-romaji="showRoma"
          :has-translation="hasTrans"
          :has-romaji="hasRoma"
          :source="extras?.source ?? null"
          :alignment="extras?.alignment ?? null"
          :self="!!extras?.self"
          :candidates="extras?.candidates ?? []"
          :picked="extras ? (extras.source?.key ?? 'none') : null"
          @pick="pickSource"
        />

        <p v-if="!parsed.lines" class="note">{{ t('preview.noSynced') }}</p>

        <PlayerBar v-if="view === 'synced' && parsed.lines" />

        <div
          ref="scroller"
          class="lyrics"
          :class="{ plain: view === 'plain' }"
          @wheel.passive="markUserScroll"
          @touchmove.passive="markUserScroll"
        >
          <template v-if="view === 'synced' && parsed.lines">
            <p class="seek-hint"><MousePointerClick :size="13" />{{ t('preview.clickToSeek') }}</p>
            <button
              v-for="(l, i) in parsed.lines"
              :key="i"
              type="button"
              class="line"
              :data-i="i"
              :class="{ active: i === activeIndex, past: i < activeIndex, empty: !l.text }"
              @click="seekLine(l, i)"
            >
              <span class="stamp">{{ formatDuration((l.time + offset) / 1000) }}</span>
              <span class="body">
                <span class="txt">
                  <KaraokeLine v-if="i === activeIndex && l.words && parsed.word" :line="l" />
                  <template v-else>{{ l.text || '♪' }}</template>
                </span>
                <span v-if="romaOn && l.romaji" class="sub roma">{{ l.romaji }}</span>
                <span v-if="transOn && l.translation" class="sub trans">{{ l.translation }}</span>
              </span>
            </button>
          </template>
          <div v-else-if="parsed.lines && (transOn || romaOn)" class="plain-lines">
            <p v-for="(l, i) in parsed.lines" :key="i" class="pline" :class="{ gap: !l.text }">
              <span class="ptxt">{{ l.text }}</span>
              <span v-if="romaOn && l.romaji" class="sub roma">{{ l.romaji }}</span>
              <span v-if="transOn && l.translation" class="sub trans">{{ l.translation }}</span>
            </p>
          </div>
          <pre v-else class="plain-text">{{ parsed.plain }}</pre>
        </div>

        <div class="lp-export">
          <h3 class="section-title">{{ t('download.section') }}</h3>
          <ExportPanel
            :result="r"
            :lines="parsed.lines"
            :word-timing="parsed.word"
            :plain="parsed.plain"
            :offset="offset"
            :translation="transOn"
            :romaji="romaOn"
          />
        </div>
      </template>
    </template>

    <div v-else class="lp-state pick">
      <Captions :size="30" />
      <p>{{ t('preview.pickHint') }}</p>
    </div>
  </section>
</template>

<style scoped>
.lp {
  --lyric-on: var(--text);
  --lyric-off: var(--lyric-dim);
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  min-height: 420px;
}
.lp.sheet {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  background: transparent;
  backdrop-filter: none;
  padding-top: 14px;
}
/* Inline column: fit the viewport so export controls stay reachable */
.lp.fit {
  height: calc(100dvh - var(--header-h) - 32px);
  min-height: 560px;
}
.lp.fit .lyrics {
  flex: 1;
  height: auto;
  min-height: 140px;
}
.lp-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.back {
  margin: 2px 0 0 -6px;
}
.close {
  margin: 2px -6px 0 0;
}
.lp-title-wrap {
  flex: 1;
  min-width: 0;
}
.lp-title {
  margin: 0;
  font-size: 19px;
  font-weight: 750;
  line-height: 1.3;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.lp-sub {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--text-2);
  overflow-wrap: anywhere;
}
.lp-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.offset {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 12px;
  background: var(--surface-2);
}
.offset-label {
  padding: 0 6px 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-3);
  cursor: help;
  border-radius: 6px;
}
.offset .btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
}
.offset-val {
  min-width: 50px;
  text-align: center;
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
  transition: color 0.2s;
}
.offset-val.changed {
  color: var(--accent-text);
}
.note {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  color: var(--warning);
  background: var(--warning-soft);
}

/* Lyrics list */
.lyrics {
  position: relative;
  height: clamp(260px, 46vh, 520px);
  overflow-y: auto;
  padding: 8px 4px;
  margin: 0 -8px;
  mask-image: linear-gradient(transparent, #000 28px, #000 calc(100% - 40px), transparent);
  -webkit-mask-image: linear-gradient(transparent, #000 28px, #000 calc(100% - 40px), transparent);
  overscroll-behavior: contain;
}
.sheet .lyrics {
  flex: 1 0 260px;
  height: auto;
}
.seek-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 12px 10px;
  font-size: 12px;
  color: var(--text-3);
}
.line {
  display: flex;
  align-items: baseline;
  gap: 12px;
  width: 100%;
  padding: 7px 12px;
  border-radius: 12px;
  text-align: left;
  color: var(--lyric-off);
  transition:
    color 0.3s var(--ease),
    background-color 0.2s var(--ease),
    transform 0.35s var(--ease-spring);
  transform-origin: left center;
}
.line:hover {
  background: var(--surface-2);
  color: var(--text-2);
}
.line:active {
  transform: scale(0.98);
}
.line.past {
  color: color-mix(in srgb, var(--lyric-off) 70%, var(--text-2));
}
.line.active {
  color: var(--lyric-on);
  transform: scale(1.03);
}
.line.active .stamp {
  color: var(--accent-text);
}
.stamp {
  flex: none;
  width: 38px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-3);
  opacity: 0.8;
  transition: color 0.3s;
}
.body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.sub {
  display: block;
  margin-top: 2px;
  font-size: 13.5px;
  font-weight: 550;
  line-height: 1.4;
  overflow-wrap: anywhere;
  transition: color 0.3s var(--ease);
}
.roma {
  font-style: italic;
  letter-spacing: 0.01em;
}
.line .sub {
  color: color-mix(in srgb, var(--lyric-off) 85%, transparent);
}
.line.active .roma {
  color: var(--accent-text);
}
.line.active .trans {
  color: var(--text-2);
}
.plain-lines {
  padding: 8px 12px 24px;
}
.pline {
  margin: 0 0 12px;
}
.pline.gap {
  margin-bottom: 20px;
}
.ptxt {
  display: block;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.6;
}
.pline .sub {
  color: var(--text-3);
}
.txt {
  font-size: 16.5px;
  font-weight: 650;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.line.empty .txt {
  opacity: 0.6;
}
.plain-text {
  margin: 0;
  padding: 8px 12px 24px;
  font-family: inherit;
  font-size: 15.5px;
  line-height: 1.85;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--text);
}

.lp-export {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}
.sheet .lp-export {
  padding-bottom: env(safe-area-inset-bottom);
}

.lp-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 40px 16px;
  text-align: center;
  color: var(--text-3);
}
.lp-state p {
  margin: 0;
  font-size: 14px;
  max-width: 280px;
}
.lp-state.pick svg {
  color: var(--accent);
  opacity: 0.7;
}
.fade-enter-active,
.fade-leave-active {
  transition:
    opacity 0.15s,
    transform 0.25s var(--ease-spring);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: scale(0.6);
}
</style>
