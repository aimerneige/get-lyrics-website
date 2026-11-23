<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, KeyRound, Languages, Type, X } from 'lucide-vue-next'
import DropMenu from '../ui/DropMenu.vue'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'
import { apiState, tokenDialogOpen } from '@/lib/api'
import type { Alignment, SourceCandidate } from '@/lib/extras'
import type { LyricsResult } from '@/lib/providers'

/**
 * Controls for human-made extras (NetEase translation / romaji):
 * visibility toggles, attribution, and which NetEase version to align.
 */
const props = defineProps<{
  hasTranslation: boolean
  hasRomaji: boolean
  source: LyricsResult | null
  alignment: Alignment | null
  /** Extras come from the selected result itself (no alignment needed) */
  self: boolean
  candidates: SourceCandidate[]
  picked: string | null
}>()
const showTrans = defineModel<boolean>('showTranslation', { required: true })
const showRoma = defineModel<boolean>('showRomaji', { required: true })
const emit = defineEmits<{ pick: [string] }>()
const { t } = useI18n()

const HINT_KEY = 'gl:hideTokenHint'
const hintHidden = ref(localStorage.getItem(HINT_KEY) === '1')
function hideHint() {
  hintHidden.value = true
  localStorage.setItem(HINT_KEY, '1')
}

const credits = computed(() => {
  const c = props.source?.credits
  const out: string[] = []
  if (c?.translation && props.hasTranslation) out.push(t('extras.transBy', { name: c.translation }))
  if (c?.romaji && props.hasRomaji) out.push(t('extras.romaBy', { name: c.romaji }))
  return out.join(' · ')
})

const items = computed(() => [
  ...props.candidates.map((c) => ({
    value: c.result.key,
    label: c.result.title,
    hint: t('extras.aligned', { n: c.alignment.matched, total: c.alignment.total }),
    desc: [c.result.artist, c.result.album].filter(Boolean).join(' · '),
  })),
  { value: 'none', label: t('extras.none') },
])

const show = computed(() => props.hasTranslation || props.hasRomaji || props.candidates.length > 0)
const showHint = computed(() => !show.value && apiState.value === 'locked' && !hintHidden.value)
</script>

<template>
  <div v-if="show" class="xb">
    <div class="xb-toggles">
      <button
        v-if="hasTranslation"
        v-ripple
        type="button"
        class="chip"
        :aria-pressed="showTrans"
        @click="showTrans = !showTrans"
      >
        <Languages :size="14" />{{ t('extras.translation') }}
      </button>
      <button v-if="hasRomaji" v-ripple type="button" class="chip" :aria-pressed="showRoma" @click="showRoma = !showRoma">
        <Type :size="14" />{{ t('extras.romaji') }}
      </button>
      <DropMenu
        v-if="!self && candidates.length"
        :model-value="picked"
        :items="items"
        align="end"
        :width="280"
        :label="t('extras.version')"
        @select="emit('pick', $event)"
      >
        <template #default="{ toggle, attrs, open }">
          <button
            v-ripple
            v-tooltip="t('extras.version')"
            v-bind="attrs"
            type="button"
            class="chip ver"
            :class="{ 'is-open': open }"
            :aria-label="t('extras.version')"
            @click="toggle"
          >
            <span class="ver-label">{{ source ? t('providers.netease') : t('extras.none') }}</span>
            <span v-if="alignment && source" class="ver-count">{{ alignment.matched }}/{{ alignment.total }}</span>
            <ChevronDown :size="14" class="chev" />
          </button>
        </template>
      </DropMenu>
    </div>
    <p v-if="source && (hasTranslation || hasRomaji)" class="xb-credit">
      {{ t('extras.source', { source: t('providers.netease') }) }}<template v-if="credits"> · {{ credits }}</template>
    </p>
  </div>

  <div v-else-if="showHint" class="xb-hint">
    <KeyRound :size="15" class="hint-icon" />
    <span class="hint-text">{{ t('extras.hint') }}</span>
    <button v-ripple type="button" class="btn btn-soft btn-sm" @click="tokenDialogOpen = true">{{ t('extras.hintAction') }}</button>
    <button v-ripple type="button" class="btn btn-ghost btn-icon btn-sm" :aria-label="t('toast.dismiss')" @click="hideHint">
      <X />
    </button>
  </div>
</template>

<style scoped>
.xb {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: -4px;
}
.xb-toggles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border-radius: 99px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--text-2);
  background: var(--surface-2);
  border: 1px solid transparent;
  overflow: hidden;
  isolation: isolate;
  transition:
    background-color 0.2s var(--ease),
    color 0.2s var(--ease),
    border-color 0.2s var(--ease),
    transform 0.3s var(--ease-spring);
}
.chip > :not(.ripple-host) {
  position: relative;
  z-index: 1;
}
.chip:hover {
  background: var(--surface-3);
}
.chip:active {
  transform: scale(0.93);
}
.chip[aria-pressed='true'] {
  color: var(--accent-text);
  background: var(--accent-soft);
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
}
.ver {
  margin-left: auto;
}
.ver.is-open {
  border-color: var(--accent);
}
.ver-count {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-3);
}
.chev {
  color: var(--text-3);
  transition: transform 0.25s var(--ease);
}
.ver.is-open .chev {
  transform: rotate(180deg);
}
.xb-credit {
  margin: 0 2px;
  font-size: 11.5px;
  color: var(--text-3);
  overflow-wrap: anywhere;
}
.xb-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: -4px;
  padding: 6px 6px 6px 12px;
  border-radius: 12px;
  background: var(--accent-soft);
  font-size: 12.5px;
  color: var(--text-2);
}
.hint-icon {
  flex: none;
  color: var(--accent);
}
.hint-text {
  flex: 1;
  min-width: 0;
  line-height: 1.4;
}
</style>
