<script setup lang="ts" generic="T extends string">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Check } from 'lucide-vue-next'

/**
 * Fully custom listbox menu (no native <select>). Teleported to <body> so
 * it is never clipped by scroll containers; flips upward when space is short.
 */
export interface MenuItem<V extends string = string> {
  value: V
  label: string
  desc?: string
  hint?: string
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    items: MenuItem<T>[]
    modelValue?: T | null
    align?: 'start' | 'end'
    width?: number
    label?: string
  }>(),
  { align: 'start', modelValue: null, width: 0, label: '' },
)
const emit = defineEmits<{ 'update:modelValue': [T]; select: [T] }>()

const open = ref(false)
const active = ref(-1)
const triggerEl = ref<HTMLElement | null>(null)
const menuEl = ref<HTMLElement | null>(null)
const pos = ref({ top: 0, left: 0, minWidth: 0, origin: 'top', up: false })
const uid = `menu-${Math.random().toString(36).slice(2, 8)}`

const selectedIndex = computed(() => props.items.findIndex((i) => i.value === props.modelValue))

function place() {
  const el = triggerEl.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const mh = menuEl.value?.offsetHeight ?? 240
  const mw = Math.max(props.width, menuEl.value?.offsetWidth ?? r.width, r.width)
  const up = r.bottom + mh + 12 > window.innerHeight && r.top - mh - 12 > 0
  let left = props.align === 'end' ? r.right - mw : r.left
  left = Math.max(8, Math.min(left, window.innerWidth - mw - 8))
  pos.value = {
    top: up ? r.top - mh - 6 : r.bottom + 6,
    left,
    minWidth: Math.max(r.width, props.width),
    origin: `${props.align === 'end' ? 'right' : 'left'} ${up ? 'bottom' : 'top'}`,
    up,
  }
}

async function show() {
  open.value = true
  active.value = selectedIndex.value >= 0 ? selectedIndex.value : firstEnabled(0, 1)
  await nextTick()
  place()
  menuEl.value?.focus({ preventScroll: true })
}
function hide(refocus = true) {
  if (!open.value) return
  open.value = false
  if (refocus) triggerEl.value?.querySelector<HTMLElement>('button,[tabindex]')?.focus({ preventScroll: true })
}
function toggle() {
  if (open.value) hide()
  else void show()
}

function firstEnabled(from: number, dir: 1 | -1) {
  const n = props.items.length
  for (let k = 0; k < n; k++) {
    const i = (((from + k * dir) % n) + n) % n
    if (!props.items[i].disabled) return i
  }
  return -1
}

function choose(i: number) {
  const item = props.items[i]
  if (!item || item.disabled) return
  emit('update:modelValue', item.value)
  emit('select', item.value)
  hide()
}

function onKey(e: KeyboardEvent) {
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault()
      active.value = firstEnabled(active.value + 1, 1)
      break
    case 'ArrowUp':
      e.preventDefault()
      active.value = firstEnabled(active.value - 1, -1)
      break
    case 'Home':
      e.preventDefault()
      active.value = firstEnabled(0, 1)
      break
    case 'End':
      e.preventDefault()
      active.value = firstEnabled(props.items.length - 1, -1)
      break
    case 'Enter':
    case ' ':
      e.preventDefault()
      choose(active.value)
      break
    case 'Escape':
      e.preventDefault()
      hide()
      break
    case 'Tab':
      hide(false)
      break
  }
}

function onTriggerKey(e: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault()
    void show()
  }
}

function onDocPointer(e: PointerEvent) {
  const t = e.target as Node
  if (menuEl.value?.contains(t) || triggerEl.value?.contains(t)) return
  hide(false)
}
const onWin = () => open.value && place()

watch(open, (o) => {
  if (o) {
    document.addEventListener('pointerdown', onDocPointer, true)
    window.addEventListener('resize', onWin)
    window.addEventListener('scroll', onWin, true)
  } else {
    document.removeEventListener('pointerdown', onDocPointer, true)
    window.removeEventListener('resize', onWin)
    window.removeEventListener('scroll', onWin, true)
  }
})
onBeforeUnmount(() => {
  open.value = false
  document.removeEventListener('pointerdown', onDocPointer, true)
  window.removeEventListener('resize', onWin)
  window.removeEventListener('scroll', onWin, true)
})

defineExpose({ show, hide, toggle })
</script>

<template>
  <div ref="triggerEl" class="dm-trigger" @keydown="onTriggerKey">
    <slot :open="open" :toggle="toggle" :attrs="{ 'aria-haspopup': 'listbox' as const, 'aria-expanded': open, 'aria-controls': uid }" />
  </div>
  <Teleport to="body">
    <Transition name="dm">
      <div
        v-if="open"
        :id="uid"
        ref="menuEl"
        class="dm-menu"
        :class="{ 'is-up': pos.up }"
        role="listbox"
        tabindex="-1"
        :aria-label="label || undefined"
        :aria-activedescendant="active >= 0 ? `${uid}-${active}` : undefined"
        :style="{ top: `${pos.top}px`, left: `${pos.left}px`, minWidth: `${pos.minWidth}px`, transformOrigin: pos.origin }"
        @keydown="onKey"
      >
        <div
          v-for="(item, i) in items"
          :id="`${uid}-${i}`"
          :key="item.value"
          class="dm-item"
          role="option"
          :aria-selected="item.value === modelValue"
          :aria-disabled="item.disabled || undefined"
          :class="{ 'is-active': i === active, 'is-selected': item.value === modelValue, 'is-disabled': item.disabled }"
          @pointermove="!item.disabled && (active = i)"
          @click="choose(i)"
        >
          <span class="dm-text">
            <span class="dm-label">
              {{ item.label }}<small v-if="item.hint" class="dm-hint">{{ item.hint }}</small>
            </span>
            <span v-if="item.desc" class="dm-desc">{{ item.desc }}</span>
          </span>
          <Check v-if="item.value === modelValue" class="dm-check" :size="16" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.dm-trigger {
  display: inline-flex;
}
.dm-menu {
  position: fixed;
  z-index: 900;
  max-width: calc(100vw - 16px);
  max-height: min(380px, 70vh);
  overflow: auto;
  padding: 6px;
  border-radius: 14px;
  background: var(--surface-solid);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  outline: none;
}
.dm-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  border-radius: 9px;
  cursor: pointer;
  transition: background-color 0.12s var(--ease);
  user-select: none;
}
.dm-item.is-active {
  background: var(--surface-2);
}
.dm-item.is-selected .dm-label {
  color: var(--accent-text);
}
.dm-item.is-disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dm-text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.dm-label {
  font-size: 14px;
  font-weight: 600;
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.dm-hint {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-3);
}
.dm-desc {
  font-size: 12.5px;
  color: var(--text-3);
  line-height: 1.35;
  margin-top: 1px;
}
.dm-check {
  flex: none;
  color: var(--accent);
  animation: pop 0.3s var(--ease-spring);
}
@keyframes pop {
  from {
    transform: scale(0.4);
    opacity: 0;
  }
}
.dm-enter-active {
  transition:
    opacity 0.16s var(--ease),
    transform 0.22s var(--ease-spring);
}
.dm-leave-active {
  transition:
    opacity 0.12s var(--ease),
    transform 0.12s var(--ease);
}
.dm-enter-from,
.dm-leave-to {
  opacity: 0;
  transform: scale(0.94) translateY(-4px);
}
.dm-menu.is-up.dm-enter-from,
.dm-menu.is-up.dm-leave-to {
  transform: scale(0.94) translateY(4px);
}
</style>
