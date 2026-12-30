import React, { Suspense, lazy, useState } from 'react'
import { Panel } from './ui/Panel'
import { AppIcon } from './ui/AppIcon'
import { HudButton } from './ui/HudButton'
import { TelemetryPanel, renderSlotContent } from './widgets'
import { WorkbenchErrorBoundary } from './workbench/WorkbenchErrorBoundary'
import { VoiceCore } from './VoiceCore'
import { DEFAULT_SLOTS, getCustomAppKindLabel, getSlotLabels, getSlotOptions } from '../lib/domain'
import { useI18n } from '../lib/i18n'

const NewMicroAppModal = lazy(() =>
  import('./widgets/NewMicroAppModal').then((m) => ({ default: m.NewMicroAppModal }))
)

export function OverviewPage({
  state,
  activeProfile,
  activeSkin,
  actions,
  history,
  navigate,
  ttsEnabled,
  onToggleTts,
  onOpenSettings,
  draftCommand,
  onTriggerCommand,
  onOpenWorkbench,
}) {
  const { locale, tr } = useI18n()
  const slotLabels = getSlotLabels(tr)
  const slotOptions = getSlotOptions(tr)
  const [pickerSlotIdx, setPickerSlotIdx] = useState(null)
  const [createForSlotIdx, setCreateForSlotIdx] = useState(null)
  const masterProfile = state.profiles.find((p) => p.id === 'command')
  const slots = (masterProfile?.slots?.length ? masterProfile.slots : DEFAULT_SLOTS).slice(0, 6)
  while (slots.length < 6) slots.push('empty')

  const assignSlot = async (idx, slotValue) => {
    if (!masterProfile) return
    const next = [...slots]
    next[idx] = slotValue
    setPickerSlotIdx(null)
    await actions.updateProfile(masterProfile.id, { slots: next })
  }

  const clearSlot = async (idx) => {
    await assignSlot(idx, 'empty')
  }

  const sharedProps = {
    todos: state.todos,
    notes: state.notes,
    finance: state.finance,
    schedules: state.schedules,
    activity: state.activity,
    usage: state.usage,
    artifacts: state.artifacts,
    hasKey: state.settings.hasDeepseekKey,
    allCustomApps: state.allCustomApps,
    profiles: state.profiles,
    actions,
    onGoSchedules: () => navigate('schedules'),
    onOpenWorkbench,
  }

  const renderSlot = (slotKey, idx) => {
    const slot = renderSlotContent(slotKey, sharedProps, locale)
    if (slot.empty) {
      return (
        <div key={`slot-${idx}-empty`} className="slot-empty-tile">
          <span className="m9" style={{ color: 'var(--muted)' }}>
            {slotLabels[idx]} · {tr('空闲', 'Empty')}
          </span>
          <HudButton size="xs" icon="add" onClick={() => setPickerSlotIdx(idx)}>
            {tr('添加小组件', 'Add Widget')}
          </HudButton>
        </div>
      )
    }
    const slotActions = (
      <div className="slot-hd-actions">
        {onOpenWorkbench && (
          <button
            type="button"
            className="icon-x"
            title={tr('在工作台打开主应用', 'Open main app in Workbench')}
            aria-label={tr('打开主应用', 'Open main app')}
            onClick={() => onOpenWorkbench(slotKey)}
          >
            <AppIcon name="openExternal" size={12} />
          </button>
        )}
        <button
          type="button"
          className="icon-x"
          title={tr('从总览移除此栏位', 'Remove widget from overview')}
          aria-label={tr('移除栏位', 'Remove slot')}
          onClick={() => clearSlot(idx)}
        >
          <AppIcon name="close" size={12} />
        </button>
      </div>
    )
    if (slot.isTelemetry) {
      return (
        <WorkbenchErrorBoundary
          key={`slot-${idx}-${slotKey}`}
          resetKey={slotKey}
          name={tr('系统遥测', 'Telemetry')}
          mode="widget"
        >
          <TelemetryPanel compact action={slotActions} />
        </WorkbenchErrorBoundary>
      )
    }
    return (
      <WorkbenchErrorBoundary
        key={`slot-${idx}-${slotKey}`}
        resetKey={slotKey}
        name={slot.title || slotKey}
        mode="widget"
      >
        <Panel
          title={slot.title}
          icon={slot.icon}
          chip={slot.chip}
          chipWarn={slot.chipWarn}
          action={slotActions}
        >
          {slot.body}
        </Panel>
      </WorkbenchErrorBoundary>
    )
  }

  const builtInPickerOptions = slotOptions.filter((o) => o.value !== 'empty')

  return (
    <section className="overview-grid">
      <div className="side-col">
        {slots.slice(0, 3).map((slotKey, idx) => renderSlot(slotKey, idx))}
      </div>

      <div className="mid-col">
        <VoiceCore
          history={history}
          chatHistory={state.chatHistory}
          settings={state.settings}
          activeProfile={activeProfile}
          activeSkin={activeSkin}
          actions={actions}
          localSkills={state.localSkills}
          onGoSkills={() => navigate('skills')}
          draftCommand={draftCommand}
          ttsEnabled={ttsEnabled}
          onToggleTts={onToggleTts}
          onOpenSettings={onOpenSettings}
        />
      </div>

      <div className="side-col">
        {slots.slice(3, 6).map((slotKey, idx) => renderSlot(slotKey, idx + 3))}
      </div>

      {pickerSlotIdx !== null && (
        <div className="modal-backdrop" onClick={() => setPickerSlotIdx(null)}>
          <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-hd">
              <div>
                <h3>
                  {tr(
                    `选择组件 · 挂载至「${slotLabels[pickerSlotIdx]}」`,
                    `Select Widget · Mount to ${slotLabels[pickerSlotIdx]}`
                  )}
                </h3>
                <span className="m9">{tr('点击任意组件即可直接贴入该栏位', 'Click any widget to mount it into this slot')}</span>
              </div>
              <button type="button" className="icon-x" onClick={() => setPickerSlotIdx(null)} aria-label={tr('关闭', 'Close')}>
                <AppIcon name="close" size={16} />
              </button>
            </div>

            <div className="scroll-y col" style={{ gap: 12, maxHeight: '62vh' }}>
              <div className="col" style={{ gap: 6 }}>
                <span className="lbl">{tr('内置小组件', 'Built-in Widgets')}</span>
                <div className="picker-grid">
                  {builtInPickerOptions.map((item) => {
                    const mounted = slots.includes(item.value)
                    return (
                      <button
                        key={item.value}
                        type="button"
                        className={`picker-card${mounted ? ' on' : ''}`}
                        onClick={() => assignSlot(pickerSlotIdx, item.value)}
                      >
                        <AppIcon name={item.icon} size={15} style={{ color: 'var(--signal)', flex: 'none' }} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <b>{item.label}</b>
                            {mounted && <span className="tag">{tr('已挂载', 'Mounted')}</span>}
                          </div>
                          <span>{item.desc}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {state.allCustomApps.length > 0 && (
                <div className="col" style={{ gap: 6 }}>
                  <span className="lbl">{tr('自定义工作台组件', 'Custom Micro-Apps')}</span>
                  <div className="picker-grid">
                    {state.allCustomApps.map((app) => {
                      const val = `custom:${app.id}`
                      const mounted = slots.includes(val)
                      const kindLabel = getCustomAppKindLabel(app.kind, tr)
                      return (
                        <button
                          key={app.id}
                          type="button"
                          className={`picker-card${mounted ? ' on' : ''}`}
                          onClick={() => assignSlot(pickerSlotIdx, val)}
                        >
                          <AppIcon name={app.icon} size={15} style={{ color: 'var(--signal)', flex: 'none' }} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <b className="ell">{app.name}</b>
                              <span className="tag">{kindLabel}</span>
                              {mounted && <span className="tag">{tr('已挂载', 'Mounted')}</span>}
                            </div>
                            <span>{tr('自定义工作台微应用', 'Custom workbench micro-app')}</span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--line)', paddingTop: 10 }}>
              <HudButton
                size="sm"
                icon="spark"
                onClick={() => {
                  setPickerSlotIdx(null)
                  onTriggerCommand?.('/w ')
                }}
              >
                {tr('用 /w 让智能体新建工作台', 'Use /w to create with AI')}
              </HudButton>
              <HudButton size="sm" onClick={() => setPickerSlotIdx(null)}>{tr('取消', 'Cancel')}</HudButton>
            </div>
          </div>
        </div>
      )}

      {createForSlotIdx !== null && (
        <Suspense fallback={null}>
          <NewMicroAppModal
            defaultSlot={createForSlotIdx}
            onClose={() => setCreateForSlotIdx(null)}
            onCreate={async (input, targetSlotIdx) => {
              const created = await actions.createCustomApp(input)
              const idx = targetSlotIdx !== null && targetSlotIdx >= 0 && targetSlotIdx < 6 ? targetSlotIdx : createForSlotIdx
              if (masterProfile && idx !== null && idx >= 0 && idx < 6) {
                const nextSlots = [...slots]
                nextSlots[idx] = `custom:${created.id}`
                await actions.updateProfile(masterProfile.id, { slots: nextSlots })
              }
            }}
          />
        </Suspense>
      )}
    </section>
  )
}
