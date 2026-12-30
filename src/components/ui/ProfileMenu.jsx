import React, { useEffect, useRef, useState } from 'react'
import { AppIcon } from './AppIcon'
import { getProfileDisplayDescription, getProfileDisplayName } from '../../lib/formatters'
import { useI18n } from '../../lib/i18n'

export function ProfileMenu({ profiles = [], activeProfile, onSelect }) {
  const { locale, tr } = useI18n()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const activeName = getProfileDisplayName(activeProfile, locale)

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
        title={tr(`切换对话分身（当前：${activeName}）`, `Switch agent profile (Current: ${activeName})`)}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={open ? { borderColor: 'var(--signal)', color: 'var(--signal-hi)' } : undefined}
      >
        <AppIcon name={activeProfile?.icon || 'command'} size={13} style={{ color: 'var(--signal)', flex: 'none' }} />
        <span className="ell">{activeName}</span>
        <AppIcon name="chevronDown" size={13} style={{ color: 'var(--muted)', flex: 'none' }} />
      </button>

      {open && (
        <div className="tm-dropdown" role="listbox" aria-label={tr('切换对话分身', 'Switch agent profile')}>
          <div className="tm-hd">{tr('切换对话分身', 'SWITCH PROFILE')}</div>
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
                  <b>{getProfileDisplayName(p, locale)}</b>
                  <span>{getProfileDisplayDescription(p, locale)}</span>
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
