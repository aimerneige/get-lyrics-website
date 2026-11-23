#!/usr/bin/env node
/**
 * Get Lyrics server — zero dependencies (Node >= 20).
 *
 *  - Serves the static build in ../dist
 *  - Proxies a tiny, whitelisted subset of the NetEase Cloud Music API so the
 *    browser can read human-made translations / romaji (NetEase has no CORS)
 *  - Token auth (GL_API_TOKEN), per-IP rate limiting, memory + disk cache
 *
 * Environment (see .env.example):
 *   GL_API_TOKEN     required to enable /api/netease/*  (clients send "Authorization: Bearer <token>")
 *   PORT / HOST      listen address (default 8787 / 0.0.0.0)
 *   GL_DIST          static directory (default ../dist)
 *   GL_CACHE_DIR     disk cache directory (default ../.cache)
 *   GL_TRUST_PROXY   "1" to take the client IP from X-Forwarded-For (behind nginx/caddy)
 *   GL_CORS_ORIGIN   optional origin allowed to call the API cross-origin
 */
import { createServer } from 'node:http'
import { createHash, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const here = fileURLToPath(new URL('.', import.meta.url))
const env = process.env
const PORT = Number(env.PORT) || 8787
const HOST = env.HOST || '0.0.0.0'
const DIST = resolve(here, env.GL_DIST || '../dist')
const CACHE_DIR = resolve(here, env.GL_CACHE_DIR || '../.cache')
const TOKEN = (env.GL_API_TOKEN || '').trim()
const TRUST_PROXY = env.GL_TRUST_PROXY === '1'
const CORS_ORIGIN = (env.GL_CORS_ORIGIN || '').trim()

const TTL = { search: 24 * 3600e3, lyric: 7 * 24 * 3600e3 }
const LIMITS = {
  api: { max: 60, windowMs: 60e3 }, // API calls per IP per minute
  authFail: { max: 10, windowMs: 15 * 60e3 }, // wrong tokens per IP per 15 min
}

const log = (...a) => console.log(new Date().toISOString(), ...a)

/* ───────────────────────── Auth ───────────────────────── */

const digest = (s) => createHash('sha256').update(s).digest()
const TOKEN_DIGEST = TOKEN ? digest(TOKEN) : null

function tokenFrom(req) {
  const h = req.headers.authorization || ''
  const m = /^Bearer\s+(.+)$/i.exec(h)
  return m ? m[1].trim() : ''
}
/** Constant-time comparison (hash first so lengths always match). */
function tokenValid(given) {
  return !!TOKEN_DIGEST && !!given && timingSafeEqual(digest(given), TOKEN_DIGEST)
}

/* ───────────────────────── Rate limiting ───────────────────────── */

const buckets = new Map() // `${kind}:${ip}` -> number[] (timestamps)

function hit(kind, ip, record = true) {
  const { max, windowMs } = LIMITS[kind]
  const key = `${kind}:${ip}`
  const now = Date.now()
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs)
  const limited = arr.length >= max
  if (record && !limited) arr.push(now)
  buckets.set(key, arr)
  return limited ? Math.ceil((arr[0] + windowMs - now) / 1000) : 0
}
setInterval(() => {
  const now = Date.now()
  for (const [k, arr] of buckets) if (!arr.some((t) => now - t < 15 * 60e3)) buckets.delete(k)
}, 60e3).unref()

function clientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for']
    if (typeof xff === 'string' && xff) return xff.split(',')[0].trim()
  }
  return req.socket.remoteAddress || 'unknown'
}

/* ───────────────────────── Cache (memory LRU + disk) ───────────────────────── */

const memory = new Map()
const MEMORY_MAX = 800
const inflight = new Map()

function memSet(key, entry) {
  memory.delete(key)
  memory.set(key, entry)
  if (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value)
}

const diskPath = (ns, key) => join(CACHE_DIR, ns, createHash('sha1').update(key).digest('hex') + '.json')

