<script setup lang="ts">
import { inject } from 'vue'
import type { LyricLine } from '@/lib/lrc'
import { OffsetKey, PlaybackKey } from './playback-key'

/** Active line with per-word progressive fill. Isolated so only it re-renders every frame. */
const props = defineProps<{ line: LyricLine }>()
const pb = inject(PlaybackKey)!
const offset = inject(OffsetKey)!

function progress(i: number): number {
  const words = props.line.words!
  const t = pb.time.value - offset.value
  const start = words[i].time
  const end = words[i + 1]?.time ?? props.line.end ?? start + 600
  if (t <= start) return 0
  if (t >= end) return 1
  return (t - start) / Math.max(1, end - start)
}
</script>

<template>
  <span class="kara">
    <span v-for="(w, i) in line.words" :key="i" class="w" :style="{ '--p': progress(i) }">{{ w.text }}</span>
  </span>
</template>

<style scoped>
.w {
  white-space: pre-wrap;
  background: linear-gradient(
    90deg,
    var(--lyric-on) calc(var(--p) * 100%),
    var(--lyric-off) calc(var(--p) * 100%)
  );
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
</style>
