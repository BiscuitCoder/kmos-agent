import React, { useEffect, useRef, useState } from 'react'
import { AppIcon } from './AppIcon'

export function ProfileMenu({ profiles = [], activeProfile, onSelect }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapRef} className={`theme-menu${open ? ' open' : ''}`}>
      <button
        type="button"
        className="profile-menu-btn"
        title={`切换对话分身（当前：${activeProfile?.name || ''}）`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={open ? { borderColor: 'var(--signal)', color: 'var(--signal-hi)' } : undefined}
      >
        <AppIcon name={activeProfile?.icon || 'command'} size={13} style={{ color: 'var(--signal)', flex: 'none' }} />
        <span className="ell">{activeProfile?.name || '总控核心'}</span>
        <AppIcon name="chevronDown" size={13} style={{ color: 'var(--muted)', flex: 'none' }} />
      </button>

      {open && (
        <div className="tm-dropdown" role="listbox" aria-label="切换对话分身">
          <div className="tm-hd">切换对话分身</div>
          {profiles.map((p) => {
            const isOn = p.id === activeProfile?.id
            return (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={isOn}
                className={`tm-item${isOn ? ' on' : ''}`}
                onClick={() => {
                  onSelect(p.id)
                  setOpen(false)
                }}
              >
                <AppIcon
                  name={p.icon || 'agent'}
                  size={14}
                  style={{ color: isOn ? 'var(--signal-hi)' : 'var(--second)', flex: 'none' }}
                />
                <div className="tm-meta">
                  <b>{p.name}</b>
                  <span>{p.description}</span>
                </div>
                {isOn && <AppIcon name="check" size={12} style={{ color: 'var(--signal-hi)', flex: 'none' }} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
