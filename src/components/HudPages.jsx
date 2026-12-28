import React, { useEffect, useState } from 'react'
import { Panel, Meter } from './ui/Panel'
import { AppIcon } from './ui/AppIcon'
import { HudSelect } from './ui/HudSelect'
import { HudButton } from './ui/HudButton'
import {
  ArtifactsWidget,
  CustomAppWidget,
  FinanceWidget,
  NewMicroAppModal,
  NotesWidget,
  TelemetryWidget,
  TodoWidget,
  UsageMiniWidget,
  renderSlotContent,
} from './widgets'
import { VoiceCore } from './VoiceCore'
import { buildModelOptions, detectProviderPreset } from '../lib/llmProviders'
import { getAllSkins, getSkinById } from '../skins/registry'
import { formatTelemetrySource, getProfileLabel } from '../lib/formatters'

const DEFAULT_SLOTS = ['telemetry', 'usage', 'activity', 'schedule', 'artifacts', 'todo']
const SLOT_LABELS = ['左 1', '左 2', '左 3', '右 1', '右 2', '右 3']

const SLOT_OPTIONS = [
  { value: 'empty', label: '留空（不显示）', icon: 'close' },
  { value: 'telemetry', label: '系统遥测', desc: '实时 CPU / 内存监控', icon: 'telemetry' },
  { value: 'usage', label: 'Token 用量', desc: '今日花费、预算与消耗', icon: 'usage' },
  { value: 'schedule', label: '定时任务', desc: '自动化计划与执行状态', icon: 'schedule' },
  { value: 'notes', label: '备忘录', desc: '灵感速记与信息卡片', icon: 'notes' },
  { value: 'todo', label: '待办清单', desc: '任务追踪与完成勾选', icon: 'todo' },
  { value: 'artifacts', label: '产物', desc: 'AI 创建或导出的文件资源', icon: 'file' },
  { value: 'finance', label: '财务记账', desc: '收支明细与金额统计', icon: 'finance' },
  { value: 'activity', label: '实时动态', desc: '智能体执行日志流', icon: 'activity' },
]

const TOOL_OPTIONS = [
  { id: 'todo', label: '待办读写', icon: 'todo' },
  { id: 'notes', label: '备忘录读写', icon: 'notes' },
  { id: 'finance', label: '财务记账', icon: 'finance' },
  { id: 'custom_apps', label: '微应用管理', icon: 'app' },
  { id: 'fs_read', label: '本地文件读取', icon: 'folder' },
  { id: 'fs_write', label: '本地文件写入', icon: 'file' },
  { id: 'bash', label: '终端命令 (Bash)', icon: 'terminal' },
  { id: 'export_desktop', label: '导出桌面（需审批）', icon: 'approval' },
  { id: 'delegate', label: '调度其他分身', icon: 'branch' },
]

/**
 * OverviewPage: Always renders the FIXED Master Command Deck (`command` profile's 6 slots).
 * Above the greeting sits a sleek Persona/Profile Pill Switcher so the user can choose whether
 * to address the Master Orchestrator or talk directly to any clone Profile — WITHOUT wiping the dashboard.
 */
