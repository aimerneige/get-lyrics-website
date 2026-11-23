<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppHeader from './components/AppHeader.vue'
import AppFooter from './components/AppFooter.vue'
import SourcePanel from './components/SourcePanel.vue'
import ResultsPanel from './components/ResultsPanel.vue'
import LyricsPanel from './components/lyrics/LyricsPanel.vue'
import GlobalDrop from './components/GlobalDrop.vue'
import SideSheet from './components/ui/SideSheet.vue'
import ToastHost from './components/ui/ToastHost.vue'
import TokenDialog from './components/TokenDialog.vue'
import { useMediaQuery } from './composables/media'
import { selected, status } from './store'

const { t } = useI18n()
const wide = useMediaQuery('(min-width: 1200px)')
const stacked = useMediaQuery('(max-width: 819px)')
const sheetOpen = ref(false)
const source = ref<InstanceType<typeof SourcePanel> | null>(null)
const resultsEl = ref<HTMLElement | null>(null)

function onPick() {
  if (!wide.value) sheetOpen.value = true
}
watch(wide, (w) => w && (sheetOpen.value = false))
watch(selected, (s) => !s && (sheetOpen.value = false))

// On phones, bring results into view once a search finishes
watch(status, async (s, prev) => {
  if (stacked.value && prev === 'loading' && s !== 'loading') {
    await nextTick()
    resultsEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
})

function onKey(e: KeyboardEvent) {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
  const el = e.target as HTMLElement
  if (el.closest('input, textarea, [contenteditable]')) return
  e.preventDefault()
  window.scrollTo({ top: 0, behavior: 'smooth' })
  source.value?.focusTitle()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function home() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <div class="bg" aria-hidden="true"><span class="blob b1" /><span class="blob b2" /></div>
  <AppHeader @home="home" />

  <main class="main">
    <section class="hero">
      <h1>{{ t('app.tagline') }}</h1>
      <p>{{ t('app.subtitle') }}</p>
    </section>

    <div class="grid" :class="{ wide }">
      <div class="col col-src">
        <SourcePanel ref="source" />
      </div>
      <div ref="resultsEl" class="col col-res">
        <ResultsPanel @pick="onPick" />
      </div>
      <div v-if="wide" class="col col-lyr">
        <LyricsPanel :result="selected" fit />
      </div>
    </div>
  </main>

  <AppFooter />

  <SideSheet v-if="!wide" :open="sheetOpen && !!selected" :label="t('preview.section')" @close="sheetOpen = false">
    <LyricsPanel :result="selected" in-sheet @close="sheetOpen = false" />
  </SideSheet>

  <TokenDialog />
  <GlobalDrop />
  <ToastHost />
</template>

<style scoped>
.bg {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}
.blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
}
.b1 {
  width: 620px;
  height: 620px;
  top: -260px;
  left: -160px;
  background: var(--bg-blob-1);
  animation: drift 22s ease-in-out infinite alternate;
}
.b2 {
  width: 560px;
  height: 560px;
  top: 120px;
  right: -220px;
  background: var(--bg-blob-2);
  animation: drift 26s ease-in-out infinite alternate-reverse;
}
@keyframes drift {
  to {
    transform: translate(80px, 60px) scale(1.1);
  }
}

.main {
  max-width: 1440px;
  margin: 0 auto;
  padding: 0 clamp(14px, 3vw, 32px);
}
.hero {
  padding: clamp(24px, 5vw, 44px) 4px clamp(18px, 3vw, 28px);
  max-width: 760px;
}
.hero h1 {
  margin: 0;
  font-size: clamp(26px, 4vw, 38px);
  line-height: 1.15;
  font-weight: 800;
  letter-spacing: -0.025em;
  background: linear-gradient(120deg, var(--text) 30%, var(--accent-text) 70%, var(--accent-2));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
:lang(zh-CN) .hero h1,
:lang(ja) .hero h1 {
  letter-spacing: 0;
}
.hero p {
  margin: 10px 0 0;
  font-size: clamp(14.5px, 1.6vw, 16px);
  color: var(--text-2);
}

.grid {
  display: grid;
  gap: 20px;
  grid-template-columns: minmax(320px, 380px) minmax(0, 1fr);
  align-items: start;
}
.grid.wide {
  grid-template-columns: 370px minmax(340px, 1fr) minmax(440px, 1.2fr);
}
.col-src,
.col-lyr {
  position: sticky;
  top: calc(var(--header-h) + 16px);
}
.col-res {
  scroll-margin-top: calc(var(--header-h) + 12px);
}
@media (max-width: 819px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .col-src {
    position: static;
  }
}
</style>
