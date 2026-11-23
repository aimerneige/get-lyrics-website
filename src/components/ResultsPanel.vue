<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AudioLines, Captions, ChevronRight, Database, FileText, ListMusic, Music, RotateCcw, SearchX, Sparkles, WifiOff } from 'lucide-vue-next'
import Segmented from './ui/Segmented.vue'
import { vRipple } from '@/directives/ripple'
import { formatDuration } from '@/lib/lrc'
import type { RankedResult } from '@/lib/match'
import {
  describeError,
  filter,
  filteredResults,
  form,
  fromCache,
  results,
  runSearch,
  searchError,
  searchSeq,
  selectedKey,
  status,
  type ResultFilter,
} from '@/store'

const emit = defineEmits<{ pick: [string] }>()
const { t } = useI18n()

const counts = computed(() => {
  const r = results.value
  return {
    all: r.length,
    synced: r.filter((x) => x.syncedLyrics).length,
    word: r.filter((x) => x.hasWordSync).length,
    plain: r.filter((x) => !x.syncedLyrics).length,
  }
})

const filterOptions = computed(() =>
  (['all', 'synced', 'word', 'plain'] as ResultFilter[])
    // Hide filters that would be empty; keep the active one so it never vanishes
    .filter((v) => v === 'all' || counts.value[v] > 0 || filter.value === v)
    .map((v) => ({ value: v, label: t(`results.filter.${v}`), count: counts.value[v] })),
)

const bestKey = computed(() => {
  const top = results.value[0]
  return top && top.score >= 70 ? top.key : null
})

function deltaLabel(r: RankedResult) {
  if (r.durationDelta == null) return null
  const d = Math.round(r.durationDelta)
  if (Math.abs(r.durationDelta) <= 1.5) return { text: t('badge.exact'), cls: 'badge-success' }
  return { text: t('badge.diff', { d: d > 0 ? `+${d}` : d }), cls: Math.abs(d) <= 5 ? 'badge-warning' : '' }
}

function pick(r: RankedResult) {
  selectedKey.value = r.key
  emit('pick', r.key)
}

const multiSource = computed(() => new Set(results.value.map((r) => r.provider)).size > 1)

const hasArtistOrAlbum = computed(() => !!(form.artist.trim() || form.album.trim()))
</script>

