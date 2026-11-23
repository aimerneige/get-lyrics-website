<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleCheck, Eye, EyeOff, KeyRound, ShieldAlert } from 'lucide-vue-next'
import ModalDialog from './ui/ModalDialog.vue'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'
import { apiState, clearToken, saveToken, savedToken, tokenDialogOpen } from '@/lib/api'
import { toast } from '@/composables/toast'

const { t } = useI18n()
const value = ref('')
const reveal = ref(false)
const busy = ref(false)
const error = ref('')

watch(tokenDialogOpen, (o) => {
  if (!o) return
  value.value = savedToken.value
  reveal.value = false
  error.value = ''
})
watch(value, () => (error.value = ''))

const ready = computed(() => apiState.value === 'ready' && !!savedToken.value)

async function submit() {
  if (!value.value.trim() || busy.value) return
  busy.value = true
  const res = await saveToken(value.value)
  busy.value = false
  if (res === 'ok') {
    toast(t('token.saved'), 'success')
    tokenDialogOpen.value = false
  } else {
    error.value = t(res === 'invalid' ? 'token.invalid' : res === 'rate-limit' ? 'token.rateLimit' : 'token.error')
  }
}

function remove() {
  clearToken()
  value.value = ''
  toast(t('token.cleared'), 'info')
}
</script>

<template>
  <ModalDialog :open="tokenDialogOpen" :title="t('token.title')" :close-label="t('preview.close')" @close="tokenDialogOpen = false">
    <template #icon>
      <span class="tk-icon"><KeyRound :size="18" /></span>
    </template>

    <p class="tk-desc">{{ t('token.desc') }}</p>

    <form class="tk-form" @submit.prevent="submit">
      <label class="field-label" for="tk-input">
        <span>{{ t('token.label') }}</span>
        <span class="tk-state" :class="ready ? 'ok' : 'off'">
          <CircleCheck v-if="ready" :size="13" />
          {{ ready ? t('token.stateReady') : t('token.stateLocked') }}
        </span>
      </label>
      <div class="input-wrap" :class="{ 'is-invalid': !!error }">
        <KeyRound class="input-icon" />
        <input
          id="tk-input"
          v-model="value"
          class="input mono"
          :class="{ masked: !reveal }"
          type="text"
          name="gl-access-token"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          :placeholder="t('token.placeholder')"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
        />
        <button
          v-tooltip="reveal ? t('token.hide') : t('token.show')"
          type="button"
          class="eye"
          :aria-label="reveal ? t('token.hide') : t('token.show')"
          :aria-pressed="reveal"
          @click="reveal = !reveal"
        >
          <EyeOff v-if="reveal" :size="16" />
          <Eye v-else :size="16" />
        </button>
      </div>
      <Transition name="err">
        <p v-if="error" class="tk-error" role="alert"><ShieldAlert :size="14" />{{ error }}</p>
      </Transition>
      <button type="submit" class="sr-only" tabindex="-1">{{ t('token.save') }}</button>
    </form>

    <template #footer>
      <button v-if="savedToken" v-ripple type="button" class="btn btn-ghost danger" @click="remove">{{ t('token.clear') }}</button>
      <span class="spacer" />
      <button v-ripple type="button" class="btn btn-outline" @click="tokenDialogOpen = false">{{ t('token.cancel') }}</button>
      <button v-ripple type="button" class="btn btn-primary" :disabled="!value.trim() || busy" @click="submit">
        <span v-if="busy" class="spinner" />
        <span>{{ busy ? t('token.verifying') : t('token.save') }}</span>
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.tk-icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  color: #fff;
  background: var(--accent-grad);
}
.tk-desc {
  margin: 0 0 16px;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-2);
}
.tk-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tk-state {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
}
.tk-state.ok {
  color: var(--success);
}
.tk-state.off {
  color: var(--text-3);
}
.mono {
  font-family: var(--font-mono);
  font-size: 14px;
}
/* Masked with CSS instead of type=password, so browsers don't pop native
   "save password" / "suggest password" UI */
.masked {
  -webkit-text-security: disc;
  letter-spacing: 0.08em;
}
.eye {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  margin-right: 7px;
  border-radius: 8px;
  color: var(--text-3);
  transition:
    background-color 0.15s,
    color 0.15s,
    transform 0.25s var(--ease-spring);
}
.eye:hover {
  background: var(--surface-2);
  color: var(--text);
}
.eye:active {
  transform: scale(0.85);
}
.tk-error {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 2px 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--danger);
}
.spacer {
  flex: 1;
}
.danger:hover {
  --btn-fg: var(--danger) !important;
  --btn-bg: var(--danger-soft) !important;
}
.err-enter-active {
  animation: shake 0.4s var(--ease);
}
.err-leave-active {
  transition: opacity 0.15s;
}
.err-leave-to {
  opacity: 0;
}
@keyframes shake {
  20%,
  60% {
    transform: translateX(-4px);
  }
  40%,
  80% {
    transform: translateX(4px);
  }
}
</style>
