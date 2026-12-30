import React, { useEffect, useRef, useState } from 'react'
import { getAllSkins, getSkinDisplay } from '../../skins/registry'
import { AppIcon } from './AppIcon'
import { useI18n } from '../../lib/i18n'

/**
 * Compact 26x26 topbar theme icon button (matches Settings button size)
 * with a clean floating color-swatch dropdown.
 */
export function ThemeMenu({ activeSkinId, onSelect }) {
  const { locale, tr } = useI18n()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const skins = getAllSkins().map((s) => getSkinDisplay(s, locale))
  const active = skins.find((s) => s.id === activeSkinId) || skins[0]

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
        className="icon-btn"
        title={tr(`切换主题皮肤（当前：${active?.name || ''}）`, `Switch hologram skin (Current: ${active?.name || ''})`)}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={open ? { borderColor: 'var(--signal)', color: 'var(--signal-hi)' } : undefined}
      >
        <AppIcon name="skin" size={14} />
      </button>

      {open && (
        <div className="tm-dropdown" role="listbox" aria-label={tr('选择主题皮肤', 'Choose hologram skin')}>
          <div className="tm-hd">{tr('皮肤主题 · SKINS', 'SKINS · THEMES')}</div>
          {skins.map((skin) => {
            const isOn = skin.id === activeSkinId
            return (
              <button
                key={skin.id}
                type="button"
                role="option"
                aria-selected={isOn}
                className={`tm-item${isOn ? ' on' : ''}`}
                onClick={() => {
                  onSelect(skin.id)
                  setOpen(false)
                }}
              >
                <span
                  className="tm-sw"
                  style={{
                    background: skin.palette.signal,
                    boxShadow: `0 0 3px color-mix(in srgb, ${skin.palette.signal} 35%, transparent)`,
                  }}
                />
                <div className="tm-meta">
                  <b>{skin.name}</b>
                  <span>{skin.tagline}</span>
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
