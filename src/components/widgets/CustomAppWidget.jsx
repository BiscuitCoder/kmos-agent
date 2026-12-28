import React, { useState } from 'react'
import { Meter } from '../ui/Panel'
import { AppIcon } from '../ui/AppIcon'
import { HudButton } from '../ui/HudButton'
import { EllipsisText } from '../ui/HudTooltip'

export function CustomAppWidget({ app, actions }) {
  const [newLabel, setNewLabel] = useState('')
  if (!app) return <div className="empty-sm">未找到该自定义工作台</div>

  const bump = async (itemId, delta) => {
    const items = app.items.map((it) =>
      it.id === itemId ? { ...it, value: Math.max(0, (it.value || 0) + delta) } : it
    )
    await actions.updateCustomApp(app.id, { items })
  }

  const toggle = async (itemId) => {
    const items = app.items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it))
    await actions.updateCustomApp(app.id, { items })
  }

  const addItem = async (e) => {
    e.preventDefault()
    if (!newLabel.trim()) return
    const nextItem = {
      id: `i-${Date.now()}`,
      label: newLabel.trim(),
      done: false,
      value: 0,
      target: 10,
      unit: app.unit || '次',
      note: '',
      ts: Date.now(),
    }
    const items = app.kind === 'feed' ? [nextItem, ...app.items] : [...app.items, nextItem]
    await actions.updateCustomApp(app.id, { items })
    setNewLabel('')
  }

  const removeItem = async (itemId) => {
    const items = app.items.filter((it) => it.id !== itemId)
    await actions.updateCustomApp(app.id, { items })
  }

  return (
    <div className="col" style={{ gap: 6, height: '100%', minHeight: 0 }}>
      <div className="scroll-y col" style={{ gap: 5, flex: 1 }}>
        {!app.items.length && (
          <div className="empty-sm">
            {app.kind === 'feed' ? '暂无收集内容，可直接对话让智能体更新此工作台' : '暂无记录'}
          </div>
        )}
        {app.items.map((it) => {
          if (app.kind === 'feed') {
            const titleStyle = { flex: 1, fontSize: 11.5, color: 'var(--text)' }
            return (
              <div key={it.id} className="note-card" style={{ flexDirection: 'column', gap: 3 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
                  {it.tag && <span className="tag" style={{ flex: 'none' }}>{it.tag}</span>}
                  {it.url ? (
                    // 不使用原生 title 属性，避免与气泡提示重复；可点击暗示仅靠 hover 下划线
                    <a
                      href={it.url}
                      target="_blank"
                      rel="noreferrer"
                      className="feed-title-link"
                      aria-label={it.label}
                    >
                      <EllipsisText text={it.label} tooltip={it.label} style={titleStyle} />
                    </a>
                  ) : (
                    <EllipsisText
                      text={it.label}
                      tooltip={it.note ? `${it.label}\n${it.note}` : it.label}
                      style={titleStyle}
                    />
                  )}
                  <button type="button" className="icon-x" onClick={() => removeItem(it.id)} aria-label="删除">
                    <AppIcon name="close" size={11} />
                  </button>
                </div>
                {it.note && (
                  <EllipsisText
                    text={it.note}
                    as="p"
                    lines={2}
                    style={{ margin: 0, fontSize: 10, lineHeight: 1.45, color: 'var(--muted)' }}
                  />
                )}
              </div>
            )
          }
          if (app.kind === 'counter' || app.kind === 'tracker') {
            const pct = Math.round(((it.value || 0) / Math.max(1, it.target || 10)) * 100)
            return (
              <div key={it.id} className="col" style={{ gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="ell" style={{ flex: 1, fontSize: 11.5 }}>{it.label}</span>
                  <span className="m10 tab" style={{ marginRight: 2, whiteSpace: 'nowrap' }}>
                    {it.value || 0}/{it.target || 10} {it.unit || app.unit}
                  </span>
                  <HudButton size="xs" icon="minus" className="sq-btn" onClick={() => bump(it.id, -1)} aria-label="减少" />
                  <HudButton variant="primary" size="xs" icon="add" className="sq-btn" onClick={() => bump(it.id, 1)} aria-label="增加" />
                </div>
                <Meter percent={pct} segments={18} warnAt={100} />
              </div>
            )
          }
          if (app.kind === 'notes') {
            return (
              <div key={it.id} className="note-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <EllipsisText text={it.label} as="b" style={{ flex: 1, fontSize: 11.5, color: 'var(--text)' }} />
                  <button type="button" className="icon-x" onClick={() => removeItem(it.id)} aria-label="删除">
                    <AppIcon name="delete" size={11} />
                  </button>
                </div>
                {it.note ? <EllipsisText text={it.note} as="p" className="note-body" lines={2} /> : null}
              </div>
            )
          }
          return (
            <div key={it.id} className={`widget-row${it.done ? ' done' : ''}`}>
              <button type="button" className={`chk${it.done ? ' on' : ''}`} onClick={() => toggle(it.id)}>
                {it.done ? <AppIcon name="check" size={10} /> : null}
              </button>
              <EllipsisText text={it.label} className="wr-txt" />
              <button type="button" className="icon-x" onClick={() => removeItem(it.id)} aria-label="删除">
                <AppIcon name="delete" size={11} />
              </button>
            </div>
          )
        })}
      </div>
      <form className="mini-form" onSubmit={addItem}>
        <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="新增记录项…" />
        <HudButton type="submit" variant="primary" size="xs" icon="add" aria-label="添加" />
      </form>
    </div>
  )
}