/** Cached + de-duplicated async producer. */
async function cached(ns, key, ttl, produce) {
  const full = `${ns}:${key}`
  const m = memory.get(full)
  if (m && Date.now() - m.t < ttl) return m.v
  try {
    const e = JSON.parse(await readFile(diskPath(ns, key), 'utf8'))
    if (Date.now() - e.t < ttl) {
      memSet(full, e)
      return e.v
    }
  } catch {
    /* miss */
  }
  if (inflight.has(full)) return inflight.get(full)
  const p = (async () => {
    const v = await produce()
    const e = { t: Date.now(), v }
    memSet(full, e)
    try {
      await mkdir(join(CACHE_DIR, ns), { recursive: true })
      await writeFile(diskPath(ns, key), JSON.stringify(e))
    } catch (err) {
      log('cache write failed', err.message)
    }
    return v
  })().finally(() => inflight.delete(full))
  inflight.set(full, p)
  return p
}

/* ───────────────────────── NetEase ───────────────────────── */

const NE = 'https://music.163.com'
const NE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  Referer: 'https://music.163.com/',
  Accept: 'application/json',
}

class UpstreamError extends Error {}

async function neGet(path, params) {
  const url = `${NE}${path}?${new URLSearchParams(params)}`
  let res
  try {
    res = await fetch(url, { headers: NE_HEADERS, signal: AbortSignal.timeout(8000) })
  } catch (e) {
    throw new UpstreamError(`network: ${e.message}`)
  }
  if (!res.ok) throw new UpstreamError(`HTTP ${res.status}`)
  const data = await res.json().catch(() => null)
  if (!data || (data.code && data.code !== 200)) throw new UpstreamError(`code ${data?.code}`)
  return data
}

async function neSearch(query, limit) {
  const data = await cached('ne-search', `${limit}:${query}`, TTL.search, () =>
    neGet('/api/cloudsearch/pc', { s: query, type: 1, limit, offset: 0 }),
  )
  return (data.result?.songs || []).map((s) => ({
    id: s.id,
    title: s.name || '',
    artist: (s.ar || []).map((a) => a.name).filter(Boolean).join(', '),
    album: s.al?.name || '',
    duration: s.dt ? s.dt / 1000 : null,
  }))
}

async function neLyric(id) {
  const d = await cached('ne-lyric', String(id), TTL.lyric, () =>
    neGet('/api/song/lyric', { id, lv: 1, tv: -1, rv: -1 }),
  )
  const text = (o) => (o && typeof o.lyric === 'string' && o.lyric.trim() ? o.lyric : null)
  return {
    lrc: text(d.lrc),
    tlyric: text(d.tlyric),
    romalrc: text(d.romalrc),
    instrumental: !!(d.pureMusic || d.nolyric),
    credits: {
      lyric: d.lyricUser?.nickname || null,
      translation: d.transUser?.nickname || null,
      romaji: d.romeUser?.nickname || null,
    },
  }
}

/**
 * Search "title artist" and "title" in parallel and merge: the combined query
 * is more precise, but NetEase hides some versions from it (licensing), and
 * artist spellings differ between databases.
 */
async function neSearchWithLyrics(title, artist, limit) {
  const [precise, loose] = await Promise.all([
    artist ? neSearch(`${title} ${artist}`, limit).catch(() => []) : Promise.resolve([]),
    neSearch(title, limit),
  ])
  const seen = new Set()
  const picked = []
  for (const s of [...precise, ...loose.slice(0, artist ? 4 : limit)]) {
    if (seen.has(s.id)) continue
    seen.add(s.id)
    picked.push(s)
  }
  const withLyrics = await Promise.all(
    picked.map(async (s) => {
      try {
        return { ...s, ...(await neLyric(s.id)) }
      } catch {
        return null
      }
    }),
  )
  return withLyrics.filter((s) => s && (s.lrc || s.instrumental))
}

/* ───────────────────────── HTTP helpers ───────────────────────── */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}
const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest)|image\/svg)/

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
}

function send(req, res, status, body, headers = {}) {
  const h = { ...BASE_HEADERS, ...headers }
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '')
  const type = h['Content-Type'] || ''
  if (buf.length > 1024 && COMPRESSIBLE.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    buf = h.__gz || gzipSync(buf)
    h['Content-Encoding'] = 'gzip'
    h.Vary = 'Accept-Encoding'
  }
  delete h.__gz
  h['Content-Length'] = buf.length
  res.writeHead(status, h)
  res.end(req.method === 'HEAD' ? undefined : buf)
}

function json(req, res, status, data, headers = {}) {
  send(req, res, status, JSON.stringify(data), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...corsHeaders(req),
    ...headers,
  })
}