export function OverviewPage({ state, activeProfile, activeSkin, actions, history, navigate, ttsEnabled, onToggleTts, onOpenSettings, draftCommand, onTriggerCommand }) {
  // Master slots stay fixed on Overview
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
    telemetry: state.telemetry,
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
  }

  const renderSlot = (slotKey, idx) => {
    const slot = renderSlotContent(slotKey, sharedProps)
    if (slot.empty) {
      return (
        <div key={`slot-${idx}-empty`} className="slot-empty-tile">
          <span className="m9" style={{ color: 'var(--muted)' }}>{SLOT_LABELS[idx]} · 空闲</span>
          <HudButton size="xs" icon="add" onClick={() => setPickerSlotIdx(idx)}>
            添加小组件
          </HudButton>
        </div>
      )
    }
    return (
      <Panel
        key={`slot-${idx}-${slotKey}`}
        title={slot.title}
        icon={slot.icon}
        chip={slot.chip}
        chipWarn={slot.chipWarn}
        action={
          <button
            type="button"
            className="icon-x"
            title="从总览移除此栏位"
            aria-label="移除栏位"
            onClick={() => clearSlot(idx)}
          >
            <AppIcon name="close" size={12} />
          </button>
        }
      >
        {slot.body}
      </Panel>
    )
  }

  const builtInPickerOptions = SLOT_OPTIONS.filter((o) => o.value !== 'empty')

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
                <h3>选择组件 · 挂载至「{SLOT_LABELS[pickerSlotIdx]}」</h3>
                <span className="m9">点击任意组件即可直接贴入该栏位</span>
              </div>
              <button type="button" className="icon-x" onClick={() => setPickerSlotIdx(null)} aria-label="关闭">
                <AppIcon name="close" size={16} />
              </button>
            </div>

            <div className="scroll-y col" style={{ gap: 12, maxHeight: '62vh' }}>
              <div className="col" style={{ gap: 6 }}>
                <span className="lbl">内置小组件</span>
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
                            {mounted && <span className="tag">已挂载</span>}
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
                  <span className="lbl">自定义工作台组件</span>
                  <div className="picker-grid">
                    {state.allCustomApps.map((app) => {
                      const val = `custom:${app.id}`
                      const mounted = slots.includes(val)
                      const kindLabel = app.kind === 'counter' ? '计数器' : app.kind === 'notes' ? '备忘板' : '清单'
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
                              {mounted && <span className="tag">已挂载</span>}
                            </div>
                            <span>自定义工作台微应用</span>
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
                用 /w 让智能体新建工作台
              </HudButton>
              <HudButton size="sm" onClick={() => setPickerSlotIdx(null)}>取消</HudButton>
            </div>
          </div>
        </div>
      )}

      {createForSlotIdx !== null && (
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
      )}
    </section>
  )
}

export function WorkbenchPage({ state, actions, onTriggerCommand }) {
  const [showNewApp, setShowNewApp] = useState(false)
  const masterProfile = state.profiles.find((p) => p.id === 'command') || state.profiles[0]
  const slots = (masterProfile?.slots?.length ? masterProfile.slots : DEFAULT_SLOTS).slice(0, 6)
  while (slots.length < 6) slots.push('empty')

  const allOptions = [
    ...SLOT_OPTIONS,
    ...state.allCustomApps.map((a) => ({ value: `custom:${a.id}`, label: `${a.name} (自定义)`, icon: a.icon })),
  ]

  const updateSlot = async (idx, key) => {
    if (!masterProfile) return
    const next = [...slots]
    next[idx] = key
    await actions.updateProfile(masterProfile.id, { slots: next })
  }

  const resetDefaultSlots = async () => {
    if (!masterProfile) return
    await actions.updateProfile(masterProfile.id, { slots: [...DEFAULT_SLOTS] })
  }

  const clearAllSlots = async () => {
    if (!masterProfile) return
    await actions.updateProfile(masterProfile.id, { slots: ['empty', 'empty', 'empty', 'empty', 'empty', 'empty'] })
  }

  const mountToNextEmpty = async (slotValue) => {
    if (!masterProfile) return
    const next = [...slots]
    const emptyIdx = next.findIndex((s) => !s || s === 'empty')
    next[emptyIdx >= 0 ? emptyIdx : 5] = slotValue
    await actions.updateProfile(masterProfile.id, { slots: next })
  }

  return (
    <section className="page-col">
      <div className="wb-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <AppIcon name="workbench" size={16} style={{ color: 'var(--signal)' }} />
          <div>
            <b style={{ font: '600 13px var(--chakra)', color: 'var(--signal-hi)', letterSpacing: '.08em' }}>
              总控槽位装配与自定义工作台
            </b>
            <div className="m9">首页 6 个栏位均可删除留空、自由替换，也可新建自己的小组件挂载上去</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <HudButton size="sm" icon="close" onClick={clearAllSlots}>清空为白板</HudButton>
          <HudButton size="sm" icon="refresh" onClick={resetDefaultSlots}>恢复默认布局</HudButton>
          <HudButton variant="primary" size="md" icon="spark" onClick={() => onTriggerCommand?.('/w ')}>
            用 /w 新建工作台
          </HudButton>
        </div>
      </div>

      <div className="wb-grid scroll-y">
        <Panel title="系统遥测" icon="telemetry" chip={formatTelemetrySource(state.telemetry.source)}>
          <TelemetryWidget telemetry={state.telemetry} />
        </Panel>
        <Panel title="Token 用量" icon="usage" chip={`$${Number(state.usage?.todayUsd || 0).toFixed(3)}`}>
          <UsageMiniWidget usage={state.usage} hasKey={state.settings.hasDeepseekKey} profiles={state.profiles} />
        </Panel>
        <Panel title="产物" icon="file" chip={`${(state.artifacts || []).length} 文件`}>
          <ArtifactsWidget artifacts={state.artifacts} profiles={state.profiles} actions={actions} />
        </Panel>
        <Panel title="备忘录" icon="notes" chip={`${state.notes.length} 条`}>
          <NotesWidget notes={state.notes} actions={actions} />
        </Panel>
        <Panel title="待办清单" icon="todo" chip={`${state.todos.filter((t) => !t.done).length} 未完成`}>
          <TodoWidget todos={state.todos} actions={actions} />
        </Panel>
        <Panel title="财务记账" icon="finance" chip="收支统计">
          <FinanceWidget finance={state.finance} actions={actions} />
        </Panel>
        {state.allCustomApps.map((app) => (
          <Panel
            key={app.id}
            title={app.name}
            icon={app.icon}
            chip="自定义"
            action={
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button type="button" className="lnk" onClick={() => mountToNextEmpty(`custom:${app.id}`)}>
                  挂载
                </button>
                <button type="button" className="icon-x" onClick={() => actions.deleteCustomApp(app.id)} aria-label="删除应用">
                  <AppIcon name="delete" size={12} />
                </button>
              </div>
            }
          >
            <CustomAppWidget app={app} actions={actions} />
          </Panel>
        ))}
      </div>

      {showNewApp && (
        <NewMicroAppModal
          onClose={() => setShowNewApp(false)}
          onCreate={async (input, targetSlotIdx) => {
            const created = await actions.createCustomApp(input)
            if (masterProfile && targetSlotIdx !== null && targetSlotIdx >= 0 && targetSlotIdx < 6) {
              const nextSlots = [...slots]
              nextSlots[targetSlotIdx] = `custom:${created.id}`
              await actions.updateProfile(masterProfile.id, { slots: nextSlots })
            }
          }}
        />
      )}
    </section>
  )
}

