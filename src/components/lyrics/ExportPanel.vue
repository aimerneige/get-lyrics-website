<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronDown, Copy, Download, FileDown } from 'lucide-vue-next'
import DropMenu from '../ui/DropMenu.vue'
import SwitchToggle from '../ui/SwitchToggle.vue'
import { vRipple } from '@/directives/ripple'
import { toast } from '@/composables/toast'
import { copyText, sanitizeFilename, saveTextFile, stripExtension } from '@/lib/download'
import { toEnhancedLrc, toLrc, toPlain, toSrt, type LyricLine } from '@/lib/lrc'
import type { RankedResult } from '@/lib/match'
import { file, form } from '@/store'

type Format = 'lrc' | 'elrc' | 'srt' | 'txt'
const EXT: Record<Format, string> = { lrc: 'lrc', elrc: 'lrc', srt: 'srt', txt: 'txt' }

const props = defineProps<{
  result: RankedResult
  lines: LyricLine[] | null
  wordTiming: boolean
  plain: string
  offset: number
}>()

const { t } = useI18n()

function load<T extends string>(k: string, fallback: T, ok: readonly T[]): T {
  try {
    const v = localStorage.getItem(k) as T | null
    return v && ok.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}
const preferred = ref<Format>(load('gl:format', 'lrc', ['lrc', 'elrc', 'srt', 'txt'] as const))
const withTags = ref(load('gl:tags', '1', ['0', '1'] as const) === '1')
watch(preferred, (v) => localStorage.setItem('gl:format', v))
watch(withTags, (v) => localStorage.setItem('gl:tags', v ? '1' : '0'))

const available = computed<Record<Format, boolean>>(() => ({
  lrc: !!props.lines?.length,
  elrc: !!props.lines?.length && props.wordTiming,
  srt: !!props.lines?.length,
  txt: !!props.plain.trim(),
}))

/** Use the preferred format when possible, otherwise the best available one */
const format = computed<Format>(() => {
  if (available.value[preferred.value]) return preferred.value
  if (preferred.value === 'elrc' && available.value.lrc) return 'lrc'
  return (['lrc', 'txt', 'srt', 'elrc'] as Format[]).find((f) => available.value[f]) ?? 'txt'
})

const items = computed(() =>
  (['lrc', 'elrc', 'srt', 'txt'] as Format[]).map((f) => ({
    value: f,
    label: t(`download.formats.${f}.name`),
    hint: `.${EXT[f]}`,
    desc: available.value[f] ? t(`download.formats.${f}.desc`) : t('download.unavailable'),
    disabled: !available.value[f],
  })),
)

const baseName = ref('')
function defaultName() {
  if (file.value) return stripExtension(file.value.name)
  const artist = form.artist.trim() || props.result.artist
  const title = form.title.trim() || props.result.title
  return [artist, title].filter(Boolean).join(' - ')
}
watch(
  () => [file.value, props.result.key],
  () => (baseName.value = defaultName()),
  { immediate: true },
)

const filename = computed(() => `${sanitizeFilename(baseName.value || defaultName())}.${EXT[format.value]}`)

const tags = computed(() =>
  withTags.value
    ? {
        title: form.title.trim() || props.result.title,
        artist: form.artist.trim() || props.result.artist,
        album: form.album.trim() || props.result.album,
        duration: props.result.duration,
      }
    : undefined,
)

function build(): string {
  const lines = props.lines ?? []
  const opts = { offset: props.offset, tags: tags.value }
  switch (format.value) {
    case 'lrc':
      return toLrc(lines, opts)
    case 'elrc':
      return toEnhancedLrc(lines, opts)
    case 'srt':
      return toSrt(lines, { offset: props.offset })
    default:
      return toPlain(props.plain)
  }
}

const downloaded = ref(false)
const copied = ref(false)
let dlTimer = 0
let cpTimer = 0

function download() {
  saveTextFile(filename.value, build(), format.value === 'srt' ? 'application/x-subrip' : 'text/plain')
  toast(t('toast.saved', { file: filename.value }), 'success')
  downloaded.value = true
  clearTimeout(dlTimer)
  dlTimer = window.setTimeout(() => (downloaded.value = false), 1600)
}

async function copy() {
  const ok = await copyText(build())
  if (!ok) return toast(t('toast.copyFail'), 'error')
  toast(t('toast.copied'), 'success', 2000)
  copied.value = true
  clearTimeout(cpTimer)
  cpTimer = window.setTimeout(() => (copied.value = false), 1600)
}

defineExpose({ download })
</script>

<template>
  <div class="export">
    <div class="ex-row">
      <div class="ex-field grow">
        <label class="field-label" for="ex-name">{{ t('download.filename') }}</label>
        <div class="input-wrap">
          <FileDown class="input-icon" />
          <input
            id="ex-name"
            v-model="baseName"
            class="input"
            autocomplete="off"
            spellcheck="false"
            @keydown.enter.prevent="download"
          />
          <span class="ext">.{{ EXT[format] }}</span>
        </div>
      </div>
      <div class="ex-field">
        <span class="field-label">{{ t('download.format') }}</span>
        <DropMenu v-model="preferred" :items="items" align="end" :width="260" :label="t('download.format')">
          <template #default="{ toggle, attrs, open }">
            <button v-ripple v-bind="attrs" type="button" class="btn btn-outline fmt-btn" :class="{ 'is-open': open }" @click="toggle">
              <span>{{ t(`download.formats.${format}.name`) }}</span>
              <ChevronDown class="chev" />
            </button>
          </template>
        </DropMenu>
      </div>
    </div>

    <SwitchToggle
      v-if="format === 'lrc' || format === 'elrc'"
      v-model="withTags"
      :label="t('download.tags')"
      :desc="t('download.tagsHint')"
    />

    <div class="ex-actions">
      <button v-ripple type="button" class="btn btn-primary btn-lg grow dl" :class="{ done: downloaded }" @click="download">
        <span class="dl-icon">
          <Transition name="ic" mode="out-in">
            <Check v-if="downloaded" key="c" />
            <Download v-else key="d" />
          </Transition>
        </span>
        <span>{{ t('download.action') }} {{ t(`download.formats.${format}.name`) }}</span>
      </button>
      <button v-ripple type="button" class="btn btn-outline btn-lg cp" :class="{ done: copied }" @click="copy">
        <Transition name="ic" mode="out-in">
          <Check v-if="copied" key="c" class="ok" />
          <Copy v-else key="p" />
        </Transition>
        <span>{{ copied ? t('download.copied') : t('download.copy') }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.export {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ex-row {
  display: flex;
  gap: 10px;
  align-items: flex-end;
}
.ex-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.grow {
  flex: 1;
  min-width: 0;
}
.ext {
  flex: none;
  padding-right: 12px;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--text-3);
}
.fmt-btn {
  height: 44px;
  min-width: 132px;
  justify-content: space-between;
  border-radius: 12px;
}
.fmt-btn .chev {
  width: 16px;
  height: 16px;
  color: var(--text-3);
  transition: transform 0.25s var(--ease);
}
.fmt-btn.is-open {
  border-color: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-soft);
}
.fmt-btn.is-open .chev {
  transform: rotate(180deg);
}
.ex-actions {
  display: flex;
  gap: 10px;
}
.dl-icon {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  overflow: visible;
}
.dl:hover:not(.done) .dl-icon svg {
  animation: drop 0.9s var(--ease) infinite;
}
@keyframes drop {
  0% {
    transform: translateY(0);
  }
  35% {
    transform: translateY(3px);
  }
  70% {
    transform: translateY(-1px);
  }
}
.dl.done {
  --btn-bg: linear-gradient(135deg, #10b981, #22c55e);
  background: linear-gradient(135deg, #10b981, #22c55e);
  box-shadow: 0 10px 24px -10px rgba(16, 185, 129, 0.8);
}
.cp.done {
  border-color: var(--success);
  color: var(--success);
}
.ok {
  color: var(--success);
}
.ic-enter-active {
  transition:
    transform 0.4s var(--ease-spring),
    opacity 0.15s;
}
.ic-leave-active {
  transition:
    transform 0.15s var(--ease),
    opacity 0.1s;
}
.ic-enter-from {
  transform: scale(0.2) rotate(-45deg);
  opacity: 0;
}
.ic-leave-to {
  transform: scale(0.4);
  opacity: 0;
}
@media (max-width: 420px) {
  .ex-row {
    flex-direction: column;
    align-items: stretch;
  }
  .fmt-btn {
    width: 100%;
  }
  .ex-field :deep(.dm-trigger) {
    display: flex;
  }
  .cp span {
    display: none;
  }
}
</style>
