import type { InjectionKey, Ref } from 'vue'
import type { usePlayback } from '@/composables/playback'

export type Playback = ReturnType<typeof usePlayback>
export const PlaybackKey: InjectionKey<Playback> = Symbol('playback')
/** Offset in ms (positive = lyrics later) */
export const OffsetKey: InjectionKey<Ref<number>> = Symbol('offset')
