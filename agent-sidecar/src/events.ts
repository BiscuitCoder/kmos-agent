export type SseEvent = {
  event: string
  data: unknown
  ts: number
}

type Listener = (evt: SseEvent) => void

const listeners = new Set<Listener>()

export function subscribeEvents(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function broadcast(event: string, data: unknown): void {
  const payload: SseEvent = { event, data, ts: Date.now() }
  for (const listener of listeners) {
    try {
      listener(payload)
    } catch {
      // ignore disconnected subscriber errors
    }
  }
}
