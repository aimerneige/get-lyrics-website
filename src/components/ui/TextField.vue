<script setup lang="ts">
import { ref, type Component } from 'vue'
import { X } from 'lucide-vue-next'
import { vTooltip } from '@/directives/tooltip'

withDefaults(
  defineProps<{
    modelValue: string
    label: string
    placeholder?: string
    icon?: Component
    optional?: string
    hint?: string
    error?: string
    clearLabel?: string
    inputmode?: 'text' | 'numeric' | 'decimal'
    mono?: boolean
    required?: boolean
  }>(),
  { placeholder: '', optional: '', hint: '', error: '', clearLabel: 'Clear', inputmode: 'text' },
)
const emit = defineEmits<{ 'update:modelValue': [string]; enter: [] }>()
const input = ref<HTMLInputElement | null>(null)
const id = `f-${Math.random().toString(36).slice(2, 8)}`

function clear() {
  emit('update:modelValue', '')
  input.value?.focus()
}
defineExpose({ focus: () => input.value?.focus(), select: () => input.value?.select() })
</script>

<template>
  <div class="field">
    <label class="field-label" :for="id">
      <span>{{ label }}<span v-if="required" class="req" aria-hidden="true">*</span></span>
      <small v-if="error" class="err">{{ error }}</small>
      <small v-else-if="hint">{{ hint }}</small>
      <small v-else-if="optional">{{ optional }}</small>
    </label>
    <div class="input-wrap" :class="{ 'is-invalid': !!error }">
      <component :is="icon" v-if="icon" class="input-icon" aria-hidden="true" />
      <input
        :id="id"
        ref="input"
        class="input"
        :class="{ mono }"
        :value="modelValue"
        :placeholder="placeholder"
        :inputmode="inputmode"
        :aria-invalid="!!error || undefined"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="search"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        @keydown.enter.prevent="emit('enter')"
        @keydown.esc="modelValue && ($event.stopPropagation(), clear())"
      />
      <Transition name="clear">
        <button
          v-if="modelValue"
          v-tooltip="clearLabel"
          type="button"
          class="clear"
          :aria-label="clearLabel"
          tabindex="-1"
          @click="clear"
        >
          <X :size="14" />
        </button>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.req {
  color: var(--accent);
  margin-left: 3px;
}
.err {
  color: var(--danger) !important;
}
.mono {
  font-family: var(--font-mono);
  font-size: 14px;
  letter-spacing: 0.02em;
}
.clear {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-right: 10px;
  border-radius: 50%;
  color: var(--text-3);
  background: var(--surface-2);
  transition:
    background-color 0.15s,
    color 0.15s,
    transform 0.25s var(--ease-spring);
}
.clear:hover {
  color: var(--text);
  background: var(--surface-3);
}
.clear:active {
  transform: scale(0.82);
}
.clear-enter-active,
.clear-leave-active {
  transition:
    opacity 0.15s,
    transform 0.25s var(--ease-spring);
}
.clear-enter-from,
.clear-leave-to {
  opacity: 0;
  transform: scale(0.5);
}
</style>
