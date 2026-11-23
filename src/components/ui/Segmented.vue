<script setup lang="ts" generic="T extends string">
import { nextTick, onMounted, ref, watch, onBeforeUnmount } from 'vue'

export interface SegOption<V extends string = string> {
  value: V
  label: string
  count?: number
  disabled?: boolean
}

const props = withDefaults(defineProps<{ options: SegOption<T>[]; modelValue: T; size?: 'sm' | 'md'; label?: string }>(), {
  size: 'md',
  label: '',
})
const emit = defineEmits<{ 'update:modelValue': [T] }>()

const root = ref<HTMLElement | null>(null)
const ind = ref({ x: 0, w: 0, ready: false })

function measure() {
  const el = root.value?.querySelector<HTMLElement>('[aria-checked="true"]')
  if (!el) return
  ind.value = { x: el.offsetLeft, w: el.offsetWidth, ready: true }
}

let ro: ResizeObserver | null = null
onMounted(() => {
  measure()
  ro = new ResizeObserver(measure)
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(
  () => [props.modelValue, props.options.map((o) => o.label + o.count).join()],
  () => nextTick(measure),
)

function pick(o: SegOption<T>) {
  if (!o.disabled) emit('update:modelValue', o.value)
}

function onKey(e: KeyboardEvent) {
  const enabled = props.options.filter((o) => !o.disabled)
  const i = enabled.findIndex((o) => o.value === props.modelValue)
  let n = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % enabled.length
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + enabled.length) % enabled.length
  if (n < 0) return
  e.preventDefault()
  emit('update:modelValue', enabled[n].value)
  nextTick(() => root.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}
</script>

<template>
  <div ref="root" class="seg" :class="`seg-${size}`" role="radiogroup" :aria-label="label || undefined" @keydown="onKey">
    <span class="seg-ind" :class="{ ready: ind.ready }" :style="{ transform: `translateX(${ind.x}px)`, width: `${ind.w}px` }" />
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      role="radio"
      class="seg-btn"
      :aria-checked="o.value === modelValue"
      :tabindex="o.value === modelValue ? 0 : -1"
      :disabled="o.disabled"
      @click="pick(o)"
    >
      {{ o.label }}<span v-if="o.count != null" class="seg-count">{{ o.count }}</span>
    </button>
  </div>
</template>

<style scoped>
.seg {
  position: relative;
  display: inline-flex;
  padding: 3px;
  border-radius: 12px;
  background: var(--surface-2);
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}
.seg::-webkit-scrollbar {
  display: none;
}
.seg-ind {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 0;
  border-radius: 9px;
  background: var(--surface-solid);
  box-shadow: var(--shadow-sm), 0 0 0 1px var(--border);
  opacity: 0;
}
.seg-ind.ready {
  opacity: 1;
  transition:
    transform 0.34s var(--ease-spring),
    width 0.34s var(--ease-spring);
}
.seg-btn {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-3);
  white-space: nowrap;
  transition:
    color 0.2s var(--ease),
    transform 0.25s var(--ease-spring);
}
.seg-sm .seg-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12.5px;
}
.seg-btn:hover:not(:disabled) {
  color: var(--text-2);
}
.seg-btn:active:not(:disabled) {
  transform: scale(0.94);
}
.seg-btn[aria-checked='true'] {
  color: var(--text);
}
.seg-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.seg-btn:focus-visible {
  outline-offset: -2px;
}
.seg-count {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 99px;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
  background: var(--surface-3);
  color: var(--text-2);
}
.seg-btn[aria-checked='true'] .seg-count {
  background: var(--accent-soft);
  color: var(--accent-text);
}
</style>
