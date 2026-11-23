<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

/** Slide-over panel: from the right on tablets, bottom sheet on phones. */
const props = defineProps<{ open: boolean; label: string }>()
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLElement | null>(null)
let lastFocus: HTMLElement | null = null

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented) {
    // Let open menus close first
    if (document.querySelector('.dm-menu')) return
    emit('close')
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
      panel.value?.focus({ preventScroll: true })
    } else {
      document.documentElement.style.overflow = ''
      document.removeEventListener('keydown', onKey)
      lastFocus?.focus?.({ preventScroll: true })
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  document.documentElement.style.overflow = ''
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="sheet-root">
        <div class="sheet-scrim" @click="emit('close')" />
        <div ref="panel" class="sheet" role="dialog" aria-modal="true" :aria-label="label" tabindex="-1">
          <div class="sheet-grip" aria-hidden="true" />
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-root {
  position: fixed;
  inset: 0;
  z-index: 800;
}
.sheet-scrim {
  position: absolute;
  inset: 0;
  background: var(--scrim);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
}
.sheet {
  position: absolute;
  top: 12px;
  right: 12px;
  bottom: 12px;
  width: min(560px, calc(100vw - 24px));
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-xl);
  background: var(--bg);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  outline: none;
}
.sheet-grip {
  display: none;
}
@media (max-width: 640px) {
  .sheet {
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    height: calc(100dvh - 40px);
    border-radius: 24px 24px 0 0;
    border-bottom: 0;
  }
  .sheet-grip {
    display: block;
    flex: none;
    width: 40px;
    height: 5px;
    margin: 8px auto 0;
    border-radius: 99px;
    background: var(--surface-3);
  }
}
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.3s var(--ease);
}
.sheet-enter-active .sheet {
  transition: transform 0.42s var(--ease);
}
.sheet-leave-active .sheet {
  transition: transform 0.28s var(--ease);
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}
.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  transform: translateX(calc(100% + 24px));
}
@media (max-width: 640px) {
  .sheet-enter-from .sheet,
  .sheet-leave-to .sheet {
    transform: translateY(100%);
  }
}
</style>
