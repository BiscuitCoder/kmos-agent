import { useSyncExternalStore } from 'react'
import { fetchSystemTelemetry } from '../lib/api'

const INITIAL_TELEMETRY = Object.freeze({
  source: 'WEB SIM',
  cpuPercent: 20,
  memUsedGb: 7.2,
  memTotalGb: 16,
  diskUsedGb: 0,
  diskTotalGb: 0,
  diskFreeGb: 0,
  diskPercent: 0,
  loadAvg1m: 0,
  uptimeSecs: 0,
  cpuBrand: 'Host',
  cpuCount: 8,
})

let snapshot = INITIAL_TELEMETRY
let listeners = new Set()
let timerId = null
let inFlight = false

function notify() {
  for (const listener of listeners) listener()
}

async function pollOnce() {
  if (inFlight || (typeof document !== 'undefined' && document.hidden)) return
  inFlight = true
  try {
    const next = await fetchSystemTelemetry()
    if (next) {
      snapshot = next
      notify()
    }
  } finally {
    inFlight = false
  }
}

function handleVisibility() {
  if (!document.hidden && listeners.size > 0) {
    pollOnce()
  }
}

function startPolling() {
  if (timerId !== null) return
  pollOnce()
  timerId = setInterval(pollOnce, 1000)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility)
  }
}

function stopPolling() {
  if (timerId !== null) {
    clearInterval(timerId)
    timerId = null
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibility)
  }
}

function subscribe(listener) {
  listeners.add(listener)
  if (listeners.size === 1) startPolling()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) stopPolling()
  }
}

function getSnapshot() {
  return snapshot
}

export function useTelemetry() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
