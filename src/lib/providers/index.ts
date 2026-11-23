import { lrclib } from './lrclib'
import type { LyricsProvider } from './types'

/** Registered lyrics sources, queried in parallel. */
export const providers: LyricsProvider[] = [lrclib]

export * from './types'
