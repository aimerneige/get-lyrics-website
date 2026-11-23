import { lrclib } from './lrclib'
import { netease } from './netease'
import type { LyricsProvider } from './types'

/** Registered lyrics sources, queried in parallel. */
export const providers: LyricsProvider[] = [lrclib, netease]

export const providerName = (id: string) => providers.find((p) => p.id === id)?.name ?? id

export * from './types'
