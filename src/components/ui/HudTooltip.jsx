import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

function computeBubblePosition(rect) {
  const margin = 12
  const maxWidth = 320
  const estHeight = 44
  const preferAbove = rect.top > estHeight + margin + 8
  const top = preferAbove ? rect.top - 8 : rect.bottom + 8
  const centerX = rect.left + rect.width / 2
  const minX = margin + maxWidth / 2
  const maxX = Math.max(minX, window.innerWidth - margin - maxWidth / 2)
  const left = Math.min(maxX, Math.max(minX, centerX))
  return { top, left, placement: preferAbove ? 'top' : 'bottom' }
}

export function HudTooltip({ content, children, className = '', style, always = true }) {
  const triggerRef = useRef(null)
  const [pos, setPos] = useState(null)

  const hide = () => setPos(null)

  const show = () => {
    const el = triggerRef.current
    if (!el || !content) return
    if (!always && el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) {
      return
    }
    setPos(computeBubblePosition(el.getBoundingClientRect()))
  }

  useEffect(() => {
    if (!pos) return
    const onScrollOrResize = () => setPos(null)
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [pos])

  return (
    <>
      <span
        ref={triggerRef}
        className={className}
        style={style}
        onMouseEnter={show}
        onMouseLeave={hide}
        onMouseDown={hide}
      >
        {children}
      </span>
      {pos &&
        content &&
        createPortal(
          <div
            className={`hud-tooltip ${pos.placement}`}
            role="tooltip"
            style={{ top: pos.top, left: pos.left }}
          >
            {content}
          </div>,
          document.body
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
}) {
  const elRef = useRef(null)
  const [pos, setPos] = useState(null)
  const bubbleText = tooltip ?? text

  const hide = () => setPos(null)

  const show = () => {
    const el = elRef.current
    if (!el || !bubbleText) return
    const hasCustomTooltip = tooltip !== undefined && tooltip !== text
    const isOverflowing =
      el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
    if (!always && !hasCustomTooltip && !isOverflowing) return
    setPos(computeBubblePosition(el.getBoundingClientRect()))
  }

  useEffect(() => {
    if (!pos) return
    const onScrollOrResize = () => setPos(null)
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [pos])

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
        onMouseLeave={hide}
        onMouseDown={hide}
      >
        {text}
      </Tag>
      {pos &&
        bubbleText &&
        createPortal(
          <div
            className={`hud-tooltip ${pos.placement}`}
            role="tooltip"
            style={{ top: pos.top, left: pos.left }}
          >
            {bubbleText}
          </div>,
          document.body
        )}
    </>
  )
}
