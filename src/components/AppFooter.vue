<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { Database, Trash2 } from 'lucide-vue-next'
import GithubIcon from './GithubIcon.vue'
import { vRipple } from '@/directives/ripple'
import { cachedCount, clearCache, refreshCacheCount } from '@/store'
import { REPO_URL } from '@/config'

const { t } = useI18n()
const version = __APP_VERSION__
onMounted(refreshCacheCount)
</script>

<template>
  <footer class="ftr">
    <div class="ftr-inner">
      <div class="ftr-col">
        <i18n-t keypath="footer.source" tag="p" scope="global">
          <template #link><a href="https://lrclib.net" target="_blank" rel="noopener noreferrer">LRCLIB</a></template>
        </i18n-t>
        <i18n-t keypath="footer.inspired" tag="p" class="muted" scope="global">
          <template #a><a href="https://github.com/tranxuanthang/lrcget" target="_blank" rel="noopener noreferrer">lrcget</a></template>
          <template #b><a href="https://github.com/NyaomiDEV/Sunamu" target="_blank" rel="noopener noreferrer">Sunamu</a></template>
        </i18n-t>
      </div>
      <div class="ftr-col right">
        <div class="cache">
          <Database :size="14" />
          <span>{{ t('footer.cache', cachedCount) }}</span>
          <button v-if="cachedCount" v-ripple type="button" class="btn btn-ghost btn-sm" @click="clearCache">
            <Trash2 />{{ t('footer.clearCache') }}
          </button>
        </div>
        <div class="keys">
          <span><kbd>/</kbd> {{ t('footer.keys.focus') }}</span>
          <span><kbd>Enter</kbd> {{ t('footer.keys.search') }}</span>
          <span><kbd>Space</kbd> {{ t('footer.keys.play') }}</span>
        </div>
        <a class="repo" :href="REPO_URL" target="_blank" rel="noopener noreferrer">
          <GithubIcon class="gh" />get-lyrics-website <span class="ver">v{{ version }}</span>
        </a>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.ftr {
  margin-top: 40px;
  border-top: 1px solid var(--border);
}
.ftr-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 20px;
  max-width: 1440px;
  margin: 0 auto;
  padding: 24px clamp(14px, 3vw, 32px) max(28px, env(safe-area-inset-bottom));
  font-size: 13px;
  color: var(--text-2);
}
.ftr-col p {
  margin: 0 0 4px;
}
.muted {
  color: var(--text-3);
}
.right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.cache {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  color: var(--text-3);
}
.keys {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  color: var(--text-3);
  font-size: 12px;
}
@media (hover: none) {
  .keys {
    display: none;
  }
}
.repo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
}
.gh {
  width: 16px;
  height: 16px;
}
.ver {
  color: var(--text-3);
  font-size: 12px;
}
@media (max-width: 640px) {
  .right {
    align-items: flex-start;
  }
}
</style>
