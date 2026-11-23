<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Disc3, FileAudio, MicVocal, Music, RefreshCw, RotateCcw, Search, ShieldCheck, Timer, Trash2, Upload } from 'lucide-vue-next'
import TextField from './ui/TextField.vue'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'
import { useMediaQuery } from '@/composables/media'
import { audioInfo, clearFile, durationInvalid, file, form, loadFile, reading, resetAll, runSearch, status } from '@/store'

const { t } = useI18n()
const picker = ref<HTMLInputElement | null>(null)
const titleField = ref<InstanceType<typeof TextField> | null>(null)
const dragOver = ref(false)
const touch = useMediaQuery('(hover: none) and (pointer: coarse)')

const ACCEPT =
  'audio/*,.mp3,.flac,.m4a,.mp4,.aac,.alac,.ogg,.oga,.opus,.wav,.aif,.aiff,.ape,.wv,.wma,.dsf,.dff,.mka,.webm,.mpc,.tta'

const loading = computed(() => status.value === 'loading')

function browse() {
  picker.value?.click()
}
function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (f) void loadFile(f)
  input.value = ''
}
function onDrop(e: DragEvent) {
  dragOver.value = false
  const f = e.dataTransfer?.files?.[0]
  if (f) void loadFile(f)
}

function fmtSize(b: number) {
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`
  return `${(b / 1024 / 1024).toFixed(1)} MB`
}

function submit() {
  if (durationInvalid.value) return
  void runSearch()
}

defineExpose({ focusTitle: () => titleField.value?.focus(), browse })
</script>

<template>
  <section class="card panel" aria-labelledby="src-title">
    <input ref="picker" class="sr-only" type="file" :accept="ACCEPT" tabindex="-1" aria-hidden="true" @change="onPick" />

    <!-- Drop zone / loaded file -->
    <Transition name="swap" mode="out-in">
      <div v-if="file && audioInfo" key="file" class="file">
        <div class="cover">
          <img v-if="audioInfo.coverUrl" :src="audioInfo.coverUrl" alt="" />
          <Disc3 v-else class="cover-ph" />
        </div>
        <div class="file-meta">
          <div class="file-name">{{ file.name }}</div>
          <div class="file-sub">
            <span>{{ audioInfo.format }}</span><span class="dot">·</span><span>{{ fmtSize(file.size) }}</span>
          </div>
          <span class="badge" :class="audioInfo.fromTags ? 'badge-success' : 'badge-warning'">
            {{ audioInfo.fromTags ? t('drop.tagged') : t('drop.guessed') }}
          </span>
        </div>
        <div class="file-actions">
          <button v-ripple v-tooltip="t('drop.replace')" type="button" class="btn btn-ghost btn-icon btn-sm" :aria-label="t('drop.replace')" @click="browse">
            <RefreshCw />
          </button>
          <button v-ripple v-tooltip="t('drop.remove')" type="button" class="btn btn-ghost btn-icon btn-sm danger" :aria-label="t('drop.remove')" @click="clearFile(false)">
            <Trash2 />
          </button>
        </div>
      </div>

      <button
        v-else
        key="drop"
        v-ripple
        type="button"
        class="drop"
        :class="{ 'is-over': dragOver, 'is-reading': reading }"
        :aria-busy="reading"
        @click="browse"
        @dragenter.prevent="dragOver = true"
        @dragover.prevent="dragOver = true"
        @dragleave="dragOver = false"
        @drop.prevent.stop="onDrop"
      >
        <span class="drop-icon">
          <span v-if="reading" class="spinner" />
          <Upload v-else />
        </span>
        <span class="drop-title">{{ reading ? t('drop.reading') : touch ? t('drop.titleTouch') : t('drop.title') }}</span>
        <span class="drop-sub">{{ touch ? t('drop.browseTouch') : t('drop.browse') }}</span>
        <span class="drop-formats"><FileAudio :size="13" />{{ t('drop.formats') }}</span>
      </button>
    </Transition>

    <p class="privacy"><ShieldCheck :size="15" />{{ t('app.privacy') }}</p>

    <div class="divider" />

    <form class="form" novalidate @submit.prevent="submit">
      <h2 id="src-title" class="section-title">{{ t('form.section') }}</h2>
      <TextField
        ref="titleField"
        v-model="form.title"
        :label="t('form.title')"
        :placeholder="t('form.titlePh')"
        :icon="Music"
        :clear-label="t('form.clear')"
        required
        @enter="submit"
      />
      <TextField
        v-model="form.artist"
        :label="t('form.artist')"
        :placeholder="t('form.artistPh')"
        :icon="MicVocal"
        :clear-label="t('form.clear')"
        @enter="submit"
      />
      <div class="row">
        <TextField
          v-model="form.album"
          class="grow"
          :label="t('form.album')"
          :placeholder="t('form.albumPh')"
          :icon="Disc3"
          :clear-label="t('form.clear')"
          @enter="submit"
        />
        <TextField
          v-model="form.duration"
          class="dur"
          :label="t('form.duration')"
          :placeholder="t('form.durationPh')"
          :icon="Timer"
          :clear-label="t('form.clear')"
          :error="durationInvalid ? t('form.invalidDuration') : ''"
          inputmode="numeric"
          mono
          @enter="submit"
        />
      </div>
      <p class="hint">{{ t('form.durationHint') }}</p>

      <div class="actions">
        <button v-ripple type="submit" class="btn btn-primary btn-lg grow" :disabled="!form.title.trim() || durationInvalid">
          <span v-if="loading" class="spinner" />
          <Search v-else />
          <span>{{ loading ? t('form.searching') : t('form.search') }}</span>
        </button>
        <button v-ripple v-tooltip="t('form.reset')" type="button" class="btn btn-outline btn-lg btn-icon reset" :aria-label="t('form.reset')" @click="resetAll">
          <RotateCcw />
        </button>
      </div>
      <i18n-t keypath="form.enterHint" tag="p" class="kbd-hint" scope="global">
        <template #key><kbd>Enter</kbd></template>
      </i18n-t>
    </form>
  </section>
</template>

<style scoped>
.panel {
  padding: 18px;
  display: flex;
  flex-direction: column;
}

/* Drop zone */
.drop {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: 26px 16px 22px;
  border-radius: var(--radius);
  border: 1.5px dashed color-mix(in srgb, var(--accent) 35%, var(--border-strong));
  background:
    radial-gradient(120% 80% at 50% 0%, var(--accent-soft), transparent 70%),
    var(--surface-solid);
  overflow: hidden;
  isolation: isolate;
  transition:
    border-color 0.2s var(--ease),
    transform 0.3s var(--ease-spring),
    background-color 0.2s,
    box-shadow 0.2s;
}
.drop:hover {
  border-color: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-soft);
}
.drop:active {
  transform: scale(0.985);
}
.drop.is-over {
  border-style: solid;
  border-color: var(--accent);
  box-shadow: 0 0 0 6px var(--accent-soft);
  transform: scale(1.015);
}
.drop > * {
  position: relative;
  z-index: 1;
}
.drop-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-bottom: 8px;
  border-radius: 14px;
  color: #fff;
  background: var(--accent-grad);
  box-shadow: 0 10px 22px -10px rgba(124, 92, 255, 0.8);
  transition: transform 0.4s var(--ease-spring);
}
.drop:hover .drop-icon,
.drop.is-over .drop-icon {
  transform: translateY(-3px);
}
.drop.is-over .drop-icon svg {
  animation: bob 0.9s var(--ease) infinite;
}
@keyframes bob {
  50% {
    transform: translateY(-3px);
  }
}
.drop-icon svg {
  width: 22px;
  height: 22px;
}
.drop-title {
  font-weight: 700;
  font-size: 15.5px;
}
.drop-sub {
  font-size: 13.5px;
  color: var(--text-2);
}
.drop-formats {
  display: inline-flex;
  white-space: nowrap;
  align-items: center;
  gap: 5px;
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--text-3);
  letter-spacing: 0.02em;
}

/* Loaded file */
.file {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px;
  border-radius: var(--radius);
  background: var(--surface-solid);
  border: 1px solid var(--border);
}
.cover {
  flex: none;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: var(--accent-grad);
  box-shadow: var(--shadow);
}
.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation: fade-in 0.4s var(--ease);
}
.cover-ph {
  width: 30px;
  height: 30px;
  color: rgba(255, 255, 255, 0.9);
  animation: spin 6s linear infinite;
}
@keyframes fade-in {
  from {
    opacity: 0;
    transform: scale(1.08);
  }
}
.file-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}
.file-name {
  max-width: 100%;
  font-weight: 650;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.file-sub {
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.dot {
  margin: 0 5px;
}
.file-actions {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.danger:hover {
  --btn-fg: var(--danger) !important;
  --btn-bg: var(--danger-soft) !important;
}

.privacy {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 12px 2px 0;
  font-size: 12.5px;
  color: var(--text-3);
  line-height: 1.4;
}
.privacy svg {
  flex: none;
  color: var(--success);
}
.divider {
  height: 1px;
  margin: 18px -18px 16px;
  background: var(--border);
}

/* Form */
.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.row {
  display: flex;
  gap: 12px;
}
.grow {
  flex: 1;
  min-width: 0;
}
.dur {
  width: 128px;
  flex: none;
}
.hint {
  margin: -8px 2px 0;
  font-size: 12px;
  color: var(--text-3);
}
.actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}
.reset {
  width: 48px;
}
.reset:active svg {
  transform: rotate(-120deg);
}
.reset svg {
  transition: transform 0.4s var(--ease-spring);
}
.kbd-hint {
  margin: -4px 0 0;
  text-align: center;
  font-size: 12px;
  color: var(--text-3);
}
@media (hover: none) {
  .kbd-hint {
    display: none;
  }
}

.swap-enter-active,
.swap-leave-active {
  transition:
    opacity 0.2s var(--ease),
    transform 0.3s var(--ease-spring);
}
.swap-enter-from,
.swap-leave-to {
  opacity: 0;
  transform: scale(0.96);
}
</style>
