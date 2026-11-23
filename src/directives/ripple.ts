import type { Directive } from 'vue'

/**
 * Material-ish ink ripple that originates from the pointer. Combined with the
 * CSS press-scale on `.btn`, this gives every button a tactile click feel.
 */
function spawn(el: HTMLElement, e: PointerEvent) {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return
  if (e.button !== 0) return
  const rect = el.getBoundingClientRect()
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  const size = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y)) * 2
  const wave = document.createElement('span')
  wave.className = 'ripple-wave'
  wave.style.width = wave.style.height = `${size}px`
  wave.style.left = `${x - size / 2}px`
  wave.style.top = `${y - size / 2}px`
  let host = el.querySelector<HTMLElement>(':scope > .ripple-host')
  if (!host) {
    host = document.createElement('span')
    host.className = 'ripple-host'
    el.appendChild(host)
  }
  host.appendChild(wave)
  const release = () => {
    wave.classList.add('is-leaving')
    setTimeout(() => wave.remove(), 550)
    window.removeEventListener('pointerup', release)
    window.removeEventListener('pointercancel', release)
  }
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
}

type RippleEl = HTMLElement & { __ripple?: (e: PointerEvent) => void }

export const vRipple: Directive<RippleEl> = {
  mounted(el) {
    el.__ripple = (e) => spawn(el, e)
    el.addEventListener('pointerdown', el.__ripple)
  },
  unmounted(el) {
    if (el.__ripple) el.removeEventListener('pointerdown', el.__ripple)
  },
}
