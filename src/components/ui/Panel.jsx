import React from 'react'
import { AppIcon } from './AppIcon'

export function Panel({ title, icon, chip, chipWarn, action, className = '', style, children }) {
  return (
    <section className={`pn live ${className}`} style={style}>
      <div className="pn-edge" />
      <div className="pn-fill" />
      <div className="pn-in">
        <header className="pn-hd">
          {icon && <AppIcon name={icon} size={13} className="pn-ico" />}
          <h2 className="pn-title">{title}</h2>
          {action}
          {chip && <span className={`chip${chipWarn ? ' warn' : ''}`}>{chip}</span>}
        </header>
        <div className="pn-bd col">{children}</div>
      </div>
      {['tl', 'tr', 'bl', 'br'].map((corner) => (
        <span key={corner} className={`bk ${corner}`} />
      ))}
    </section>
  )
}

export function Meter({ percent = 0, segments = 24, warnAt = 78 }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)))
  const filled = Math.round((segments * clamped) / 100)
  const thr = Math.round((segments * warnAt) / 100)
  return (
    <div className="meter">
      {Array.from({ length: segments }, (_, i) => {
        const active = i < filled
        const bg = active
          ? i >= thr
            ? 'var(--warn)'
            : 'var(--signal)'
          : i === thr
            ? 'color-mix(in srgb,var(--warn) 35%,transparent)'
            : 'var(--grid)'
        return <span key={i} style={{ background: bg }} />
      })}
    </div>
  )
}
