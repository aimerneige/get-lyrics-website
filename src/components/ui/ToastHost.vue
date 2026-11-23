<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-vue-next'
import { dismissToast, toasts } from '@/composables/toast'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const icons = { success: CircleCheck, error: CircleAlert, warning: TriangleAlert, info: Info }
</script>

<template>
  <div class="toasts" role="region" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="item in toasts" :key="item.id" class="toast" :class="`t-${item.kind}`" role="status">
        <component :is="icons[item.kind]" class="t-icon" :size="18" />
        <span class="t-msg">{{ item.message }}</span>
        <button type="button" class="t-close" :aria-label="t('toast.dismiss')" @click="dismissToast(item.id)">
          <X :size="14" />
        </button>
        <span v-if="item.duration > 0" class="t-bar" :style="{ animationDuration: `${item.duration}ms` }" />
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  z-index: 1100;
  left: 50%;
  bottom: max(20px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  gap: 10px;
  width: min(440px, calc(100vw - 24px));
  pointer-events: none;
}
.toast {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: fit-content;
  max-width: 100%;
  padding: 11px 10px 11px 14px;
  border-radius: 14px;
  background: var(--surface-solid);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  pointer-events: auto;
}
.t-icon {
  flex: none;
}
.t-success .t-icon {
  color: var(--success);
}
.t-error .t-icon {
  color: var(--danger);
}
.t-warning .t-icon {
  color: var(--warning);
}
.t-info .t-icon {
  color: var(--accent);
}
.t-msg {
  font-size: 14px;
  font-weight: 550;
  line-height: 1.4;
}
.t-close {
  flex: none;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  color: var(--text-3);
  transition:
    background-color 0.15s,
    transform 0.25s var(--ease-spring);
}
.t-close:hover {
  background: var(--surface-2);
  color: var(--text);
}
.t-close:active {
  transform: scale(0.85);
}
.t-bar {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 2px;
  width: 100%;
  transform-origin: left;
  background: currentColor;
  opacity: 0.25;
  animation: bar linear forwards;
}
.t-success .t-bar {
  color: var(--success);
}
.t-error .t-bar {
  color: var(--danger);
}
.t-warning .t-bar {
  color: var(--warning);
}
.t-info .t-bar {
  color: var(--accent);
}
@keyframes bar {
  to {
    transform: scaleX(0);
  }
}
.toast-enter-active {
  transition:
    opacity 0.25s var(--ease),
    transform 0.4s var(--ease-spring);
}
.toast-leave-active {
  transition:
    opacity 0.2s var(--ease),
    transform 0.2s var(--ease);
}
.toast-enter-from {
  opacity: 0;
  transform: translateY(16px) scale(0.92);
}
.toast-leave-to {
  opacity: 0;
  transform: scale(0.92);
}
.toast-move {
  transition: transform 0.3s var(--ease);
}
</style>
