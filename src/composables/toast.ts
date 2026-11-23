import { reactive } from 'vue'

export type ToastKind = 'success' | 'error' | 'info' | 'warning'
export interface Toast {
  id: number
  kind: ToastKind
  message: string
  duration: number
}

let seq = 0
export const toasts = reactive<Toast[]>([])

export function dismissToast(id: number) {
  const i = toasts.findIndex((t) => t.id === id)
  if (i >= 0) toasts.splice(i, 1)
}

/** In-page notifications — the app never uses window.alert. */
export function toast(message: string, kind: ToastKind = 'info', duration = 3200) {
  // Collapse duplicates fired in quick succession
  const dup = toasts.find((t) => t.message === message)
  if (dup) dismissToast(dup.id)
  const id = ++seq
  toasts.push({ id, kind, message, duration })
  if (toasts.length > 4) toasts.shift()
  if (duration > 0) setTimeout(() => dismissToast(id), duration)
  return id
}
