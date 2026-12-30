import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const VIEWPORT_MARGIN = 10
const BUBBLE_GAP = 9
const ARROW_INSET = 12
const CLOSE_DELAY_MS = 180

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val))
}

function useTooltipHover() {
  const [open, setOpen] = useState(false)
  const closeTimerRef = useRef(null)

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const openNow = useCallback(() => {
    cancelClose()
    setOpen(true)
  }, [cancelClose])

  const closeNow = useCallback(() => {
    cancelClose()
    setOpen(false)
  }, [cancelClose])

  const scheduleClose = useCallback(() => {
    cancelClose()
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null
      setOpen(false)
    }, CLOSE_DELAY_MS)
  }, [cancelClose])

  useEffect(() => cancelClose, [cancelClose])

  return { open, openNow, closeNow, scheduleClose, cancelClose }
}

function TooltipBubble({
  triggerRef,
  content,
  preferredPlacement = 'top',
  onBubbleEnter,
  onBubbleLeave,
  onDismiss,
}) {
  const bubbleRef = useRef(null)
  const [coords, setCoords] = useState({
    top: 0,
    left: 0,
    arrowX: 16,
    placement: preferredPlacement === 'bottom' ? 'bottom' : 'top',
    measured: false,
  })

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current
    const bubbleEl = bubbleRef.current
    if (!triggerEl || !bubbleEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    const bubbleRect = bubbleEl.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight

    const spaceAbove = triggerRect.top - VIEWPORT_MARGIN - BUBBLE_GAP
    const spaceBelow = vh - triggerRect.bottom - VIEWPORT_MARGIN - BUBBLE_GAP

    let placement = preferredPlacement === 'bottom' ? 'bottom' : 'top'
    if (placement === 'top') {
      if (bubbleRect.height > spaceAbove) {
        if (bubbleRect.height <= spaceBelow || spaceBelow > spaceAbove) {
          placement = 'bottom'
        }
      }
    } else {
      if (bubbleRect.height > spaceBelow) {
        if (bubbleRect.height <= spaceAbove || spaceAbove > spaceBelow) {
          placement = 'top'
        }
      }
    }

    const rawTop =
      placement === 'top'
        ? triggerRect.top - BUBBLE_GAP - bubbleRect.height
        : triggerRect.bottom + BUBBLE_GAP
    const maxTop = Math.max(VIEWPORT_MARGIN, vh - VIEWPORT_MARGIN - bubbleRect.height)
    const top = Math.round(clamp(rawTop, VIEWPORT_MARGIN, maxTop))

    const triggerCenterX = triggerRect.left + triggerRect.width / 2
    const maxLeft = Math.max(VIEWPORT_MARGIN, vw - VIEWPORT_MARGIN - bubbleRect.width)
    const left = Math.round(clamp(triggerCenterX - bubbleRect.width / 2, VIEWPORT_MARGIN, maxLeft))

    const maxArrowX = Math.max(ARROW_INSET, bubbleRect.width - ARROW_INSET)
    const arrowX = Math.round(clamp(triggerCenterX - left, ARROW_INSET, maxArrowX))

    setCoords({ top, left, arrowX, placement, measured: true })
  }, [triggerRef, preferredPlacement])

  useLayoutEffect(() => {
    updatePosition()
  }, [updatePosition, content])

  useEffect(() => {
    const onScroll = (e) => {
      if (bubbleRef.current && e.target instanceof Node && bubbleRef.current.contains(e.target)) {
        return
      }
      onDismiss()
    }
    const onResize = () => onDismiss()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onDismiss()
    }
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onDismiss])

  return createPortal(
    <div
      ref={bubbleRef}
      className={`hud-tooltip ${coords.placement}`}
      role="tooltip"
      style={{
        top: coords.top,
        left: coords.left,
        '--arrow-x': `${coords.arrowX}px`,
        visibility: coords.measured ? 'visible' : 'hidden',
      }}
      onMouseEnter={onBubbleEnter}
      onMouseLeave={onBubbleLeave}
    >
      <div className="hud-tooltip-body">{content}</div>
      <span className="hud-tooltip-arrow" aria-hidden="true" />
    </div>,
    document.body
  )
}

export function HudTooltip({
  content,
  children,
  className = '',
  style,
  always = true,
  placement = 'top',
}) {
  const triggerRef = useRef(null)
  const { open, openNow, closeNow, scheduleClose, cancelClose } = useTooltipHover()

  const show = useCallback(() => {
    const el = triggerRef.current
    if (!el || !content) return
    if (!always && el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) {
      return
    }
    openNow()
  }, [always, content, openNow])

  return (
    <>
      <span
        ref={triggerRef}
        className={className}
        style={style}
        onMouseEnter={show}
        onMouseLeave={scheduleClose}
        onMouseDown={closeNow}
        onFocus={show}
        onBlur={scheduleClose}
      >
        {children}
      </span>
      {open && content && (
        <TooltipBubble
          triggerRef={triggerRef}
          content={content}
          preferredPlacement={placement}
          onBubbleEnter={cancelClose}
          onBubbleLeave={scheduleClose}
          onDismiss={closeNow}
        />
      )}
    </>
  )
}

export function EllipsisText({
  text,
  tooltip,
  as: Tag = 'span',
  className = '',
  style,
  lines = 1,
  always = false,
  placement = 'top',
}) {
  const elRef = useRef(null)
  const { open, openNow, closeNow, scheduleClose, cancelClose } = useTooltipHover()
  const bubbleText = tooltip ?? text

  const show = useCallback(() => {
    const el = elRef.current
    if (!el || !bubbleText) return
    const hasCustomTooltip = tooltip !== undefined && tooltip !== text
    const isOverflowing =
      el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
    if (!always && !hasCustomTooltip && !isOverflowing) return
    openNow()
  }, [always, bubbleText, tooltip, text, openNow])

  const clampStyle =
    lines > 1
      ? {
          display: '-webkit-box',
          WebkitLineClamp: lines,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          ...style,
        }
      : style

  return (
    <>
      <Tag
        ref={elRef}
        className={`${lines === 1 ? 'ell ' : ''}${className}`.trim()}
        style={clampStyle}
        onMouseEnter={show}
        onMouseLeave={scheduleClose}
        onMouseDown={closeNow}
        onFocus={show}
        onBlur={scheduleClose}
      >
        {text}
      </Tag>
      {open && bubbleText && (
        <TooltipBubble
          triggerRef={elRef}
          content={bubbleText}
          preferredPlacement={placement}
          onBubbleEnter={cancelClose}
          onBubbleLeave={scheduleClose}
          onDismiss={closeNow}
        />
      )}
    </>
  )
}
