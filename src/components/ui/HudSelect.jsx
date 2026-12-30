import React, { useEffect, useRef, useState } from 'react'
import { AppIcon } from './AppIcon'
import { useI18n } from '../../lib/i18n'

/**
 * Custom sci-fi HUD Select dropdown. Replaces all native <select> elements
 * for visual consistency across skins and platforms.
 */
export function HudSelect({
  value,
  onChange,
  options = [],
  placeholder,
  className = '',
  size = 'sm',
  ariaLabel,
  searchable = false,
  searchPlaceholder,
}) {
  const { tr } = useI18n()
  const resolvedPlaceholder = placeholder ?? tr('请选择', 'Select')
  const resolvedSearchPlaceholder = searchPlaceholder ?? tr('搜索模型…', 'Search models…')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapRef = useRef(null)

  const selected = options.find((o) => o.value === value)
  const showSearch = searchable && options.length > 6
  const normQuery = query.trim().toLowerCase()
  const filteredOptions =
    showSearch && normQuery
      ? options.filter(
          (opt) =>
            String(opt.label || '').toLowerCase().includes(normQuery) ||
            String(opt.value || '').toLowerCase().includes(normQuery)
        )
      : options

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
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
    <div ref={wrapRef} className={`hud-select ${size} ${open ? 'open' : ''} ${className}`}>
      <button
        type="button"
        className="hs-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="hs-val">
          {selected?.swatch && <span className="persona-dot" style={{ background: selected.swatch }} />}
          {selected?.icon && <AppIcon name={selected.icon} size={13} className="hs-ico" />}
          <span className="ell">{selected ? selected.label : resolvedPlaceholder}</span>
        </span>
        <AppIcon name="chevronDown" size={14} className={`hs-chev${open ? ' rot' : ''}`} />
      </button>

      {open && (
        <ul className="hs-menu" role="listbox">
          {showSearch && (
            <li className="hs-search-wrap" role="presentation">
              <input
                type="text"
                className="hs-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={resolvedSearchPlaceholder}
                autoFocus
                onClick={(e) => e.stopPropagation()}
              />
            </li>
          )}
          {!filteredOptions.length && (
            <li className="hs-empty" role="presentation">{tr('无匹配模型', 'No matching models')}</li>
          )}
          {filteredOptions.map((opt) => {
            const active = opt.value === value
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={`hs-opt${active ? ' on' : ''}`}
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                  }}
                >
                  {opt.swatch && <span className="persona-dot" style={{ background: opt.swatch }} />}
                  {opt.icon && <AppIcon name={opt.icon} size={13} className="hs-ico" />}
                  <span className="ell" style={{ flex: 1, textAlign: 'left' }}>{opt.label}</span>
                  {active && <AppIcon name="check" size={12} style={{ color: 'var(--signal-hi)' }} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
