/**
 * dsh-live-build · Host half
 *
 * Watches one HTML file and keeps a numbered history of its content changes.
 * The client (a right-sidebar tab) polls /dsh-live-build/state and diff-renders
 * the snapshots in order, so every code edit becomes a visible build step.
 *
 * Routes (all under the web server):
 *   GET  /dsh-live-build/state          → { file, exists, count, firstId, lastId, meta[] }
 *   GET  /dsh-live-build/snapshot?id=N  → { id, ts, html }
 *   POST /dsh-live-build/reset          → clear history, capture current file again
 *
 * Config (from the plugin row):
 *   file           absolute path of the HTML file to watch
 *   pollMs         how often the mtime is checked (default 120)
 *   maxSnapshots   history cap (default 120)
 */
import fs from 'node:fs'
import path from 'node:path'

const BASE = '/dsh-live-build'
const DEFAULT_POLL_MS = 120
const DEFAULT_MAX_SNAPSHOTS = 120
/** Per-file history survives a plugin re-apply (disable → enable) in the same process. */
const STORES = new Map()

function serviceOf(ctx, name) {
  if (ctx !== null && typeof ctx === 'object' && typeof ctx.get === 'function') return ctx.get(name)
  return ctx === null || ctx === undefined ? undefined : ctx[name]
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

export const inject = ['webServer']

export function apply(ctx, config = {}) {
  const webServer = serviceOf(ctx, 'webServer')
  if (webServer === undefined || webServer === null || typeof webServer.register !== 'function') return

  const filePath = typeof config.file === 'string' && config.file.trim() !== '' ? path.resolve(config.file.trim()) : ''
  const pollMsValue = Number(config.pollMs)
  const pollMs = Number.isFinite(pollMsValue) && pollMsValue >= 30 ? pollMsValue : DEFAULT_POLL_MS
  const maxValue = Number(config.maxSnapshots)
  const maxSnapshots = Number.isFinite(maxValue) && maxValue > 0 ? Math.floor(maxValue) : DEFAULT_MAX_SNAPSHOTS

  const storeKey = filePath
  let store = STORES.get(storeKey)
  if (store === undefined) {
    store = { snapshots: [], seq: 0, lastSig: '', lastHtml: '' }
    STORES.set(storeKey, store)
  }
  const snapshots = store.snapshots

  const capture = () => {
    if (filePath === '') return
    let st
    try {
      st = fs.statSync(filePath)
    } catch {
      return
    }
    if (!st.isFile()) return
    const sig = st.size + ':' + st.mtimeMs
    if (sig === store.lastSig) return
    store.lastSig = sig
    let html
    try {
      html = fs.readFileSync(filePath, 'utf8')
    } catch {
      return
    }
    if (html === store.lastHtml) return
    store.lastHtml = html
    store.seq += 1
    snapshots.push({ id: store.seq, ts: Date.now(), html })
    while (snapshots.length > maxSnapshots) snapshots.shift()
  }

  capture()
  const timer = setInterval(capture, pollMs)

  const stateOf = () => ({
    file: filePath || null,
    exists: filePath !== '' && fs.existsSync(filePath),
    count: snapshots.length,
    firstId: snapshots.length ? snapshots[0].id : 0,
    lastId: snapshots.length ? snapshots[snapshots.length - 1].id : 0,
    meta: snapshots.map((s) => ({ id: s.id, ts: s.ts, bytes: s.html.length })),
  })

  const routes = [
    webServer.register({
      kind: 'exact',
      path: BASE + '/state',
      auth: 'anonymous',
      handler: (req, res) => {
        sendJson(res, 200, stateOf())
      },
    }),
    webServer.register({
      kind: 'exact',
      path: BASE + '/snapshot',
      auth: 'anonymous',
      handler: (req, res) => {
        let id = NaN
        try {
          id = Number(new URL(req.url, 'http://localhost').searchParams.get('id'))
        } catch {
          // malformed query → 404 below
        }
        const found = snapshots.find((s) => s.id === id)
        if (found === undefined) {
          sendJson(res, 404, { error: 'not found' })
          return
        }
        sendJson(res, 200, { id: found.id, ts: found.ts, html: found.html })
      },
    }),
    webServer.register({
      kind: 'exact',
      path: BASE + '/reset',
      auth: 'anonymous',
      handler: (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'method' })
          return
        }
        snapshots.length = 0
        store.lastSig = ''
        store.lastHtml = ''
        capture()
        sendJson(res, 200, Object.assign({ ok: true }, stateOf()))
      },
    }),
  ]

  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => {
      clearInterval(timer)
      for (const dispose of routes) {
        try {
          if (typeof dispose === 'function') dispose()
        } catch {
          // an already disposed route is fine
        }
      }
    })
  }
}