function corsHeaders(req) {
  if (!CORS_ORIGIN || req.headers.origin !== CORS_ORIGIN) return {}
  return {
    'Access-Control-Allow-Origin': CORS_ORIGIN,
    'Access-Control-Allow-Headers': 'Authorization',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
}

/* ───────────────────────── Static files ───────────────────────── */

const staticCache = new Map() // path -> { mtime, buf, gz }

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname)
  if (rel.endsWith('/')) rel += 'index.html'
  const file = resolve(DIST, '.' + rel)
  if (file !== DIST && !file.startsWith(DIST + sep)) return send(req, res, 403, 'Forbidden')
  let st
  try {
    st = await stat(file)
    if (!st.isFile()) throw new Error('not a file')
  } catch {
    // Single-page app: unknown non-asset paths fall back to index.html
    if (!extname(rel) && rel !== '/index.html') return serveStatic(req, res, '/')
    return send(req, res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' })
  }
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream'
  let entry = staticCache.get(file)
  if (!entry || entry.mtime !== st.mtimeMs) {
    const buf = await readFile(file)
    entry = { mtime: st.mtimeMs, buf, gz: COMPRESSIBLE.test(type) && buf.length > 1024 ? gzipSync(buf) : null }
    staticCache.set(file, entry)
  }
  const immutable = rel.startsWith('/assets/')
  const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`
  const headers = {
    'Content-Type': type,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    ETag: etag,
    __gz: entry.gz,
  }
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ...BASE_HEADERS, ETag: etag, 'Cache-Control': headers['Cache-Control'] })
    return res.end()
  }
  send(req, res, 200, entry.buf, headers)
}

/* ───────────────────────── API routes ───────────────────────── */

async function handleApi(req, res, url) {
  const route = url.pathname.replace(/^\/api\/?/, '')
  const ip = clientIp(req)

  if (req.method === 'OPTIONS') return send(req, res, 204, '', corsHeaders(req))
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(req, res, 405, { error: 'method-not-allowed' })

  // Public: lets the frontend know the server and NetEase bridge exist
  if (route === 'status') return json(req, res, 200, { ok: true, netease: !!TOKEN, version: 1 })

  if (!TOKEN) return json(req, res, 503, { error: 'not-configured' })

  // Brute-force protection: too many wrong tokens locks the IP for a while
  const locked = hit('authFail', ip, false)
  if (locked) return json(req, res, 429, { error: 'too-many-attempts', retryAfter: locked }, { 'Retry-After': String(locked) })
  if (!tokenValid(tokenFrom(req))) {
    hit('authFail', ip)
    return json(req, res, 401, { error: 'unauthorized' })
  }

  const wait = hit('api', ip)
  if (wait) return json(req, res, 429, { error: 'rate-limited', retryAfter: wait }, { 'Retry-After': String(wait) })

  if (route === 'auth') return json(req, res, 200, { ok: true })

  if (route === 'netease/search') {
    const title = (url.searchParams.get('title') || '').trim().slice(0, 200)
    const artist = (url.searchParams.get('artist') || '').trim().slice(0, 200)
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 6, 1), 10)
    if (!title) return json(req, res, 400, { error: 'missing-title' })
    try {
      const songs = await neSearchWithLyrics(title, artist, limit)
      return json(req, res, 200, { songs })
    } catch (e) {
      log('netease search failed:', e.message)
      return json(req, res, 502, { error: 'upstream' })
    }
  }

  return json(req, res, 404, { error: 'not-found' })
}

/* ───────────────────────── Server ───────────────────────── */

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://local')
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return await handleApi(req, res, url)
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'Method not allowed')
    return await serveStatic(req, res, url.pathname)
  } catch (e) {
    log('error', e)
    if (!res.headersSent) send(req, res, 500, 'Internal error', { 'Content-Type': 'text/plain; charset=utf-8' })
    else res.end()
  }
})

server.listen(PORT, HOST, async () => {
  log(`Get Lyrics server on http://${HOST}:${PORT}`)
  log(`static: ${DIST}`)
  try {
    await stat(join(DIST, 'index.html'))
  } catch {
    log('warning: no build found — run "npm run build" first (API still works)')
  }
  if (!TOKEN) log('warning: GL_API_TOKEN is not set — NetEase translation/romaji API is disabled')
  else if (TOKEN.length < 12) log('warning: GL_API_TOKEN is short; use a long random value')
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    log(`${sig} received, shutting down`)
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 3000).unref()
  })
}
