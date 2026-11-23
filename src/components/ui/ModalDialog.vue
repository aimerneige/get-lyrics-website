<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { vRipple } from '@/directives/ripple'

/** Centered dialog — the app's replacement for native prompt/confirm. */
const props = defineProps<{ open: boolean; title: string; closeLabel: string }>()
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLElement | null>(null)
const titleId = `dlg-${Math.random().toString(36).slice(2, 8)}`
let lastFocus: HTMLElement | null = null

function focusables(): HTMLElement[] {
  return Array.from(
    panel.value?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"]), a[href]') ?? [],
  )
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  } else if (e.key === 'Tab') {
    // Keep focus inside the dialog
    const f = focusables()
    if (!f.length) return
    const first = f[0]
    const last = f[f.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
}

watch(
  () => props.open,
  async (o) => {
    if (o) {
      lastFocus = document.activeElement as HTMLElement
      document.documentElement.style.overflow = 'hidden'
      document.addEventListener('keydown', onKey)
      await nextTick()
      const auto = panel.value?.querySelector<HTMLElement>('[autofocus], input')
      ;(auto ?? panel.value)?.focus({ preventScroll: true })
    } else {
      document.documentElement.style.overflow = ''
      document.removeEventListener('keydown', onKey)
      lastFocus?.focus?.({ preventScroll: true })
    }
  },
)
onBeforeUnmount(() => {
  document.documentElement.style.overflow = ''
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="dlg">
      <div v-if="open" class="dlg-root">
        <div class="dlg-scrim" @click="emit('close')" />
        <div ref="panel" class="dlg" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
          <header class="dlg-head">
            <slot name="icon" />
            <h2 :id="titleId" class="dlg-title">{{ title }}</h2>
            <button v-ripple type="button" class="btn btn-ghost btn-icon btn-sm" :aria-label="closeLabel" @click="emit('close')">
              <X />
            </button>
          </header>
          <div class="dlg-body"><slot /></div>
          <footer v-if="$slots.footer" class="dlg-foot"><slot name="footer" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.dlg-root {
  position: fixed;
  inset: 0;
  z-index: 950;
  display: grid;
  place-items: center;
  padding: 16px;
}
.dlg-scrim {
  position: absolute;
  inset: 0;
  background: var(--scrim);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
.dlg {
  position: relative;
  width: min(460px, 100%);
  max-height: calc(100dvh - 32px);
  overflow: auto;
  border-radius: var(--radius-xl);
  background: var(--surface-solid);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  outline: none;
}
.dlg-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 14px 0 20px;
}
.dlg-title {
  flex: 1;
  margin: 0;
  font-size: 17px;
  font-weight: 750;
}
.dlg-body {
  padding: 12px 20px 4px;
}
.dlg-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px 20px 20px;
}
.dlg-enter-active,
.dlg-leave-active {
  transition: opacity 0.22s var(--ease);
}
.dlg-enter-active .dlg {
  transition: transform 0.4s var(--ease-spring);
}
.dlg-leave-active .dlg {
  transition: transform 0.18s var(--ease);
}
.dlg-enter-from,
.dlg-leave-to {
  opacity: 0;
}
.dlg-enter-from .dlg {
  transform: scale(0.92) translateY(12px);
}
.dlg-leave-to .dlg {
  transform: scale(0.96);
}
</style>
