<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FileAudio, Pause, Play, Timer } from 'lucide-vue-next'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'
import { PlaybackKey } from './playback-key'

const { t } = useI18n()
const pb = inject(PlaybackKey)!
const track = ref<HTMLElement | null>(null)
const dragging = ref(false)

const pct = computed(() => (pb.duration.value ? Math.min(1, pb.time.value / pb.duration.value) : 0))

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function seekAt(clientX: number) {
  const el = track.value
  if (!el || !pb.duration.value) return
  const r = el.getBoundingClientRect()
  pb.seek(((clientX - r.left) / r.width) * pb.duration.value)
}
function down(e: PointerEvent) {
  dragging.value = true
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  seekAt(e.clientX)
}
function move(e: PointerEvent) {
  if (dragging.value) seekAt(e.clientX)
}
function up() {
  dragging.value = false
}
function key(e: KeyboardEvent) {
  const step = e.shiftKey ? 10000 : 5000
  if (e.key === 'ArrowRight') pb.seek(pb.time.value + step)
  else if (e.key === 'ArrowLeft') pb.seek(pb.time.value - step)
  else if (e.key === 'Home') pb.seek(0)
  else if (e.key === 'End') pb.seek(pb.duration.value)
  else return
  e.preventDefault()
}
</script>

<template>
  <div class="player">
    <button
      v-ripple
      v-tooltip="pb.playing.value ? t('player.pause') : t('player.play')"
      type="button"
      class="btn btn-primary btn-icon play"
      :aria-label="pb.playing.value ? t('player.pause') : t('player.play')"
      @click="pb.toggle()"
    >
      <Transition name="pp" mode="out-in">
        <Pause v-if="pb.playing.value" key="pa" />
        <Play v-else key="pl" class="play-icon" />
      </Transition>
    </button>
    <div class="mid">
      <div class="meta">
        <span
          v-tooltip="pb.hasAudio.value ? '' : t('player.simulatedHint')"
          class="src"
          :class="{ sim: !pb.hasAudio.value }"
          tabindex="0"
        >
          <FileAudio v-if="pb.hasAudio.value" :size="13" />
          <Timer v-else :size="13" />
          {{ pb.hasAudio.value ? t('player.ownFile') : t('player.simulated') }}
        </span>
        <span class="time">{{ fmt(pb.time.value) }} / {{ fmt(pb.duration.value) }}</span>
      </div>
      <div
        ref="track"
        class="track"
        :class="{ dragging }"
        role="slider"
        tabindex="0"
        :aria-valuemin="0"
        :aria-valuemax="Math.round(pb.duration.value / 1000)"
        :aria-valuenow="Math.round(pb.time.value / 1000)"
        :aria-valuetext="fmt(pb.time.value)"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @keydown="key"
      >
        <div class="rail"><div class="fill" :style="{ transform: `scaleX(${pct})` }" /></div>
        <div class="thumb" :style="{ left: `${pct * 100}%` }" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.player {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--radius);
  background: var(--surface-solid);
  border: 1px solid var(--border);
}
.play {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 50%;
}
.play-icon {
  margin-left: 2px;
}
.pp-enter-active,
.pp-leave-active {
  transition:
    transform 0.22s var(--ease-spring),
    opacity 0.15s;
}
.pp-enter-from,
.pp-leave-to {
  transform: scale(0.3);
  opacity: 0;
}
.mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}
.src {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
  color: var(--text-2);
  border-radius: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.src.sim {
  cursor: help;
  color: var(--text-3);
}
.time {
  flex: none;
  font-family: var(--font-mono);
  color: var(--text-3);
  font-size: 11.5px;
}
.track {
  position: relative;
  height: 16px;
  display: flex;
  align-items: center;
  cursor: pointer;
  touch-action: none;
  border-radius: 8px;
}
.rail {
  width: 100%;
  height: 5px;
  border-radius: 99px;
  background: var(--surface-3);
  overflow: hidden;
  transition: height 0.15s var(--ease);
}
.track:hover .rail,
.track.dragging .rail {
  height: 7px;
}
.fill {
  width: 100%;
  height: 100%;
  background: var(--accent-grad);
  transform-origin: left;
}
.thumb {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 14px;
  margin: -7px 0 0 -7px;
  border-radius: 50%;
  background: #fff;
  box-shadow:
    0 0 0 2px var(--accent),
    0 2px 6px rgba(0, 0, 0, 0.25);
  transform: scale(0);
  transition: transform 0.2s var(--ease-spring);
}
.track:hover .thumb,
.track:focus-visible .thumb,
.track.dragging .thumb {
  transform: scale(1);
}
.track.dragging .thumb {
  transform: scale(1.2);
}
</style>
