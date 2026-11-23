import type { Directive } from 'vue'

/**
 * Themed tooltip replacing the browser's native `title` popups.
 * Usage: v-tooltip="'text'" or v-tooltip="{ text, placement: 'bottom' }"
 */
type Placement = 'top' | 'bottom'
type Value = string | { text: string; placement?: Placement } | null | undefined

let tip: HTMLDivElement | null = null
let current: HTMLElement | null = null
let showTimer = 0

function node() {
  if (!tip) {
    tip = document.createElement('div')
    tip.className = 'tooltip'
    tip.setAttribute('role', 'tooltip')
    tip.id = 'app-tooltip'
    document.body.appendChild(tip)
  }
  return tip
}

function read(el: TipEl): { text: string; placement: Placement } {
  const v = el.__tip
  if (!v) return { text: '', placement: 'top' }
  return typeof v === 'string' ? { text: v, placement: 'top' } : { text: v.text, placement: v.placement ?? 'top' }
}

function position(el: HTMLElement, placement: Placement) {
  const t = node()
  const r = el.getBoundingClientRect()
  const tr = t.getBoundingClientRect()
  let place = placement
  if (place === 'top' && r.top - tr.height - 10 < 0) place = 'bottom'
  if (place === 'bottom' && r.bottom + tr.height + 10 > window.innerHeight) place = 'top'
  const top = place === 'top' ? r.top - tr.height - 8 : r.bottom + 8
  let left = r.left + r.width / 2 - tr.width / 2
  left = Math.max(8, Math.min(left, window.innerWidth - tr.width - 8))
  t.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  t.dataset.placement = place
}

function show(el: TipEl, immediate = false) {
  const { text, placement } = read(el)
  if (!text) return
  clearTimeout(showTimer)
  showTimer = window.setTimeout(
    () => {
      const t = node()
      current = el
      t.textContent = text
      t.classList.remove('is-visible')
      position(el, placement)
      requestAnimationFrame(() => t.classList.add('is-visible'))
      el.setAttribute('aria-describedby', 'app-tooltip')
    },
    immediate ? 0 : 380,
  )
}

function hide() {
  clearTimeout(showTimer)
  tip?.classList.remove('is-visible')
  current?.removeAttribute('aria-describedby')
  current = null
}

type TipEl = HTMLElement & { __tip?: Value; __tipHandlers?: Record<string, EventListener> }

export const vTooltip: Directive<TipEl, Value> = {
  mounted(el, binding) {
    el.__tip = binding.value
    const enter = (e: Event) => {
      if ((e as PointerEvent).pointerType === 'touch') return
      show(el)
    }
    const focus = () => {
      if (el.matches(':focus-visible')) show(el, true)
    }
    el.__tipHandlers = { pointerenter: enter, pointerleave: hide, focus, blur: hide, pointerdown: hide }
    for (const [k, h] of Object.entries(el.__tipHandlers)) el.addEventListener(k, h)
  },
  updated(el, binding) {
    el.__tip = binding.value
    if (current === el) {
      const { text, placement } = read(el)
      if (!text) return hide()
      node().textContent = text
      position(el, placement)
    }
  },
  unmounted(el) {
    if (current === el) hide()
    for (const [k, h] of Object.entries(el.__tipHandlers ?? {})) el.removeEventListener(k, h)
  },
}

window.addEventListener('scroll', hide, { passive: true, capture: true })
