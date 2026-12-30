import React, { useEffect, useMemo, useState } from 'react'
import { Meter } from '../ui/Panel'
import { AppIcon } from '../ui/AppIcon'
import { HudButton } from '../ui/HudButton'
import { EllipsisText } from '../ui/HudTooltip'
import { useI18n } from '../../lib/i18n'

export function CustomAppMainView({ appId, summaryApp, detailApp, actions, onTriggerCommand }) {
  const { tr } = useI18n()
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [tagFilter, setTagFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const [newLabel, setNewLabel] = useState('')
  const [newNote, setNewNote] = useState('')
  const [newTag, setNewTag] = useState('')
  const [newUrl, setNewUrl] = useState('')
  const [newTarget, setNewTarget] = useState('10')
  const [newUnit, setNewUnit] = useState('')

  useEffect(() => {
    setQuery('')
    setTagFilter('ALL')
    setStatusFilter('ALL')
    setLoadError('')
    setNewLabel('')
    setNewNote('')
    setNewTag('')
    setNewUrl('')
    setNewTarget('10')
    setNewUnit('')
  }, [appId])

  useEffect(() => {
    if (!appId || !actions?.fetchCustomAppDetail) return undefined
    let active = true
    setLoading(true)
    setLoadError('')
    actions
      .fetchCustomAppDetail(appId)
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [appId, actions])

  const app = detailApp || summaryApp
  const items = app?.items || []
  const isCounter = app?.kind === 'counter' || app?.kind === 'tracker'
  const isFeed = app?.kind === 'feed'
  const isNotes = app?.kind === 'notes'
  const isChecklist = !isFeed && !isNotes && !isCounter

  const availableTags = useMemo(() => {
    if (!isFeed) return []
    const set = new Set()
    for (const it of items) {
      if (it.tag) set.add(it.tag)
    }
    return Array.from(set)
  }, [isFeed, items])

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((it) => {
      if (isFeed && tagFilter !== 'ALL' && it.tag !== tagFilter) return false
      if (isChecklist && statusFilter === 'OPEN' && it.done) return false
      if (isChecklist && statusFilter === 'DONE' && !it.done) return false
      if (!q) return true
      return (
        String(it.label || '').toLowerCase().includes(q) ||
        String(it.note || '').toLowerCase().includes(q) ||
        String(it.tag || '').toLowerCase().includes(q)
      )
    })
  }, [items, query, tagFilter, statusFilter, isFeed, isChecklist])

  const stats = useMemo(() => {
    const total = detailApp ? items.length : app?.itemCount ?? items.length
    if (isChecklist) {
      const done = items.filter((it) => it.done).length
      const pct = items.length ? Math.round((done / items.length) * 100) : 0
      return { total, secondaryLabel: tr('完成率', 'Completion'), secondaryValue: `${pct}%`, done }
    }
    if (isCounter) {
      const avg = items.length
        ? Math.round(
            items.reduce((sum, it) => sum + Math.min(100, ((it.value || 0) / Math.max(1, it.target || 10)) * 100), 0) /
              items.length
          )
        : 0
      return { total, secondaryLabel: tr('平均进度', 'Avg Progress'), secondaryValue: `${avg}%` }
    }
    if (isFeed) {
      return { total, secondaryLabel: tr('标签分类', 'Tags'), secondaryValue: String(availableTags.length) }
    }
    return { total, secondaryLabel: tr('记录模式', 'Mode'), secondaryValue: tr('备忘板', 'Notes') }
  }, [detailApp, app, items, isChecklist, isCounter, isFeed, availableTags.length, tr])

  if (!app) {
    return (
      <div className="empty-sm">
        {loading ? tr('正在加载工作台详情…', 'Loading workbench details…') : tr('未找到该自定义工作台', 'Custom workbench not found')}
      </div>
    )
  }

  const bump = async (itemId, delta) => {
    const nextItems = items.map((it) =>
      it.id === itemId ? { ...it, value: Math.max(0, (it.value || 0) + delta) } : it
    )
    await actions.updateCustomApp(app.id, { items: nextItems })
  }

  const toggle = async (itemId) => {
    const nextItems = items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it))
    await actions.updateCustomApp(app.id, { items: nextItems })
  }

  const removeItem = async (itemId) => {
    const nextItems = items.filter((it) => it.id !== itemId)
    await actions.updateCustomApp(app.id, { items: nextItems })
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!newLabel.trim()) return
    const nextItem = {
      id: `i-${Date.now()}`,
      label: newLabel.trim(),
      done: false,
      value: 0,
      target: Math.max(1, Number(newTarget) || 10),
      unit: newUnit.trim() || app.unit || tr('次', 'x'),
      note: newNote.trim(),
      ...(newTag.trim() ? { tag: newTag.trim() } : {}),
      ...(newUrl.trim() ? { url: newUrl.trim() } : {}),
      ts: Date.now(),
    }
    const nextItems = isFeed ? [nextItem, ...items] : [...items, nextItem]
    await actions.updateCustomApp(app.id, { items: nextItems })
    setNewLabel('')
    setNewNote('')
    setNewTag('')
    setNewUrl('')
  }

  const description = typeof app.schema?.description === 'string' ? app.schema.description : ''

  return (
    <div className="wb-custom-main">
      <div className="wb-stat-bar">
        <div className="wb-stat-pill">
          <span className="m9">{tr('总条目', 'Items')}</span>
          <b className="tab">{stats.total}</b>
        </div>
        <div className="wb-stat-pill">
          <span className="m9">{stats.secondaryLabel}</span>
          <b className="tab">{stats.secondaryValue}</b>
        </div>
        {loading && !detailApp && (
          <span className="m9" style={{ color: 'var(--signal)' }}>
            {tr('正在按需拉取全量数据…', 'Loading full dataset…')}
          </span>
        )}
        {loadError && (
          <span className="m9" style={{ color: 'var(--warn)' }}>
            {tr('详情拉取失败，当前展示摘要', 'Failed to load full details, showing summary')}
          </span>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          <HudButton
            size="xs"
            icon="spark"
            onClick={() => onTriggerCommand?.(`/w 更新工作台「${app.name}」：`)}
          >
            {tr('让 AI 更新此工作台', 'Update via AI')}
          </HudButton>
        </div>
      </div>

      {description && <p className="wb-custom-desc">{description}</p>}

      <div className="wb-filter-row">
        <div className="wb-search wb-search-inline">
          <AppIcon name="search" size={13} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('搜索条目、标签或摘要…', 'Search items, tags, notes…')}
          />
          {query && (
            <button type="button" className="icon-x" onClick={() => setQuery('')} aria-label={tr('清空', 'Clear')}>
              <AppIcon name="close" size={11} />
            </button>
          )}
        </div>

        {isFeed && availableTags.length > 0 && (
          <div className="wb-filter-pills">
            <button
              type="button"
              className={`wb-pill${tagFilter === 'ALL' ? ' on' : ''}`}
              onClick={() => setTagFilter('ALL')}
            >
              {tr('全部', 'All')}
            </button>
            {availableTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`wb-pill${tagFilter === tag ? ' on' : ''}`}
                onClick={() => setTagFilter(tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        {isChecklist && (
          <div className="wb-filter-pills">
            {[
              { id: 'ALL', label: tr('全部', 'All') },
              { id: 'OPEN', label: tr('未完成', 'Open') },
              { id: 'DONE', label: tr('已完成', 'Done') },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`wb-pill${statusFilter === opt.id ? ' on' : ''}`}
                onClick={() => setStatusFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="wb-custom-list scroll-y">
        {!filteredItems.length && (
          <div className="empty-sm">
            {items.length
              ? tr('没有匹配的条目', 'No matching items')
              : tr('暂无条目，可在下方新增或让 AI 填充', 'No items yet. Add one below or ask AI to populate.')}
          </div>
        )}

        {isFeed && (
          <div className="wb-feed-list">
            {filteredItems.map((it) => (
              <article key={it.id} className="wb-feed-card">
                <div className="wb-feed-card-hd">
                  {it.tag && <span className="tag">{it.tag}</span>}
                  {it.url ? (
                    <a href={it.url} target="_blank" rel="noreferrer" className="feed-title-link wb-feed-title">
                      {it.label}
                    </a>
                  ) : (
                    <b className="wb-feed-title">{it.label}</b>
                  )}
                  <button
                    type="button"
                    className="icon-x"
                    onClick={() => removeItem(it.id)}
                    aria-label={tr('删除', 'Delete')}
                  >
                    <AppIcon name="delete" size={12} />
                  </button>
                </div>
                {it.note && <p className="wb-feed-note">{it.note}</p>}
                {(it.url || it.ts) && (
                  <div className="wb-feed-meta">
                    {it.url && <span className="m9 ell">{it.url}</span>}
                    {it.ts && (
                      <span className="m9" style={{ marginLeft: 'auto', flex: 'none' }}>
                        {new Date(it.ts).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        {isNotes && (
          <div className="wb-notes-grid">
            {filteredItems.map((it) => (
              <article key={it.id} className="note-card wb-note-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <b style={{ flex: 1, fontSize: 12.5, color: 'var(--text)' }}>{it.label}</b>
                  <button
                    type="button"
                    className="icon-x"
                    onClick={() => removeItem(it.id)}
                    aria-label={tr('删除', 'Delete')}
                  >
                    <AppIcon name="delete" size={12} />
                  </button>
                </div>
                {it.note ? <p className="wb-note-body">{it.note}</p> : <span className="m9">{tr('无正文', 'Empty note')}</span>}
              </article>
            ))}
          </div>
        )}

        {isCounter && (
          <div className="wb-counter-list">
            {filteredItems.map((it) => {
              const target = Math.max(1, it.target || 10)
              const val = it.value || 0
              const pct = Math.round((val / target) * 100)
              return (
                <div key={it.id} className="wb-counter-card">
                  <div className="wb-counter-hd">
                    <b style={{ fontSize: 13 }}>{it.label}</b>
                    <span className="m10 tab" style={{ color: 'var(--signal-hi)' }}>
                      {val} / {target} {it.unit || app.unit} ({pct}%)
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <HudButton size="xs" icon="minus" onClick={() => bump(it.id, -1)} aria-label={tr('减少', 'Decrease')} />
                      <HudButton variant="primary" size="xs" icon="add" onClick={() => bump(it.id, 1)} aria-label={tr('增加', 'Increase')} />
                      <button
                        type="button"
                        className="icon-x"
                        onClick={() => removeItem(it.id)}
                        aria-label={tr('删除', 'Delete')}
                      >
                        <AppIcon name="delete" size={12} />
                      </button>
                    </div>
                  </div>
                  <Meter percent={pct} segments={28} warnAt={100} />
                  {it.note && <p className="wb-feed-note">{it.note}</p>}
                </div>
              )
            })}
          </div>
        )}

        {isChecklist && (
          <div className="wb-check-list">
            {filteredItems.map((it) => (
              <div key={it.id} className={`widget-row wb-check-row${it.done ? ' done' : ''}`}>
                <button type="button" className={`chk${it.done ? ' on' : ''}`} onClick={() => toggle(it.id)}>
                  {it.done ? <AppIcon name="check" size={10} /> : null}
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <EllipsisText text={it.label} className="wr-txt" />
                  {it.note && <div className="m9">{it.note}</div>}
                </div>
                <button
                  type="button"
                  className="icon-x"
                  onClick={() => removeItem(it.id)}
                  aria-label={tr('删除', 'Delete')}
                >
                  <AppIcon name="delete" size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <form className="wb-add-form" onSubmit={handleAdd}>
        <div className="wb-add-row">
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={
              isFeed
                ? tr('标题…', 'Title…')
                : isNotes
                  ? tr('笔记标题…', 'Note title…')
                  : isCounter
                    ? tr('指标名称…', 'Metric name…')
                    : tr('新增条目…', 'New item…')
            }
            style={{ flex: 2 }}
          />
          {isFeed && (
            <>
              <input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder={tr('标签', 'Tag')}
                style={{ flex: '0 0 100px' }}
              />
              <input
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder={tr('链接（可选）', 'URL (optional)')}
                style={{ flex: 1 }}
              />
            </>
          )}
          {isCounter && (
            <>
              <input
                type="number"
                min="1"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                placeholder={tr('目标', 'Target')}
                style={{ flex: '0 0 76px' }}
              />
              <input
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder={app.unit || tr('单位', 'Unit')}
                style={{ flex: '0 0 72px' }}
              />
            </>
          )}
          <HudButton type="submit" variant="primary" size="sm" icon="add">
            {tr('添加', 'Add')}
          </HudButton>
        </div>
        {(isFeed || isNotes) && (
          <input
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder={isFeed ? tr('摘要说明（可选）…', 'Summary (optional)…') : tr('笔记正文…', 'Note content…')}
          />
        )}
      </form>
    </div>
  )
}