/**
 * AgentsPage: Hermes-style Master Orchestrator + Sub-Profile Clones Hub.
 * Each Profile has editable Soul (persona), independent Memory, Model, Tool permissions,
 * and live Activity/Write Transcript.
 */
export function AgentsPage({ state, actions }) {
  const [selectedId, setSelectedId] = useState('command')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [persona, setPersona] = useState('')
  const [memory, setMemory] = useState('')
  const [model, setModel] = useState('')
  const [skin, setSkin] = useState('arc-cyan')
  const [manualModel, setManualModel] = useState(false)
  const [tools, setTools] = useState([])
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [savedNotice, setSavedNotice] = useState('')

  const allSkins = getAllSkins()
  const master = state.profiles.find((p) => p.id === 'command')
  const clones = state.profiles.filter((p) => p.id !== 'command')
  const selected = state.profiles.find((p) => p.id === selectedId) || master || state.profiles[0]
  const runtimeMeta = state.agents.find((a) => a.id === selected?.id)

  const toolsKey = JSON.stringify(selected?.tools || [])

  useEffect(() => {
    if (!selected) return
    setName(selected.name || '')
    setDescription(selected.description || '')
    setPersona(selected.persona || '')
    setMemory(selected.memory || '')
    setModel(selected.model || '')
    setSkin(selected.skin || 'arc-cyan')
    setManualModel(false)
    setTools(selected.tools || [])
    setConfirmDeleteId(null)
  }, [selected?.id, selected?.name, selected?.description, selected?.persona, selected?.memory, selected?.model, selected?.skin, toolsKey])

  useEffect(() => {
    if (!confirmDeleteId) return
    const timer = setTimeout(() => setConfirmDeleteId(null), 3000)
    return () => clearTimeout(timer)
  }, [confirmDeleteId])

  const agentModelOptions = buildModelOptions(
    state.settings.availableModels,
    model,
    detectProviderPreset(state.settings.deepseekBaseUrl),
    {
      includeInheritDefault: true,
      defaultModelName: state.settings.deepseekModel,
    }
  )

  const relatedLogs = state.activity.filter((l) => !selected || selected.id === 'command' || l.agent_id === selected.id)

  const toggleTool = (tid) => {
    setTools((prev) => (prev.includes(tid) ? prev.filter((x) => x !== tid) : [...prev, tid]))
  }

  const saveProfile = async () => {
    if (!selected) return
    setSaving(true)
    try {
      await actions.updateProfile(selected.id, {
        name: name.trim() || selected.name,
        description: description.trim(),
        persona,
        memory,
        model,
        skin,
        tools,
      })
      setSavedNotice('已保存名称、灵魂、记忆与工具权限')
      setTimeout(() => setSavedNotice(''), 2500)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteProfile = async (id) => {
    if (!id || id === 'command' || deleting) return
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id)
      return
    }
    setDeleting(true)
    try {
      await actions.deleteProfile(id)
      setConfirmDeleteId(null)
      if (selected?.id === id) {
        setSelectedId('command')
      }
      setSavedNotice('已删除分身 Profile')
      setTimeout(() => setSavedNotice(''), 2500)
    } finally {
      setDeleting(false)
    }
  }

  const createClone = async () => {
    const usedSkins = new Set(state.profiles.map((p) => p.skin))
    const nextSkin =
      allSkins.find((s) => !usedSkins.has(s.id))?.id ||
      allSkins[state.profiles.length % allSkins.length]?.id ||
      'arc-cyan'
    const created = await actions.createProfile({
      name: `分身 ${clones.length + 1}`,
      icon: 'agent',
      skin: nextSkin,
      description: '新建自定义分身 Profile',
    })
    setSelectedId(created.id)
  }

  return (
    <section className="agents-grid">
      {/* Left: Master + Clones list */}
      <Panel
        title="主控与分身列表"
        icon="agents"
        chip={`${state.profiles.length} 节点`}
        action={<HudButton size="xs" icon="add" onClick={createClone}>新建</HudButton>}
      >
        <div className="scroll-y col" style={{ gap: 6 }}>
          {master && (
            <>
              <span className="lbl" style={{ padding: '2px 2px 0' }}>主调度核心</span>
              <div
                className={`al row${selected?.id === master.id ? ' sel' : ''}`}
                onClick={() => setSelectedId(master.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span className="persona-dot" style={{ background: getSkinById(master.skin || 'arc-cyan').palette.signal }} />
                  <AppIcon name={master.icon} size={14} style={{ color: 'var(--signal)' }} />
                  <b style={{ font: '600 12px var(--chakra)', color: 'var(--signal-hi)' }}>{master.name}</b>
                  <span className={`st ${state.agents.find((a) => a.id === master.id)?.state || 'idle'}`} style={{ marginLeft: 'auto' }}>
                    统管调度
                  </span>
                </div>
                <div className="m9 ell">{master.description}</div>
              </div>
            </>
          )}

          <span className="lbl" style={{ padding: '6px 2px 0' }}>独立分身</span>
          {clones.map((p) => {
            const rt = state.agents.find((a) => a.id === p.id)
            return (
              <div key={p.id} className={`al row${selected?.id === p.id ? ' sel' : ''}`} onClick={() => setSelectedId(p.id)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span className="persona-dot" style={{ background: getSkinById(p.skin || 'arc-cyan').palette.signal }} />
                  <AppIcon name={p.icon} size={13} style={{ color: selected?.id === p.id ? 'var(--signal-hi)' : 'var(--second)' }} />
                  <b className="ell" style={{ font: '500 12px var(--saira)', color: 'var(--text)', minWidth: 0 }}>{p.name}</b>
                  <span className={`st ${rt?.state || 'idle'}`} style={{ marginLeft: 'auto' }}>
                    {rt?.state === 'working' ? '执行中' : rt?.state === 'needs' ? '待审批' : '待命'}
                  </span>
                  <button
                    type="button"
                    className="icon-x"
                    disabled={deleting}
                    title="删除分身"
                    aria-label={`删除 ${p.name}`}
                    style={{
                      width: confirmDeleteId === p.id ? 'auto' : 20,
                      height: 20,
                      padding: confirmDeleteId === p.id ? '0 5px' : 0,
                      fontSize: 10,
                      color: confirmDeleteId === p.id ? 'var(--alert)' : undefined,
                      flex: 'none',
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDeleteProfile(p.id)
                    }}
                  >
                    {confirmDeleteId === p.id ? '确认?' : <AppIcon name="delete" size={12} />}
                  </button>
                </div>
                <div className="m9 ell">{p.description}</div>
              </div>
            )
          })}
        </div>
      </Panel>

      {/* Center: Soul / Memory / Tools Editor + Activity Log */}
      <div className="col" style={{ gap: 12, minHeight: 0 }}>
        <Panel
          title={selected ? `人设与记忆配置 · ${selected.name}` : '节点配置'}
          icon={selected?.icon || 'command'}
          chip={savedNotice || (selected?.id === 'command' ? '主控' : '分身')}
          action={
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {selected && selected.id !== 'command' && (
                <HudButton
                  variant="danger"
                  size="xs"
                  icon="delete"
                  disabled={deleting}
                  onClick={() => handleDeleteProfile(selected.id)}
                >
                  {confirmDeleteId === selected.id ? '确认删除' : '删除'}
                </HudButton>
              )}
              <HudButton variant="primary" size="xs" icon="save" disabled={saving} onClick={saveProfile}>
                {saving ? '保存中…' : '保存'}
              </HudButton>
            </div>
          }
          style={{ flex: 1.55 }}
        >
          {selected && (
            <div className="scroll-y col" style={{ gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px,1fr) minmax(150px,1fr) minmax(180px,1.2fr)', gap: 10 }}>
                <div className="form-row">
                  <label>分身名称</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="分身名称" />
                </div>
                <div className="form-row">
                  <label>专属颜色</label>
                  <HudSelect
                    value={skin}
                    onChange={setSkin}
                    options={allSkins.map((s) => ({ value: s.id, label: s.name, swatch: s.palette.signal }))}
                    placeholder="选择主题色"
                  />
                </div>
                <div className="form-row">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <label style={{ margin: 0 }}>专属模型</label>
                    <button type="button" className="lnk" onClick={() => setManualModel((v) => !v)}>
                      {manualModel ? '列表选择' : '手动输入'}
                    </button>
                  </div>
                  {manualModel ? (
                    <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="留空跟随全局默认" />
                  ) : (
                    <HudSelect
                      searchable
                      value={model}
                      onChange={setModel}
                      options={agentModelOptions}
                      placeholder="跟随全局默认"
                    />
                  )}
                </div>
              </div>
              <div className="form-row">
                <label>角色说明</label>
                <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="一句话描述职责" />
              </div>
              <div className="form-row">
                <label>角色人设与风格</label>
                <textarea className="mini-area" rows={3} value={persona} onChange={(e) => setPersona(e.target.value)} />
              </div>
              <div className="form-row">
                <label>独立长期记忆</label>
                <textarea className="mini-area" rows={3} value={memory} onChange={(e) => setMemory(e.target.value)} />
              </div>
              <div className="form-row">
                <label>工具权限白名单</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {TOOL_OPTIONS.map((t) => {
                    const active = tools.includes(t.id)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`tool-tgl${active ? ' on' : ''}`}
                        onClick={() => toggleTool(t.id)}
                      >
                        <AppIcon name={t.icon} size={11} />
                        <span>{t.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </Panel>

        <Panel title="执行与写入记录" icon="activity" chip={runtimeMeta?.state === 'working' ? '运行中' : '日志'} style={{ flex: 0.48 }}>
          <div className="scroll-y col" style={{ gap: 4, font: '400 10px/1.45 var(--saira)' }}>
            {!relatedLogs.length && <div className="empty-sm">暂无该节点执行记录</div>}
            {relatedLogs.map((l) => (
              <div key={l.id} style={{ display: 'grid', gridTemplateColumns: '60px minmax(0,1fr)', gap: 6, alignItems: 'baseline' }}>
                <span
                  style={{
                    fontSize: 9,
                    color: l.level === 'warn' ? 'var(--warn)' : l.level === 'alert' ? 'var(--alert)' : 'var(--second)',
                    opacity: l.level === 'info' ? 0.72 : 0.9,
                  }}
                >
                  {getProfileLabel(l.agent_id, state.profiles)}
                </span>
                <span className="ell" style={{ color: 'var(--muted)' }}>{l.message}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Right: Topology + Handoffs */}
      <Panel title="协作拓扑" icon="branch" chip={`1 主 · ${clones.length} 分身`}>
        <div className="col" style={{ gap: 10, height: '100%' }}>
          <svg viewBox="0 0 280 240" width="100%" style={{ overflow: 'visible', flex: 'none' }}>
            {clones.slice(0, 4).map((p, idx) => {
              const positions = [
                [56, 140],
                [224, 140],
                [76, 204],
                [204, 204],
              ]
              const [cx, cy] = positions[idx]
              const d = idx < 2 ? `M140 52 V102 H${cx} V${cy - 18}` : `M140 52 V102 H140 V172 H${cx} V${cy - 18}`
              return <path key={p.id} className={`org-l${selected?.id === p.id ? ' hl' : ''}`} d={d} />
            })}
            <g className="org-n" onClick={() => setSelectedId('command')}>
              <rect x="84" y="14" width="112" height="38" fill="color-mix(in srgb,var(--signal) 14%,var(--glass))" stroke={selected?.id === 'command' ? 'var(--signal-hi)' : 'var(--signal-dim)'} />
              <text x="140" y="31" textAnchor="middle" fill="var(--signal-hi)" fontSize="10.5" fontFamily="var(--chakra)">{master?.name || '总控核心'}</text>
              <text x="140" y="44" textAnchor="middle" fill="var(--muted)" fontSize="7.5" fontFamily="var(--saira)">主调度核心</text>
            </g>
            {clones.slice(0, 4).map((p, idx) => {
              const positions = [
                [56, 140],
                [224, 140],
                [76, 204],
                [204, 204],
              ]
              const [cx, cy] = positions[idx]
              const on = selected?.id === p.id
              return (
                <g key={p.id} className="org-n" onClick={() => setSelectedId(p.id)}>
                  <rect x={cx - 46} y={cy - 18} width="92" height="34" fill="var(--void)" stroke={on ? 'var(--signal-hi)' : 'var(--line)'} />
                  <text x={cx} y={cy - 2} textAnchor="middle" fill={on ? 'var(--signal-hi)' : 'var(--text)'} fontSize="10" fontFamily="var(--saira)">{p.name}</text>
                  <text x={cx} y={cy + 10} textAnchor="middle" fill="var(--muted)" fontSize="7.5" fontFamily="var(--saira)">{p.tools.length} 项工具</text>
                </g>
              )
            })}
          </svg>
          <div className="scroll-y col" style={{ flex: 1, gap: 5, paddingTop: 4 }}>
            <span className="lbl">最近任务调度移交</span>
            {!state.handoffs.length && <span className="m9" style={{ color: 'var(--muted)' }}>主控向分身派发任务时将在此实时显示。</span>}
            {state.handoffs.slice(0, 8).map((h, i) => (
              <div key={i} className="hf">
                <span className="m9" style={{ color: 'var(--second)' }}>{getProfileLabel(h.from, state.profiles)} → {getProfileLabel(h.to, state.profiles)}</span>
                <span className="ell" style={{ fontSize: 10, color: 'var(--muted)' }}>{h.task}</span>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </section>
  )
}

export function ApprovalsPage({ state, actions }) {
  const pending = state.approvals.filter((a) => a.status === 'pending')
  const [selectedId, setSelectedId] = useState(pending[0]?.id || state.approvals[0]?.id)
  const current = state.approvals.find((a) => a.id === selectedId) || pending[0] || state.approvals[0]

  const toggleRule = async (idx) => {
    const next = state.settings.autoRules.map((r, i) =>
      i === idx ? { ...r, mode: r.mode === 'auto' ? 'ask' : 'auto' } : r
    )
    await actions.updateSettings({ autoRules: next })
  }

  const execMode = state.settings.executionMode || 'guarded'
  const isStrict = execMode === 'strict'
  const isFullAuto = execMode === 'full_auto'
  const execChip = isFullAuto ? 'FULL AUTO' : isStrict ? 'STRICT' : 'AUTO GUARD'

  return (
    <section className="approvals-grid">
      <Panel title="待审批队列" icon="approval" chip={`${pending.length} 待处理`} chipWarn={pending.length > 0}>
        <div className="scroll-y col">
          {!state.approvals.length && <div className="empty">暂无审批记录</div>}
          {state.approvals.map((a) => (
            <div key={a.id} className={`q row${current?.id === a.id ? ' sel' : ''}`} onClick={() => setSelectedId(a.id)}>
              <span className={`tag ${a.risk === 'HIGH' ? 'alert-t' : a.risk === 'MEDIUM' ? 'warn-t' : 'ok-t'}`}>{a.risk}</span>
              <span className="m9">{a.agent_id.toUpperCase()}</span>
              <div style={{ minWidth: 0 }}>
                <div className="q-t ell">{a.title}</div>
                <div className="q-s ell">{a.sub}</div>
              </div>
              <span className="m9">{a.type}</span>
              <span className={`st ${a.status === 'pending' ? 'needs' : a.status === 'approved' ? 'working' : 'stuck'}`} style={{ textAlign: 'right' }}>
                {a.status === 'pending' ? '待授权' : a.status === 'approved' ? '已批准' : '已拒绝'}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="操作详情与授权" icon="approval" chip={current?.status === 'pending' ? 'WAITING' : 'ARCHIVED'} chipWarn={current?.status === 'pending'}>
        {!current ? (
          <div className="empty">队列已清空，一切安全。</div>
        ) : (
          <div className="col" style={{ gap: 10, height: '100%' }}>
            <b style={{ font: '500 14px var(--saira)', color: 'var(--signal-hi)' }}>{current.title}</b>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--second)', lineHeight: 1.5 }}>{current.why}</p>
            <pre className="code" style={{ flex: 1, overflow: 'auto', fontSize: 11 }}>{JSON.stringify(current.body, null, 2)}</pre>
            {current.status === 'pending' && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <HudButton variant="primary" size="md" icon="check" onClick={() => actions.decideApproval(current.id, true, false)}>
                  批准执行
                </HudButton>
                <HudButton size="md" onClick={() => actions.decideApproval(current.id, true, true)}>
                  批准并自动放行
                </HudButton>
                <HudButton variant="danger" size="md" icon="close" onClick={() => actions.decideApproval(current.id, false, false)}>
                  拒绝
                </HudButton>
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel title="安全策略与自动放行规则" icon="settings" chip={execChip} chipWarn={isFullAuto} className="span-2">
        <div className="exec-mode-bar">
          <button
            type="button"
            className={`exec-mode-btn${isStrict ? ' on' : ''}`}
            onClick={() => actions.updateSettings({ executionMode: 'strict' })}
          >
            <AppIcon name="approval" size={14} />
            <div>
              <b>严格审批 (STRICT)</b>
              <span>包括只读、写入与命令在内的全部操作均需确认</span>
            </div>
          </button>
          <button
            type="button"
            className={`exec-mode-btn${execMode === 'guarded' ? ' on' : ''}`}
            onClick={() => actions.updateSettings({ executionMode: 'guarded' })}
          >
            <AppIcon name="spark" size={14} />
            <div>
              <b>自动审批 (GUARDED)</b>
              <span>安全项自动放行，敏感操作按下方规则确认</span>
            </div>
          </button>
          <button
            type="button"
            className={`exec-mode-btn danger${isFullAuto ? ' on' : ''}`}
            onClick={() => actions.updateSettings({ executionMode: 'full_auto' })}
          >
            <AppIcon name="unlock" size={14} />
            <div>
              <b>完全放开 (FULL AUTO)</b>
              <span>跳过所有审批弹窗，直接自动执行已授权工具</span>
            </div>
          </button>
        </div>
        {isStrict && (
          <div className="notice-bar" style={{ marginTop: 8 }}>
            当前处于严格审批模式：下方「自动放行」规则暂停生效，所有本机操作都会弹出审批确认。
          </div>
        )}
        {isFullAuto && (
          <div className="notice-bar" style={{ marginTop: 8, borderColor: 'var(--warn)', color: 'var(--warn)', background: 'color-mix(in srgb, var(--warn) 12%, var(--void))' }}>
            当前处于完全放开模式：下方单条规则暂被全局覆盖，所有已授权工具都会直接执行（仍保留审计记录）。
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8, marginTop: 10, opacity: execMode === 'guarded' ? 1 : 0.5 }}>
          {(state.settings.autoRules || []).map((r, i) => (
            <div key={i} className="rule">
              <span style={{ fontSize: 12 }}>{r.rule}</span>
              <button type="button" className={`tgl ${r.mode}`} onClick={() => toggleRule(i)}>
                {r.mode === 'auto' ? '自动放行' : '需我审批'}
              </button>
            </div>
          ))}
        </div>
      </Panel>
    </section>
  )
}

export function SchedulesPage({ state, actions }) {
  const [name, setName] = useState('')
  const [cadence, setCadence] = useState('每天 09:00')
  const [agentId, setAgentId] = useState('command')
  const [prompt, setPrompt] = useState('')

  const profileOpts = state.profiles.map((p) => ({ value: p.id, label: p.name, icon: p.icon }))

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    await actions.addSchedule({
      name: name.trim(),
      agent_id: agentId,
      cron: '0 9 * * *',
      cadence: cadence.trim() || '每天 09:00',
      prompt: prompt.trim() || name.trim(),
      enabled: 1,
    })
    setName('')
    setPrompt('')
  }

  return (
    <section className="split-grid">
      <Panel title="新增定时计划" icon="add" chip="定时">
        <form className="col" style={{ gap: 11 }} onSubmit={submit}>
          <div className="form-row">
            <label>任务名称</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如：每日晨间简报" />
          </div>
          <div className="form-row">
            <label>执行分身</label>
            <HudSelect value={agentId} onChange={setAgentId} options={profileOpts} />
          </div>
          <div className="form-row">
            <label>执行频率</label>
            <input value={cadence} onChange={(e) => setCadence(e.target.value)} placeholder="每天 09:00 / 每周一" />
          </div>
          <div className="form-row">
            <label>执行指令</label>
            <textarea className="mini-area" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="汇总今日未完成待办、昨日支出与提醒。" />
          </div>
          <HudButton type="submit" variant="primary" size="md" icon="add">添加到计划表</HudButton>
        </form>
      </Panel>

      <Panel title="已配置定时任务" icon="schedule" chip={`${state.schedules.length} 项`}>
        <div className="scroll-y col" style={{ gap: 8 }}>
          {state.schedules.map((s) => (
            <div key={s.id} className="sched-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AppIcon name={s.enabled ? 'play' : 'pause'} size={13} style={{ color: s.enabled ? 'var(--signal)' : 'var(--muted)' }} />
                <b style={{ font: '500 13px var(--saira)', color: 'var(--signal-hi)', flex: 1 }}>{s.name}</b>
                <span className="tag">{s.cadence}</span>
                <button type="button" className={`tgl ${s.enabled ? 'auto' : 'ask'}`} style={{ width: 58 }} onClick={() => actions.toggleSchedule(s.id, !s.enabled)}>
                  {s.enabled ? '已启用' : '已暂停'}
                </button>
                <button type="button" className="icon-x" onClick={() => actions.deleteSchedule(s.id)} aria-label="删除">
                  <AppIcon name="delete" size={13} />
                </button>
              </div>
              <div className="m10" style={{ color: 'var(--second)' }}>{s.prompt}</div>
              <div className="gap m9">
                <span>执行分身：{getProfileLabel(s.agent_id, state.profiles)}</span>
                <span>状态：{s.last_status}</span>
                <span>上次：{s.last_run}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </section>
  )
}

export function UsagePage({ state }) {
  const { usage } = state
  const budgetPct = Math.min(100, Math.round((usage.todayUsd / Math.max(0.01, usage.dailyBudgetUsd)) * 100))

  return (
    <section className="usage-grid">
      <Panel title="费用与用量总览" icon="usage" chip={state.settings.hasDeepseekKey ? '实时计量' : '待配置 KEY'} className="span-2">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16, alignItems: 'center' }}>
          <div className="kv"><span className="lbl">今日估算花费</span><span className="n22 tab">${usage.todayUsd.toFixed(4)}</span></div>
          <div className="kv"><span className="lbl">累计总花费</span><span className="n22 tab">${usage.totalUsd.toFixed(4)}</span></div>
          <div className="kv"><span className="lbl">输入 Tokens</span><span className="n22 tab">{usage.tokensIn.toLocaleString()}</span></div>
          <div className="kv"><span className="lbl">输出 Tokens</span><span className="n22 tab">{usage.tokensOut.toLocaleString()}</span></div>
        </div>
      </Panel>

      <Panel title="各分身节点消耗" icon="agents" chip={`${usage.byAgent.length} 节点`}>
        <table className="tb">
          <thead>
            <tr>
              <th>节点</th>
              <th>调用次数</th>
              <th>输入 Tokens</th>
              <th>输出 Tokens</th>
              <th>成本 (USD)</th>
            </tr>
          </thead>
          <tbody>
            {usage.byAgent.map((row) => (
              <tr key={row.agent_id} className="row">
                <td style={{ color: 'var(--signal-hi)' }}>{row.agent_id.toUpperCase()}</td>
                <td className="tab">{row.calls}</td>
                <td className="tab">{row.tokens_in.toLocaleString()}</td>
                <td className="tab">{row.tokens_out.toLocaleString()}</td>
                <td className="tab">${Number(row.cost_usd).toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel title="预算守护与成本熔断" icon="approval" chip={`${budgetPct}%`}>
        <div className="col" style={{ gap: 12 }}>
          <div className="kv">
            <span className="lbl">每日预算上限</span>
            <span className="n22 tab">${Number(usage.dailyBudgetUsd).toFixed(2)}</span>
          </div>
          <Meter percent={budgetPct} segments={28} warnAt={80} />
          <p style={{ margin: 0, fontSize: 12, color: 'var(--second)', lineHeight: 1.6 }}>
            全部推理请求均通过 Pi SDK 调用您配置的主流大语言模型 API（OpenAI 兼容接口）。达到每日预算预警线后自动提醒。
          </p>
          <div className="kv">
            <span className="lbl">运行内核</span>
            <span className="m10" style={{ color: 'var(--signal)' }}>@earendil-works/pi-coding-agent (Bun Sidecar)</span>
          </div>
        </div>
      </Panel>
    </section>
  )
}
