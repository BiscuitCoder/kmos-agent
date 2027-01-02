// Unified client bridge for both Tauri 2 desktop mode and Web dev mode.
import { pickLocale } from './i18n'

let sidecarBase = ''
let sidecarToken = ''
let initialized = false
let initPromise = null

export function isTauriRuntime() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__)
  )
}

export const isTauri = isTauriRuntime

export async function openMicrophoneSettings() {
  if (!isTauri()) return false
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('open_microphone_settings')
    return true
  } catch {
    return false
  }
}

export async function initApiBridge() {
  if (initialized) return { base: sidecarBase, token: sidecarToken }
  if (!initPromise) {
    initPromise = (async () => {
      if (isTauri()) {
        try {
          const { invoke } = await import('@tauri-apps/api/core')
          const cfg = await invoke('get_sidecar_config')
          if (cfg?.port) {
            sidecarBase = `http://127.0.0.1:${cfg.port}`
            sidecarToken = cfg.token || ''
          }
        } catch {
          sidecarBase = 'http://127.0.0.1:4318'
        }
      }
      initialized = true
      return { base: sidecarBase, token: sidecarToken }
    })()
  }
  return initPromise
}

function buildHeaders(extra = {}) {
  const headers = { ...extra }
  if (sidecarToken) {
    headers['X-Aegis-Token'] = sidecarToken
  }
  return headers
}

export async function apiFetch(path, options = {}) {
  await initApiBridge()
  const isBinary = options.body instanceof ArrayBuffer || options.body instanceof Blob
  const headers = buildHeaders({
    ...(isBinary || !options.body ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  })
  const res = await fetch(`${sidecarBase}${path}`, { ...options, headers })
  if (!res.ok) {
    let msg = `HTTP ${res.status}`
    try {
      const err = await res.json()
      if (err?.message || err?.error) msg = err.message || err.error
    } catch {
      // ignore
    }
    throw new Error(msg)
  }
  if (options.rawResponse) return res
  return res.json()
}

export async function openEventStream(onEvent) {
  await initApiBridge()
  const q = sidecarToken ? `?token=${encodeURIComponent(sidecarToken)}` : ''
  const es = new EventSource(`${sidecarBase}/api/events${q}`)
  const events = [
    'connected',
    'data:updated',
    'settings:updated',
    'agent:state',
    'agent:handoff',
    'approval:new',
    'approval:updated',
    'activity:new',
  ]
  events.forEach((name) => {
    es.addEventListener(name, (e) => {
      try {
        onEvent(name, JSON.parse(e.data))
      } catch {
        onEvent(name, e.data)
      }
    })
  })
  return () => es.close()
}

function mapTelemetryStats(stats, fallbackSource = 'LOCAL HOST') {
  const memTotal = stats.memory_total || 1
  const memUsed = stats.memory_used || 0
  const diskTotal = stats.disk_total || 0
  const diskUsed = stats.disk_used || 0
  const diskFree = Math.max(0, diskTotal - diskUsed)
  const diskPercent = diskTotal > 0 ? Math.round((diskUsed / diskTotal) * 100) : 0
  return {
    source: stats.source || fallbackSource,
    cpuPercent: Math.round(stats.cpu_usage || 0),
    memUsedGb: Number((memUsed / 1024 ** 3).toFixed(1)),
    memTotalGb: Number((memTotal / 1024 ** 3).toFixed(1)),
    diskUsedGb: Number((diskUsed / 1024 ** 3).toFixed(0)),
    diskTotalGb: Number((diskTotal / 1024 ** 3).toFixed(0)),
    diskFreeGb: Number((diskFree / 1024 ** 3).toFixed(0)),
    diskPercent,
    loadAvg1m: Number(stats.load_avg_1m || 0),
    uptimeSecs: Math.max(0, Math.floor(stats.uptime_secs || 0)),
    cpuBrand: stats.cpu_brand || 'Host CPU',
    cpuCount: stats.cpu_count || 0,
  }
}

export async function fetchSystemTelemetry() {
  if (isTauri()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      const stats = await invoke('get_system_stats')
      const mapped = mapTelemetryStats(stats, 'LOCAL HOST')
      if (!stats.disk_total) {
        try {
          const extra = await apiFetch('/api/telemetry')
          if (extra?.disk_total) {
            const extraMapped = mapTelemetryStats(extra, mapped.source)
            return {
              ...mapped,
              diskUsedGb: extraMapped.diskUsedGb,
              diskTotalGb: extraMapped.diskTotalGb,
              diskFreeGb: extraMapped.diskFreeGb,
              diskPercent: extraMapped.diskPercent,
              loadAvg1m: extraMapped.loadAvg1m,
              uptimeSecs: extraMapped.uptimeSecs,
            }
          }
        } catch {
          // ignore sidecar backfill failure
        }
      }
      return mapped
    } catch {
      // fall through to sidecar telemetry
    }
  }
  try {
    const stats = await apiFetch('/api/telemetry')
    return mapTelemetryStats(stats, 'LOCAL HOST')
  } catch {
    return {
      source: 'OFFLINE',
      cpuPercent: 0,
      memUsedGb: 0,
      memTotalGb: 1,
      diskUsedGb: 0,
      diskTotalGb: 0,
      diskFreeGb: 0,
      diskPercent: 0,
      loadAvg1m: 0,
      uptimeSecs: 0,
      cpuBrand: pickLocale('遥测服务离线', 'Telemetry Offline'),
      cpuCount: 0,
    }
  }
}
