import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { Panel } from './ui/Panel'
import { AppIcon } from './ui/AppIcon'
import { HudButton } from './ui/HudButton'
import { TelemetryPanel, renderSlotContent } from './widgets'
import { WorkbenchErrorBoundary } from './workbench/WorkbenchErrorBoundary'
import { BUILTIN_WORKBENCHES, resolveWorkbench } from './workbench/registry'
import { DEFAULT_SLOTS, getCustomAppKindLabel, getSlotLabels } from '../lib/domain'
import { useI18n } from '../lib/i18n'

const NewMicroAppModal = lazy(() =>
  import('./widgets/NewMicroAppModal').then((m) => ({ default: m.NewMicroAppModal }))
)

export function WorkbenchPage({
  state,
  actions,
  navigate,
  onTriggerCommand,
  selectedWorkbenchId,
  onSelectWorkbench,
}) {
  const { locale, tr } = useI18n()
  const slotLabels = getSlotLabels(tr)
  const masterProfile = state.profiles.find((p) => p.id === 'command') || state.profiles[0]
  const slots = (masterProfile?.slots?.length ? masterProfile.slots : DEFAULT_SLOTS).slice(0, 6)
  while (slots.length < 6) slots.push('empty')

  const [internalId, setInternalId] = useState(() =>
    state.allCustomApps?.length ? `custom:${state.allCustomApps[0].id}` : 'todo'
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [widgetModalOpen, setWidgetModalOpen] = useState(false)
  const [createModalOpen, setCreateModalOpen] = useState(false)

  const activeId = selectedWorkbenchId || internalId
  const selectWorkbench = (id) => {
    setInternalId(id)
    setWidgetModalOpen(false)
    onSelectWorkbench?.(id)
  }

  useEffect(() => {
    setWidgetModalOpen(false)
  }, [activeId])

  useEffect(() => {
    if (!widgetModalOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setWidgetModalOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [widgetModalOpen])

  // Fallback if selected custom app was deleted
  useEffect(() => {
    if (typeof activeId === 'string' && activeId.startsWith('custom:')) {
      const targetId = activeId.slice('custom:'.length)
      const exists = (state.allCustomApps || []).some((a) => a.id === targetId)
      if (!exists && state.ready) {
        selectWorkbench('todo')
      }
    }
  }, [activeId, state.allCustomApps, state.ready])

  const resolved = useMemo(() => resolveWorkbench(activeId, state, tr), [activeId, state, tr])

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredCustomApps = useMemo(() => {
    const list = state.allCustomApps || []
    if (!normalizedQuery) return list
    return list.filter((app) => {
      const kindLabel = getCustomAppKindLabel(app.kind, tr)
      return (
        app.name.toLowerCase().includes(normalizedQuery) ||
        kindLabel.toLowerCase().includes(normalizedQuery)
      )
    })
  }, [state.allCustomApps, normalizedQuery, tr])

  const filteredBuiltins = useMemo(() => {
    if (!normalizedQuery) return BUILTIN_WORKBENCHES
    return BUILTIN_WORKBENCHES.filter((item) => {
      const title = item.getTitle(tr).toLowerCase()
      const desc = item.getDesc(tr).toLowerCase()
      return title.includes(normalizedQuery) || desc.includes(normalizedQuery) || item.id.includes(normalizedQuery)
    })
  }, [normalizedQuery, tr])

  const mountedSlotIndices = useMemo(() => {
    const indices = []
    slots.forEach((s, idx) => {
      if (s === resolved.id) indices.push(idx)
    })
    return indices
  }, [slots, resolved.id])
  const isMounted = mountedSlotIndices.length > 0
  const mountedSlotLabel = mountedSlotIndices.map((i) => slotLabels[i]).join('/')

  const assignSlot = async (idx, slotValue) => {
    if (!masterProfile) return
    const next = [...slots]
    next[idx] = slotValue
    await actions.updateProfile(masterProfile.id, { slots: next })
  }

  const handleQuickMountToggle = async () => {
    if (!masterProfile) return
    if (isMounted) {
      const next = slots.map((s) => (s === resolved.id ? 'empty' : s))
      await actions.updateProfile(masterProfile.id, { slots: next })
    } else {
      const emptyIdx = slots.findIndex((s) => !s || s === 'empty')
      await assignSlot(emptyIdx >= 0 ? emptyIdx : 5, resolved.id)
    }
  }

  const resetDefaultSlots = async () => {
    if (!masterProfile) return
    await actions.updateProfile(masterProfile.id, { slots: [...DEFAULT_SLOTS] })
  }

  const clearAllSlots = async () => {
    if (!masterProfile) return
    await actions.updateProfile(masterProfile.id, { slots: ['empty', 'empty', 'empty', 'empty', 'empty', 'empty'] })
  }

  const handleDeleteCurrent = async () => {
    if (!resolved.isCustom || !resolved.appId) return
    const deletedId = resolved.appId
    const slotKey = `custom:${deletedId}`
    if (masterProfile && slots.includes(slotKey)) {
      const nextSlots = slots.map((s) => (s === slotKey ? 'empty' : s))
      await actions.updateProfile(masterProfile.id, { slots: nextSlots })
    }
    await actions.deleteCustomApp(deletedId)
    selectWorkbench('todo')
  }

  // Merge full detail into preview list so widget preview stays live when editing main app
  const previewCustomApps = useMemo(() => {
    const details = state.customAppDetails || {}
    return (state.allCustomApps || []).map((app) => details[app.id] || app)
  }, [state.allCustomApps, state.customAppDetails])

  const previewSlot = useMemo(
    () =>
      renderSlotContent(
        resolved.id,
        {
          todos: state.todos,
          notes: state.notes,
          finance: state.finance,
          schedules: state.schedules,
          activity: state.activity,
          usage: state.usage,
          artifacts: state.artifacts,
          hasKey: state.settings.hasDeepseekKey,
          allCustomApps: previewCustomApps,
          profiles: state.profiles,
          actions,
          onGoSchedules: () => navigate?.('schedules'),
          onOpenWorkbench: selectWorkbench,
        },
        locale
      ),
    [resolved.id, state, previewCustomApps, actions, navigate, locale]
  )

  const MainView = resolved.MainView

  return (
    <section className="wb-shell">
      <aside className="wb-sidebar" aria-label={tr('工作台菜单', 'Workbench menu')}>
        <div className="wb-sidebar-hd">
          <HudButton
            variant="primary"
            size="sm"
            icon="spark"
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => onTriggerCommand?.('/w ')}
          >
            {tr('用 /w 新建', 'New via /w')}
          </HudButton>
          <HudButton
            size="sm"
            icon="add"
            className="wb-add-btn"
            title={tr('手动新建工作台', 'Create workbench manually')}
            aria-label={tr('手动新建工作台', 'Create workbench manually')}
            onClick={() => setCreateModalOpen(true)}
          />
        </div>

        <div className="wb-search">
          <AppIcon name="search" size={13} />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr('筛选工作台…', 'Filter workbenches…')}
          />
          {searchQuery && (
            <button
              type="button"
              className="icon-x"
              onClick={() => setSearchQuery('')}
              aria-label={tr('清空搜索', 'Clear search')}
            >
              <AppIcon name="close" size={11} />
            </button>
          )}
        </div>

        <div className="wb-menu-scroll scroll-y">
          <div className="wb-menu-group">
            <div className="wb-menu-group-hd">
              <span className="lbl">{tr('自定义工作台', 'Custom Apps')}</span>
              <span className="m9">{filteredCustomApps.length}</span>
            </div>
            {filteredCustomApps.length === 0 ? (
              <div className="wb-menu-empty">
                {normalizedQuery
                  ? tr('无匹配结果', 'No matches')
                  : tr('暂无自定义工作台，可用 /w 一句话创建', 'No custom apps yet. Try /w to build one.')}
              </div>
            ) : (
              filteredCustomApps.map((app) => {
                const key = `custom:${app.id}`
                const active = resolved.id === key
                const pinned = slots.includes(key)
                const detail = state.customAppDetails?.[app.id]
                const count = detail ? detail.items.length : app.itemCount ?? app.items?.length ?? 0
                return (
                  <button
                    key={app.id}
                    type="button"
                    className={`wb-menu-item${active ? ' on' : ''}`}
                    onClick={() => selectWorkbench(key)}
                  >
                    <AppIcon name={app.icon} size={14} className="wb-menu-ico" />
                    <span className="wb-menu-meta">
                      <b className="ell">{app.name}</b>
                      <small>{getCustomAppKindLabel(app.kind, tr)}</small>
                    </span>
                    <span className="wb-menu-tail">
                      {pinned && (
                        <AppIcon
                          name="pin"
                          size={11}
                          className="wb-pin-dot"
                          title={tr('已挂载到首页', 'Pinned to Overview')}
                        />
                      )}
                      <span className="m9 tab">{count}</span>
                    </span>
                  </button>
                )
              })
            )}
          </div>

          <div className="wb-menu-group">
            <div className="wb-menu-group-hd">
              <span className="lbl">{tr('内置工作台', 'Built-in Apps')}</span>
              <span className="m9">{filteredBuiltins.length}</span>
            </div>
            {filteredBuiltins.map((item) => {
              const active = resolved.id === item.id
              const pinned = slots.includes(item.id)
              const chipMeta = item.getChip(state, tr)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`wb-menu-item${active ? ' on' : ''}`}
                  onClick={() => selectWorkbench(item.id)}
                >
                  <AppIcon name={item.icon} size={14} className="wb-menu-ico" />
                  <span className="wb-menu-meta">
                    <b className="ell">{item.getTitle(tr)}</b>
                    <small className="ell">{item.getDesc(tr)}</small>
                  </span>
                  <span className="wb-menu-tail">
                    {pinned && (
                      <AppIcon
                        name="pin"
                        size={11}
                        className="wb-pin-dot"
                        title={tr('已挂载到首页', 'Pinned to Overview')}
                      />
                    )}
                    <span className={`m9 tab${chipMeta.warn ? ' warn-txt' : ''}`}>{chipMeta.text}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="wb-sidebar-ft">
          <button type="button" className="lnk" onClick={resetDefaultSlots}>
            {tr('恢复默认首页', 'Reset Overview')}
          </button>
          <button type="button" className="lnk" onClick={clearAllSlots}>
            {tr('清空首页', 'Clear Overview')}
          </button>
        </div>
      </aside>

      <div className="wb-stage">
        <header className="wb-stage-hd">
          <div className="wb-stage-title">
            <AppIcon name={resolved.icon} size={18} style={{ color: 'var(--signal)', flex: 'none' }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 className="ell">{resolved.title}</h2>
                <span className="tag">{resolved.kindLabel}</span>
              </div>
              <div className="m9 ell">{resolved.desc}</div>
            </div>
          </div>

          <div className="wb-stage-actions">
            <button
              type="button"
              className={`wb-widget-trigger${isMounted ? ' is-mounted' : ''}${widgetModalOpen ? ' is-open' : ''}`}
              aria-haspopup="dialog"
              onClick={() => setWidgetModalOpen(true)}
            >
              <AppIcon name={isMounted ? 'pin' : 'panelRight'} size={13} className="wb-widget-ico" />
              <span>{tr('小组件', 'Widget')}</span>
              <span className={`wb-widget-status${isMounted ? ' on' : ''}`}>
                {isMounted
                  ? tr(`已挂载 · ${mountedSlotLabel}`, `Pinned · ${mountedSlotLabel}`)
                  : tr('未挂载', 'Unpinned')}
              </span>
            </button>

            {resolved.isCustom && (
              <HudButton
                size="xs"
                variant="danger"
                icon="delete"
                onClick={handleDeleteCurrent}
                aria-label={tr('删除工作台', 'Delete workbench')}
              >
                {tr('删除', 'Delete')}
              </HudButton>
            )}
          </div>
        </header>

        <div className="wb-stage-body">
          <div className="wb-main-canvas">
            <WorkbenchErrorBoundary resetKey={resolved.id} name={resolved.title} mode="main">
              <Suspense fallback={<div className="lazy-fallback">{tr('加载工作台…', 'LOADING WORKBENCH…')}</div>}>
                <MainView
                  appId={resolved.appId}
                  summaryApp={resolved.customApp}
                  detailApp={resolved.customAppDetail}
                  state={state}
                  actions={actions}
                  navigate={navigate}
                  onTriggerCommand={onTriggerCommand}
                />
              </Suspense>
            </WorkbenchErrorBoundary>
          </div>
        </div>
      </div>

      {widgetModalOpen && (
        <div className="modal-backdrop" onClick={() => setWidgetModalOpen(false)}>
          <div
            className="modal-card wb-widget-modal"
            role="dialog"
            aria-modal="true"
            aria-label={tr(`小组件 · ${resolved.title}`, `Widget · ${resolved.title}`)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-hd">
              <div>
                <h3>{tr(`小组件 · ${resolved.title}`, `Widget · ${resolved.title}`)}</h3>
                <span className="m9">{tr('首页精简小组件视图', 'Compact Overview widget view')}</span>
              </div>
              <button
                type="button"
                className="icon-x"
                onClick={() => setWidgetModalOpen(false)}
                aria-label={tr('关闭', 'Close')}
              >
                <AppIcon name="close" size={16} />
              </button>
            </div>

            <div className="wb-widget-preview">
              <WorkbenchErrorBoundary resetKey={`${resolved.id}-modal`} name={resolved.title} mode="widget">
                {previewSlot.isTelemetry ? (
                  <TelemetryPanel compact />
                ) : (
                  <Panel
                    title={previewSlot.title}
                    icon={previewSlot.icon}
                    chip={previewSlot.chip}
                    chipWarn={previewSlot.chipWarn}
                  >
                    {previewSlot.body}
                  </Panel>
                )}
              </WorkbenchErrorBoundary>
            </div>

            <div className="wb-modal-ft">
              <HudButton
                size="sm"
                icon={isMounted ? 'close' : 'pin'}
                variant={isMounted ? 'default' : 'primary'}
                onClick={handleQuickMountToggle}
              >
                {isMounted ? tr('取消首页挂载', 'Unpin from Overview') : tr('挂载到首页', 'Pin to Overview')}
              </HudButton>
              <HudButton size="sm" onClick={() => setWidgetModalOpen(false)}>
                {tr('关闭', 'Close')}
              </HudButton>
            </div>
          </div>
        </div>
      )}

      {createModalOpen && (
        <Suspense fallback={null}>
          <NewMicroAppModal
            defaultSlot={null}
            onClose={() => setCreateModalOpen(false)}
            onCreate={async (input, targetSlotIdx) => {
              const created = await actions.createCustomApp(input)
              if (masterProfile && targetSlotIdx !== null && targetSlotIdx >= 0 && targetSlotIdx < 6) {
                const nextSlots = [...slots]
                nextSlots[targetSlotIdx] = `custom:${created.id}`
                await actions.updateProfile(masterProfile.id, { slots: nextSlots })
              }
              selectWorkbench(`custom:${created.id}`)
            }}
          />
        </Suspense>
      )}
    </section>
  )
}
