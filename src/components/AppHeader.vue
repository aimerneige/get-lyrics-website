<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, KeyRound, Languages, Moon, Sun } from 'lucide-vue-next'
import DropMenu from './ui/DropMenu.vue'
import GithubIcon from './GithubIcon.vue'
import { currentLocale, currentMeta, locales } from '@/i18n'
import { theme, toggleTheme } from '@/composables/theme'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'
import { REPO_URL } from '@/config'
import { apiState, tokenDialogOpen } from '@/lib/api'

defineEmits<{ home: [] }>()

const { t } = useI18n()
const langItems = computed(() =>
  locales.map((l) => ({ value: l.code, label: l.nativeName, hint: l.nativeName !== l.name ? l.name : undefined })),
)

function onTheme(e: MouseEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  toggleTheme({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
}
</script>

<template>
  <header class="hdr">
    <div class="hdr-inner">
      <a class="brand" href="./" @click.prevent="$emit('home')">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none"><path d="M9 18.5a3 3 0 1 1-2-2.83V6l10-2v11.5a3 3 0 1 1-2-2.83V7.45L9 8.65v9.85Z" fill="currentColor" /></svg>
        </span>
        <span class="brand-name">{{ t('app.name') }}</span>
      </a>

      <nav class="hdr-actions">
        <DropMenu v-model="currentLocale" :items="langItems" align="end" :width="200" :label="t('header.language')">
          <template #default="{ toggle, attrs, open }">
            <button
              v-ripple
              v-tooltip="{ text: t('header.language'), placement: 'bottom' }"
              v-bind="attrs"
              type="button"
              class="btn btn-ghost lang-btn"
              :class="{ 'is-open': open }"
              :aria-label="t('header.language')"
              @click="toggle"
            >
              <Languages />
              <span class="lang-name">{{ currentMeta.nativeName }}</span>
              <ChevronDown class="chev" />
            </button>
          </template>
        </DropMenu>

        <button
          v-if="apiState === 'locked' || apiState === 'ready'"
          v-ripple
          v-tooltip="{ text: t('header.token'), placement: 'bottom' }"
          type="button"
          class="btn btn-ghost btn-icon key-btn"
          :aria-label="t('header.token')"
          @click="tokenDialogOpen = true"
        >
          <KeyRound />
          <span class="key-dot" :class="apiState" aria-hidden="true" />
        </button>

        <button
          v-ripple
          v-tooltip="{ text: theme === 'dark' ? t('header.toLight') : t('header.toDark'), placement: 'bottom' }"
          type="button"
          class="btn btn-ghost btn-icon theme-btn"
          :aria-label="theme === 'dark' ? t('header.toLight') : t('header.toDark')"
          @click="onTheme"
        >
          <Transition name="spin-swap" mode="out-in">
            <Moon v-if="theme === 'dark'" key="m" />
            <Sun v-else key="s" />
          </Transition>
        </button>

        <a
          v-ripple
          v-tooltip="{ text: t('header.github'), placement: 'bottom' }"
          class="btn btn-ghost btn-icon gh"
          :href="REPO_URL"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="t('header.github')"
        >
          <GithubIcon />
        </a>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.hdr {
  position: sticky;
  top: 0;
  z-index: 100;
  height: var(--header-h);
  background: color-mix(in srgb, var(--bg) 86%, transparent);
  backdrop-filter: blur(16px) saturate(1.5);
  -webkit-backdrop-filter: blur(16px) saturate(1.5);
  border-bottom: 1px solid var(--border);
}
.hdr-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 0 clamp(14px, 3vw, 32px);
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
  text-decoration: none !important;
  border-radius: 10px;
}
.brand-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  color: #fff;
  background: var(--accent-grad);
  box-shadow: 0 6px 16px -6px rgba(124, 92, 255, 0.7);
  transition: transform 0.4s var(--ease-spring);
}
.brand-mark svg {
  width: 20px;
  height: 20px;
}
.brand:hover .brand-mark {
  transform: rotate(-8deg) scale(1.06);
}
.brand-name {
  font-size: 17px;
  font-weight: 750;
  letter-spacing: -0.01em;
}
.hdr-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}
.lang-btn {
  padding: 0 10px 0 12px;
  gap: 6px;
}
.lang-btn .chev {
  width: 15px;
  height: 15px;
  color: var(--text-3);
  transition: transform 0.25s var(--ease);
}
.lang-btn.is-open .chev {
  transform: rotate(180deg);
}
.lang-btn.is-open {
  --btn-bg: var(--surface-2);
}
.gh {
  text-decoration: none !important;
}
.key-dot {
  position: absolute;
  top: 9px;
  right: 9px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 2px solid var(--bg);
  box-sizing: content-box;
  transition: background-color 0.3s;
}
.key-dot.ready {
  background: var(--success);
}
.key-dot.locked {
  background: var(--warning);
}
.gh svg {
  width: 20px;
  height: 20px;
}
.theme-btn svg {
  transition: transform 0.3s var(--ease);
}
.spin-swap-enter-active,
.spin-swap-leave-active {
  transition:
    transform 0.28s var(--ease-spring),
    opacity 0.18s var(--ease);
}
.spin-swap-enter-from {
  transform: rotate(-90deg) scale(0.4);
  opacity: 0;
}
.spin-swap-leave-to {
  transform: rotate(90deg) scale(0.4);
  opacity: 0;
}
@media (max-width: 520px) {
  .lang-name {
    display: none;
  }
}
</style>
