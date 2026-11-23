<script setup lang="ts">
defineProps<{ modelValue: boolean; label: string; desc?: string }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
</script>

<template>
  <button
    type="button"
    role="switch"
    class="sw"
    :aria-checked="modelValue"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="sw-text">
      <span class="sw-label">{{ label }}</span>
      <span v-if="desc" class="sw-desc">{{ desc }}</span>
    </span>
    <span class="sw-track"><span class="sw-thumb" /></span>
  </button>
</template>

<style scoped>
.sw {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 4px 0;
  text-align: left;
  border-radius: 8px;
}
.sw-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.sw-label {
  font-size: 14px;
  font-weight: 600;
}
.sw-desc {
  font-size: 12.5px;
  color: var(--text-3);
}
.sw-track {
  flex: none;
  position: relative;
  width: 42px;
  height: 24px;
  border-radius: 99px;
  background: var(--surface-3);
  transition: background-color 0.25s var(--ease);
}
.sw-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition:
    transform 0.35s var(--ease-spring),
    width 0.2s var(--ease);
}
.sw:active .sw-thumb {
  width: 22px;
}
.sw[aria-checked='true'] .sw-track {
  background: var(--accent);
}
.sw[aria-checked='true'] .sw-thumb {
  transform: translateX(18px);
}
.sw[aria-checked='true']:active .sw-thumb {
  transform: translateX(14px);
}
</style>
