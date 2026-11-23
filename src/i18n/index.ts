import { createI18n } from 'vue-i18n'
import { computed, watch } from 'vue'
import type { LocaleMeta, LocaleModule } from './types'
import type { MessageSchema } from './locales/en'

/**
 * Locales are discovered automatically: to add a language, drop a new file in
 * ./locales exporting `{ meta, messages }` (typed with MessageSchema). Nothing
 * else needs to change — the picker and browser-language detection pick it up.
 */
const modules = import.meta.glob<{ default: LocaleModule }>('./locales/*.ts', { eager: true })

const ORDER = ['zh-CN', 'en', 'ja']
export const locales: LocaleMeta[] = Object.values(modules)
  .map((m) => m.default.meta)
  .sort((a, b) => {
    const ia = ORDER.indexOf(a.code)
    const ib = ORDER.indexOf(b.code)
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.code.localeCompare(b.code)
  })

const messages = Object.fromEntries(Object.values(modules).map((m) => [m.default.meta.code, m.default.messages])) as Record<
  string,
  MessageSchema
>

const STORAGE_KEY = 'gl:locale'
const FALLBACK = 'en'

function detect(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && messages[saved]) return saved
  } catch {
    /* ignore */
  }
  for (const lang of navigator.languages ?? [navigator.language]) {
    const l = lang.toLowerCase()
    const exact = locales.find((x) => x.code.toLowerCase() === l)
    if (exact) return exact.code
    const prefix = locales.find((x) => x.match.some((p) => l.startsWith(p.toLowerCase())))
    if (prefix) return prefix.code
  }
  return FALLBACK
}

export const i18n = createI18n<[MessageSchema], string, false>({
  legacy: false,
  locale: detect(),
  fallbackLocale: FALLBACK,
  messages,
  missingWarn: false,
  fallbackWarn: false,
})

export const currentLocale = computed({
  get: () => i18n.global.locale.value,
  set: (v: string) => {
    i18n.global.locale.value = v
  },
})

export const currentMeta = computed(() => locales.find((l) => l.code === currentLocale.value) ?? locales[0])

watch(
  currentLocale,
  (code) => {
    const meta = locales.find((l) => l.code === code)
    document.documentElement.lang = meta?.htmlLang ?? code
    document.title = `${i18n.global.t('app.name')} — ${i18n.global.t('app.tagline')}`
    try {
      localStorage.setItem(STORAGE_KEY, code)
    } catch {
      /* ignore */
    }
  },
  { immediate: true },
)