<template>
  <section class="card panel" aria-labelledby="res-title" :aria-busy="status === 'loading'">
    <header class="head">
      <h2 id="res-title" class="section-title">
        <ListMusic :size="15" />{{ t('results.section') }}
        <span v-if="status === 'done'" class="count">{{ t('results.count', results.length) }}</span>
      </h2>
      <span v-if="status === 'done' && fromCache && results.length" class="badge"><Database />{{ t('results.cached') }}</span>
    </header>

    <div v-if="status === 'done' && results.length" class="filters">
      <Segmented v-model="filter" :options="filterOptions" size="sm" :label="t('results.section')" />
    </div>

    <!-- Loading -->
    <div v-if="status === 'loading'" class="list">
      <div v-for="i in 5" :key="i" class="sk-card" :style="{ animationDelay: `${i * 60}ms` }">
        <div class="skeleton sk-icon" />
        <div class="sk-lines">
          <div class="skeleton" style="width: 62%; height: 14px" />
          <div class="skeleton" style="width: 40%; height: 11px" />
          <div class="sk-badges">
            <div class="skeleton" style="width: 52px; height: 18px; border-radius: 99px" />
            <div class="skeleton" style="width: 40px; height: 18px; border-radius: 99px" />
          </div>
        </div>
      </div>
    </div>

    <!-- Idle -->
    <div v-else-if="status === 'idle'" class="state">
      <div class="state-art">
        <span class="orb" /><Music class="state-icon" />
      </div>
      <h3>{{ t('results.idle.title') }}</h3>
      <p>{{ t('results.idle.desc') }}</p>
      <ol class="steps">
        <li><span>1</span>{{ t('results.idle.step1') }}</li>
        <li><span>2</span>{{ t('results.idle.step2') }}</li>
        <li><span>3</span>{{ t('results.idle.step3') }}</li>
      </ol>
    </div>

    <!-- Error -->
    <div v-else-if="status === 'error'" class="state">
      <div class="state-art err"><WifiOff class="state-icon" /></div>
      <h3>{{ t('results.error.title') }}</h3>
      <p>{{ describeError(searchError) }}</p>
      <button v-ripple type="button" class="btn btn-soft" @click="runSearch()"><RotateCcw />{{ t('results.error.retry') }}</button>
    </div>

    <!-- No results -->
    <div v-else-if="!results.length" class="state">
      <div class="state-art"><SearchX class="state-icon" /></div>
      <h3>{{ t('results.none.title') }}</h3>
      <p>{{ t('results.none.desc') }}</p>
      <button v-if="hasArtistOrAlbum" v-ripple type="button" class="btn btn-soft" @click="runSearch({ titleOnly: true })">
        <Sparkles />{{ t('results.none.titleOnly') }}
      </button>
    </div>

    <!-- Results -->
    <template v-else>
      <TransitionGroup :key="searchSeq" tag="ul" name="res" class="list" :aria-label="t('results.section')">
        <li
          v-for="(r, i) in filteredResults"
          :key="r.key"
          :style="{ '--i': Math.min(i, 12) }"
        >
          <button v-ripple type="button" class="res" :class="{ 'is-selected': r.key === selectedKey }" :aria-pressed="r.key === selectedKey" @click="pick(r)">
            <span class="res-icon" :class="{ synced: !!r.syncedLyrics, word: r.hasWordSync }">
              <AudioLines v-if="r.hasWordSync" />
              <Captions v-else-if="r.syncedLyrics" />
              <FileText v-else />
            </span>
            <span class="res-body">
              <span class="res-title">{{ r.title || '—' }}</span>
              <span class="res-sub">
                <span>{{ r.artist || '—' }}</span>
                <template v-if="r.album"><span class="sep">·</span><span class="alb">{{ r.album }}</span></template>
              </span>
              <span class="res-badges">
                <span v-if="r.key === bestKey" class="badge badge-grad"><Sparkles />{{ t('results.best') }}</span>
                <span v-if="r.hasWordSync" class="badge badge-accent">{{ t('badge.word') }}</span>
                <span v-else-if="r.syncedLyrics" class="badge badge-accent">{{ t('badge.synced') }}</span>
                <span v-if="r.translation" class="badge badge-human">{{ t('badge.trans') }}</span>
                <span v-if="r.romaji" class="badge badge-human">{{ t('badge.roma') }}</span>
                <span v-if="r.instrumental" class="badge">{{ t('badge.instrumental') }}</span>
                <span v-else-if="!r.syncedLyrics && r.plainLyrics" class="badge">{{ t('badge.plain') }}</span>
                <span v-if="deltaLabel(r)" class="badge" :class="deltaLabel(r)!.cls">{{ deltaLabel(r)!.text }}</span>
              </span>
            </span>
            <span class="res-side">
              <span class="res-dur">{{ formatDuration(r.duration) }}</span>
              <span v-if="multiSource" class="res-src">{{ t(`providers.${r.provider}`) }}</span>
            </span>
            <ChevronRight class="res-chev" />
          </button>
        </li>
      </TransitionGroup>
      <p v-if="!filteredResults.length" class="filtered-empty">{{ t('results.filteredEmpty') }}</p>
    </template>
  </section>
</template>

<style scoped>
.panel {
  padding: 18px 14px 14px;
  display: flex;
  flex-direction: column;
  min-height: 420px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 4px;
  min-height: 24px;
}
.count {
  margin-left: 2px;
  font-weight: 550;
  text-transform: none;
  letter-spacing: 0;
  color: var(--text-3);
}
.count::before {
  content: '· ';
}
.filters {
  margin: 12px 0 4px;
  padding: 0 2px;
}

