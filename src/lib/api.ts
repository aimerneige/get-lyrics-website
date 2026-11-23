import { ref } from 'vue'
import { ProviderError } from './providers/types'

/**
 * Client for the optional Get Lyrics server (server/index.mjs).
 *
 *  unavailable  – static hosting, no server: NetEase features are hidden
 *  unconfigured – server runs but has no GL_API_TOKEN
 *  locked       – needs a (valid) access token from the user
 *  ready        – token verified
 */
export type ApiState = 'checking' | 'unavailable' | 'unconfigured' | 'locked' | 'ready'

const TOKEN_KEY = 'gl:token'
const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/?$/, '/') || 'api/'

export const apiState = ref<ApiState>('checking')
export const tokenDialogOpen = ref(false)

function readToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}
export const savedToken = ref(readToken())

function url(path: string, params?: Record<string, string>) {
  const u = new URL(BASE + path, document.baseURI)
  if (params) for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v)
  return u.toString()
}

async function request(path: string, token: string, params?: Record<string, string>, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(20000)
  const merged = signal ? AbortSignal.any([signal, timeout]) : timeout
  let res: Response
  try {
    res = await fetch(url(path, params), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: merged,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError' && signal?.aborted) throw e
    throw new ProviderError(timeout.aborted ? 'timeout' : 'network')
  }
  if (res.status === 401) throw new ProviderError('auth')
  if (res.status === 429) {
    const ra = Number(res.headers.get('retry-after'))
    throw new ProviderError('rate-limit', isFinite(ra) && ra > 0 ? ra : undefined)
  }
  if (!res.ok) throw new ProviderError('http', undefined, `HTTP ${res.status}`)
  return res.json()
}

/** Checks whether the server exists and whether the stored token works. */
async function check(): Promise<void> {
  try {
    const res = await fetch(url('status'), { signal: AbortSignal.timeout(6000) })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !type.includes('json')) throw new Error('no server')
    const status = (await res.json()) as { ok?: boolean; netease?: boolean }
    if (!status.ok) throw new Error('no server')
    if (!status.netease) {
      apiState.value = 'unconfigured'
      return
    }
  } catch {
    apiState.value = 'unavailable'
    return
  }
  if (!savedToken.value) {
    apiState.value = 'locked'
    return
  }
  try {
    await request('auth', savedToken.value)
    apiState.value = 'ready'
  } catch (e) {
    // Keep the token on transient errors; only "auth" means it's wrong
    apiState.value = e instanceof ProviderError && e.code === 'auth' ? 'locked' : 'ready'
  }
}

/** Resolves once the initial availability check is done. */
export const apiChecked: Promise<void> = check()

/** Verify and store a token. Returns the resulting state. */
export async function saveToken(token: string): Promise<'ok' | 'invalid' | 'rate-limit' | 'error'> {
  const t = token.trim()
  if (!t) return 'invalid'
  try {
    await request('auth', t)
  } catch (e) {
    if (e instanceof ProviderError && e.code === 'auth') return 'invalid'
    if (e instanceof ProviderError && e.code === 'rate-limit') return 'rate-limit'
    return 'error'
  }
  try {
    localStorage.setItem(TOKEN_KEY, t)
  } catch {
    /* private mode: keep it for this session only */
  }
  savedToken.value = t
  apiState.value = 'ready'
  return 'ok'
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
  savedToken.value = ''
  if (apiState.value === 'ready') apiState.value = 'locked'
}

/** Authenticated GET; a 401 flips the state back to "locked". */
export async function apiGet<T>(path: string, params?: Record<string, string>, signal?: AbortSignal): Promise<T> {
  try {
    return (await request(path, savedToken.value, params, signal)) as T
  } catch (e) {
    if (e instanceof ProviderError && e.code === 'auth') apiState.value = 'locked'
    throw e
  }
}
