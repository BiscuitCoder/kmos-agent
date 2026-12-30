import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AppIcon } from './AppIcon'
import { toast, useToasts } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const TONE_ICON = {
  success: 'check',
  error: 'close',
  warn: 'info',
  info: 'info',
}

const EXPANDED_GAP = 8
const COLLAPSED_PEEK = 10

export function ToastViewport() {
  const toasts = useToasts()
  const { tr } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const itemRefs = useRef(new Map())
  const [heights, setHeights] = useState({})

  useLayoutEffect(() => {
    if (!toasts.length) return
    const next = {}
    let changed = false
    for (const item of toasts) {
      const el = itemRefs.current.get(item.id)
      const h = el ? Math.round(el.getBoundingClientRect().height) : 40
      next[item.id] = h
      if (heights[item.id] !== h) changed = true
    }
    if (changed || Object.keys(heights).length !== toasts.length) {
      setHeights(next)
    }
  }, [toasts])

  if (!toasts.length || typeof document === 'undefined') return null

  // Newest toast sits at index 0 (front / bottom)
  let cumulativeOffset = 0
  const offsets = toasts.map((item) => {
    const off = cumulativeOffset
    cumulativeOffset += (heights[item.id] || 40) + EXPANDED_GAP
    return off
  })

  return createPortal(
    <div
      className={`toast-viewport${expanded ? ' expanded' : ''}`}
      aria-label={tr('系统通知', 'Notifications')}
      style={
        expanded
          ? { height: Math.max(0, cumulativeOffset - EXPANDED_GAP) }
          : { height: (heights[toasts[0]?.id] || 40) + Math.min(toasts.length - 1, 3) * COLLAPSED_PEEK }
      }
      onMouseEnter={() => {
        setExpanded(true)
        toast.pauseAll()
      }}
      onMouseLeave={() => {
        setExpanded(false)
        toast.resumeAll()
      }}
    >
      {toasts.map((item, idx) => {
        const y = expanded ? -offsets[idx] : -(idx * COLLAPSED_PEEK)
        const scale = expanded ? 1 : Math.max(0.84, 1 - idx * 0.05)
        const opacity = item.leaving ? 0 : expanded ? 1 : Math.max(0.55, 1 - idx * 0.14)
        const frontHeight = heights[toasts[0]?.id] || 40
        const zIndex = toasts.length - idx

        return (
          <div
            key={item.id}
            ref={(el) => {
              if (el) itemRefs.current.set(item.id, el)
              else itemRefs.current.delete(item.id)
            }}
            className={`toast-item tone-${item.tone}${item.leaving ? ' leaving' : ''}${!expanded && idx > 0 ? ' stacked' : ''}`}
            role={item.tone === 'error' ? 'alert' : 'status'}
            aria-live={item.tone === 'error' ? 'assertive' : 'polite'}
            style={{
              zIndex,
              '--toast-y': `${y}px`,
              '--toast-scale': scale,
              '--toast-opacity': opacity,
              minHeight: !expanded && idx > 0 ? Math.min(frontHeight, heights[item.id] || frontHeight) : undefined,
            }}
          >
            <span className="toast-ico" aria-hidden="true">
              <AppIcon name={TONE_ICON[item.tone] || 'info'} size={13} />
            </span>
            <span className="toast-msg">{item.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => toast.dismiss(item.id)}
              aria-label={tr('关闭提示', 'Dismiss')}
            >
              <AppIcon name="close" size={11} />
            </button>
          </div>
        )
      })}
    </div>,
    document.body
  )
}
