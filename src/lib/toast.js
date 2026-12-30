import { useSyncExternalStore } from 'react'

const MAX_TOASTS = 4
const EXIT_DURATION_MS = 220
const DEFAULT_DURATIONS = {
  success: 2600,
  info: 2800,
  warn: 3400,
  error: 4200,
}

let seq = 0
let snapshot = []
const listeners = new Set()
const timers = new Map()
const exitTimers = new Map()
const remainingMs = new Map()
const startedAt = new Map()

function emit() {
  for (const listener of listeners) listener()
}

function clearTimer(id) {
  const timer = timers.get(id)
  if (timer) {
    clearTimeout(timer)
    timers.delete(id)
  }
}

function clearExitTimer(id) {
  const timer = exitTimers.get(id)
  if (timer) {
    clearTimeout(timer)
    exitTimers.delete(id)
  }
}

function removeImmediate(id) {
  clearTimer(id)
  clearExitTimer(id)
  remainingMs.delete(id)
  startedAt.delete(id)
  const next = snapshot.filter((item) => item.id !== id)
  if (next.length !== snapshot.length) {
    snapshot = next
    emit()
  }
}

function scheduleDismiss(id, duration) {
  clearTimer(id)
  if (!Number.isFinite(duration) || duration <= 0) return
  remainingMs.set(id, duration)
  startedAt.set(id, Date.now())
  const timer = setTimeout(() => {
    dismiss(id)
  }, duration)
  timers.set(id, timer)
}

function dismiss(id) {
  clearTimer(id)
  remainingMs.delete(id)
  startedAt.delete(id)
  const target = snapshot.find((item) => item.id === id)
  if (!target || target.leaving) return
  snapshot = snapshot.map((item) => (item.id === id ? { ...item, leaving: true } : item))
  emit()
  clearExitTimer(id)
  const exitTimer = setTimeout(() => {
    removeImmediate(id)
  }, EXIT_DURATION_MS)
  exitTimers.set(id, exitTimer)
}

function pause(id) {
  const timer = timers.get(id)
  if (!timer) return
  clearTimer(id)
  const elapsed = Date.now() - (startedAt.get(id) || Date.now())
  const rem = Math.max(600, (remainingMs.get(id) || 2600) - elapsed)
  remainingMs.set(id, rem)
}

function resume(id) {
  const rem = remainingMs.get(id)
  if (!rem || timers.has(id)) return
  scheduleDismiss(id, rem)
}

function pauseAll() {
  for (const item of snapshot) {
    if (!item.leaving) pause(item.id)
  }
}

function resumeAll() {
  for (const item of snapshot) {
    if (!item.leaving) resume(item.id)
  }
}

function show(message, options = {}) {
  const text = String(message ?? '').trim()
  if (!text) return null
  const tone = options.tone || 'info'
  const duration = options.duration ?? DEFAULT_DURATIONS[tone] ?? 2800
  const id = `toast-${++seq}`
  const item = { id, message: text, tone, duration, leaving: false }

  let next = [item, ...snapshot]
  if (next.length > MAX_TOASTS) {
    const dropped = next.slice(MAX_TOASTS)
    for (const d of dropped) {
      clearTimer(d.id)
      clearExitTimer(d.id)
      remainingMs.delete(d.id)
      startedAt.delete(d.id)
    }
    next = next.slice(0, MAX_TOASTS)
  }
  snapshot = next
  emit()
  scheduleDismiss(id, duration)
  return id
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getToastsSnapshot() {
  return snapshot
}

export function useToasts() {
  return useSyncExternalStore(subscribe, getToastsSnapshot, getToastsSnapshot)
}

export const toast = {
  show,
  success: (message, options) => show(message, { ...options, tone: 'success' }),
  error: (message, options) => show(message, { ...options, tone: 'error' }),
  warn: (message, options) => show(message, { ...options, tone: 'warn' }),
  info: (message, options) => show(message, { ...options, tone: 'info' }),
  dismiss,
  pause,
  resume,
  pauseAll,
  resumeAll,
}
