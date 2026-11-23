import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'

/**
 * A playback clock. Drives the real <audio> element when the user loaded a
 * file; otherwise runs a silent virtual clock so timing can still be previewed.
 */
export function usePlayback(src: Ref<string | null>, fallbackDuration: Ref<number | null>) {
  const playing = ref(false)
  const time = ref(0) // ms
  const audioDuration = ref<number | null>(null)
  let audio: HTMLAudioElement | null = null
  let raf = 0
  let virtualStart = 0
  let virtualBase = 0

  const hasAudio = computed(() => !!src.value)
  const duration = computed(() => (audioDuration.value ?? fallbackDuration.value ?? 0) * 1000)

  function tick() {
    if (audio && hasAudio.value) time.value = audio.currentTime * 1000
    else {
      time.value = virtualBase + (performance.now() - virtualStart)
      if (duration.value && time.value >= duration.value) {
        time.value = duration.value
        pause()
        return
      }
    }
    if (playing.value) raf = requestAnimationFrame(tick)
  }

  function ensureAudio() {
    if (!src.value) return null
    if (!audio) {
      audio = new Audio()
      audio.preload = 'metadata'
      audio.addEventListener('loadedmetadata', () => {
        audioDuration.value = isFinite(audio!.duration) ? audio!.duration : null
      })
      audio.addEventListener('ended', () => pause())
      audio.addEventListener('pause', () => {
        if (playing.value) pause()
      })
    }
    if (audio.src !== src.value) audio.src = src.value
    return audio
  }

  async function play() {
    if (playing.value) return
    if (duration.value && time.value >= duration.value - 50) seek(0)
    const a = ensureAudio()
    if (a) {
      a.currentTime = time.value / 1000
      try {
        await a.play()
      } catch {
        return
      }
    } else {
      virtualBase = time.value
      virtualStart = performance.now()
    }
    playing.value = true
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(tick)
  }

  function pause() {
    playing.value = false
    cancelAnimationFrame(raf)
    if (audio && !audio.paused) audio.pause()
  }

  function toggle() {
    if (playing.value) pause()
    else void play()
  }

  function seek(ms: number) {
    const max = duration.value || Infinity
    time.value = Math.min(Math.max(0, ms), max)
    if (audio && hasAudio.value) audio.currentTime = time.value / 1000
    virtualBase = time.value
    virtualStart = performance.now()
  }

  watch(src, (s) => {
    pause()
    time.value = 0
    audioDuration.value = null
    if (audio) {
      audio.removeAttribute('src')
      audio.load()
    }
    if (s) ensureAudio()
  }, { immediate: true })

  onScopeDispose(() => {
    pause()
    if (audio) {
      audio.removeAttribute('src')
      audio.load()
      audio = null
    }
  })

  return { playing, time, duration, hasAudio, play, pause, toggle, seek }
}