.list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* result row */
.res {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px;
  text-align: left;
  border-radius: var(--radius);
  border: 1px solid transparent;
  background: transparent;
  overflow: hidden;
  isolation: isolate;
  transition:
    background-color 0.18s var(--ease),
    border-color 0.18s var(--ease),
    box-shadow 0.2s var(--ease),
    transform 0.3s var(--ease-spring);
}
.res > :not(.ripple-host) {
  position: relative;
  z-index: 1;
}
.res:hover {
  background: var(--surface-2);
}
.res:active {
  transform: scale(0.985);
}
.res.is-selected {
  background: var(--surface-solid);
  border-color: color-mix(in srgb, var(--accent) 55%, transparent);
  box-shadow:
    0 0 0 3px var(--accent-soft),
    var(--shadow);
}
.res-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text-3);
  transition: transform 0.35s var(--ease-spring);
}
.res-icon svg {
  width: 19px;
  height: 19px;
}
.res-icon.synced {
  background: var(--accent-soft);
  color: var(--accent-text);
}
.res-icon.word {
  background: var(--accent-grad);
  color: #fff;
}
.res:hover .res-icon {
  transform: scale(1.06) rotate(-4deg);
}
.res-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.res-title {
  font-weight: 650;
  font-size: 14.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.res-sub {
  display: flex;
  min-width: 0;
  font-size: 12.5px;
  color: var(--text-2);
  white-space: nowrap;
  overflow: hidden;
}
.res-sub > span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.res-sub > span:first-child {
  flex-shrink: 0;
  max-width: 70%;
}
.sep {
  flex: none;
  margin: 0 5px;
  color: var(--text-3);
}
.alb {
  color: var(--text-3);
}
.res-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}
.res-dur {
  flex: none;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text-2);
}
.res-side {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}
.res-src {
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.02em;
  color: var(--text-3);
}
.badge-human {
  background: color-mix(in srgb, var(--accent-2) 13%, transparent);
  color: color-mix(in srgb, var(--accent-2) 85%, var(--text));
}
.res-chev {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--text-3);
  margin-left: -4px;
  transition: transform 0.25s var(--ease);
}
.res:hover .res-chev,
.res.is-selected .res-chev {
  transform: translateX(2px);
  color: var(--accent);
}

/* staggered entrance */
.res-enter-active {
  transition:
    opacity 0.35s var(--ease),
    transform 0.45s var(--ease-spring);
  transition-delay: calc(var(--i) * 35ms);
}
.res-leave-active {
  transition: opacity 0.15s var(--ease);
  position: absolute;
  visibility: hidden;
}
.res-enter-from {
  opacity: 0;
  transform: translateY(10px);
}
.res-leave-to {
  opacity: 0;
}
.res-move {
  transition: transform 0.3s var(--ease);
}

/* skeleton */
.sk-card {
  display: flex;
  gap: 12px;
  padding: 12px;
  animation: fade-up 0.4s var(--ease) both;
}
.sk-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  flex: none;
}
.sk-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 2px;
}
.sk-badges {
  display: flex;
  gap: 6px;
}
@keyframes fade-up {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

/* states */
.state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 32px 20px;
  animation: fade-up 0.45s var(--ease);
}
.state h3 {
  margin: 14px 0 6px;
  font-size: 17px;
}
.state p {
  margin: 0 0 18px;
  max-width: 340px;
  font-size: 14px;
  color: var(--text-2);
}
.state-art {
  position: relative;
  display: grid;
  place-items: center;
  width: 76px;
  height: 76px;
  border-radius: 24px;
  background: var(--accent-soft);
  color: var(--accent-text);
}
.state-art.err {
  background: var(--danger-soft);
  color: var(--danger);
}
.state-icon {
  position: relative;
  width: 32px;
  height: 32px;
}
.orb {
  position: absolute;
  inset: -10px;
  border-radius: 32px;
  background: var(--accent-grad);
  opacity: 0.16;
  filter: blur(14px);
  animation: breathe 3.2s ease-in-out infinite;
}
@keyframes breathe {
  50% {
    transform: scale(1.14);
    opacity: 0.28;
  }
}
.steps {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 0;
  padding: 0;
}
.steps li {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 14px 0 6px;
  border-radius: 99px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
  background: var(--surface-2);
}
.steps span {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  font-size: 12px;
  color: #fff;
  background: var(--accent-grad);
}
.filtered-empty {
  margin: 24px 0;
  text-align: center;
  color: var(--text-3);
  font-size: 14px;
}
</style>
