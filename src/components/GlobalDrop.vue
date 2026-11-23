<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ShieldCheck, Upload } from 'lucide-vue-next'
import { loadFile } from '@/store'
import { toast } from '@/composables/toast'

/** Lets users drop a file anywhere on the page. */
const { t } = useI18n()
const active = ref(false)
let depth = 0

const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')

function enter(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  depth++
  active.value = true
}
function over(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}
function leave(e: DragEvent) {
  if (!hasFiles(e)) return
  depth = Math.max(0, depth - 1)
  if (!depth) active.value = false
}
function drop(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  depth = 0
  active.value = false
  const files = e.dataTransfer?.files
  if (!files?.length) return
  if (files.length > 1) toast(t('toast.onlyOne'), 'info')
  void loadFile(files[0])
}

onMounted(() => {
  window.addEventListener('dragenter', enter)
  window.addEventListener('dragover', over)
  window.addEventListener('dragleave', leave)
  window.addEventListener('drop', drop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragenter', enter)
  window.removeEventListener('dragover', over)
  window.removeEventListener('dragleave', leave)
  window.removeEventListener('drop', drop)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="gd">
      <div v-if="active" class="gd" aria-hidden="true">
        <div class="gd-box">
          <span class="gd-icon"><Upload /></span>
          <strong>{{ t('drop.overlay') }}</strong>
          <span class="gd-hint"><ShieldCheck :size="15" />{{ t('drop.overlayHint') }}</span>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.gd {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: grid;
  place-items: center;
  padding: 16px;
  background: color-mix(in srgb, var(--bg) 70%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  pointer-events: none;
}
.gd-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: min(560px, 100%);
  padding: 56px 24px;
  border-radius: 32px;
  border: 2px dashed var(--accent);
  background: var(--surface);
  box-shadow:
    0 0 0 10px var(--accent-soft),
    var(--shadow-lg);
  text-align: center;
  font-size: 18px;
}
.gd-icon {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 20px;
  color: #fff;
  background: var(--accent-grad);
  animation: float 1.2s ease-in-out infinite;
}
.gd-icon svg {
  width: 28px;
  height: 28px;
}
@keyframes float {
  50% {
    transform: translateY(-6px);
  }
}
.gd-hint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  color: var(--text-2);
}
.gd-hint svg {
  color: var(--success);
}
.gd-enter-active,
.gd-leave-active {
  transition: opacity 0.2s var(--ease);
}
.gd-enter-active .gd-box {
  transition: transform 0.35s var(--ease-spring);
}
.gd-enter-from,
.gd-leave-to {
  opacity: 0;
}
.gd-enter-from .gd-box {
  transform: scale(0.92);
}
</style>
