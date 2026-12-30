import React, { useEffect, useRef } from 'react'
import { EllipsisText } from '../ui/HudTooltip'
import { getProfileLabel } from '../../lib/formatters'
import { useI18n } from '../../lib/i18n'

export function ActivityMiniWidget({ activity = [], profiles = [] }) {
  const { locale, tr } = useI18n()
  const listRef = useRef(null)
  const pinnedToBottomRef = useRef(true)

  // Show oldest -> newest so the latest entry sits at the bottom like a live stream
  const ordered = [...activity.slice(0, 30)].reverse()

  const handleScroll = () => {
    const el = listRef.current
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    pinnedToBottomRef.current = distFromBottom <= 20
  }

  useEffect(() => {
    const el = listRef.current
    if (!el || !pinnedToBottomRef.current) return
    el.scrollTop = el.scrollHeight
  }, [ordered.length, ordered[ordered.length - 1]?.id])

  return (
    <div ref={listRef} onScroll={handleScroll} className="scroll-y col" style={{ gap: 5, height: '100%' }}>
      {!ordered.length && <div className="empty-sm">{tr('暂无实时动态', 'No activity yet')}</div>}
      {ordered.map((a) => {
        const label = getProfileLabel(a.agent_id, profiles, locale)
        return (
          <div key={a.id} className="act-row">
            <EllipsisText
              text={label}
              className="act-a"
              style={{
                color:
                  a.level === 'warn'
                    ? 'var(--warn)'
                    : a.level === 'alert'
                      ? 'var(--alert)'
                      : 'var(--second)',
                opacity: a.level === 'info' ? 0.78 : 0.9,
              }}
            />
            <EllipsisText
              text={a.message}
              style={{ fontSize: 10, lineHeight: 1.45, color: 'var(--muted)' }}
            />
          </div>
        )
      })}
    </div>
  )
}
