export interface LocaleMeta {
  /** BCP-47 code used as the vue-i18n locale key */
  code: string
  /** English name */
  name: string
  /** Name in its own language, shown in the picker */
  nativeName: string
  /** value for <html lang> */
  htmlLang: string
  /** navigator.language prefixes that should map to this locale */
  match: string[]
}

export interface LocaleModule {
  meta: LocaleMeta
  messages: Record<string, unknown>
}
