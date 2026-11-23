import { ref, watch } from 'vue'

export type Theme = 'light' | 'dark'
const KEY = 'gl:theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

/** Follows the OS until the user picks a theme explicitly. */
export const theme = ref<Theme>((document.documentElement.dataset.theme as Theme) || (media.matches ? 'dark' : 'light'))
let userChose = stored() !== null

media.addEventListener('change', (e) => {
  if (!userChose) theme.value = e.matches ? 'dark' : 'light'
})

watch(
  theme,
  (t) => {
    document.documentElement.dataset.theme = t
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', t === 'dark' ? '#0e0d14' : '#f7f6fb')
      m.removeAttribute('media')
    })
  },
  { immediate: true },
)

/**
 * Toggle with a circular reveal originating at the pointer (View Transitions),
 * falling back to a plain cross-fade on browsers without support.
 */
export function toggleTheme(origin?: { x: number; y: number }) {
  const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
  userChose = true
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* ignore */
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
  if (!doc.startViewTransition || reduce) {
    theme.value = next
    return
  }
  const x = origin?.x ?? window.innerWidth - 60
  const y = origin?.y ?? 30
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  document.documentElement.classList.add('theme-transition')
  const vt = doc.startViewTransition(() => {
    theme.value = next
    document.documentElement.dataset.theme = next
  })
  vt.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' },
      )
    })
    .catch(() => {})
    .finally(() => setTimeout(() => document.documentElement.classList.remove('theme-transition'), 600))
}
