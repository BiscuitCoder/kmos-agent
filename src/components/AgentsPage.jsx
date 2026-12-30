import React, { useEffect, useState } from 'react'
import { Panel } from './ui/Panel'
import { AppIcon } from './ui/AppIcon'
import { HudSelect } from './ui/HudSelect'
import { HudButton } from './ui/HudButton'
import { buildModelOptions, detectProviderPreset } from '../lib/llmProviders'
import { getAllSkins, getSkinById, getSkinDisplay } from '../skins/registry'
import { getProfileDisplayDescription, getProfileDisplayName, getProfileLabel } from '../lib/formatters'
import { getAgentStateLabel, getToolOptions } from '../lib/domain'
import { toast } from '../lib/toast'
import { useI18n } from '../lib/i18n'

export function AgentsPage({ state, actions }) {
  const { locale, tr } = useI18n()
  const toolOptions = getToolOptions(tr)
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

  const allSkins = getAllSkins().map((s) => getSkinDisplay(s, locale))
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
      locale,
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
      toast.success(tr('已保存名称、灵魂、记忆与工具权限', 'Saved name, persona, memory & tool permissions'))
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
      toast.success(tr('已删除分身 Profile', 'Deleted agent profile'))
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
      name: tr(`分身 ${clones.length + 1}`, `Agent ${clones.length + 1}`),
      icon: 'agent',
      skin: nextSkin,
      description: tr('新建自定义分身 Profile', 'Custom agent profile'),
    })
    setSelectedId(created.id)
  }

  const selectedLabel = getProfileDisplayName(selected, locale)
  const masterLabel = getProfileDisplayName(master, locale)

  return (
    <section className="agents-grid">
      <Panel
        title={tr('主控与分身列表', 'Agents & Profiles')}
        icon="agents"
        chip={tr(`${state.profiles.length} 节点`, `${state.profiles.length} nodes`)}
        action={<HudButton size="xs" icon="add" onClick={createClone}>{tr('新建', 'New')}</HudButton>}
      >
        <div className="scroll-y col" style={{ gap: 6 }}>
          {master && (
            <>
              <span className="lbl" style={{ padding: '2px 2px 0' }}>{tr('主调度核心', 'Master Orchestrator')}</span>
              <div
                className={`al row${selected?.id === master.id ? ' sel' : ''}`}
                onClick={() => setSelectedId(master.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span className="persona-dot" style={{ background: getSkinById(master.skin || 'arc-cyan').palette.signal }} />
                  <AppIcon name={master.icon} size={14} style={{ color: 'var(--signal)' }} />
                  <b style={{ font: '600 12px var(--chakra)', color: 'var(--signal-hi)' }}>{masterLabel}</b>
                  <span className={`st ${state.agents.find((a) => a.id === master.id)?.state || 'idle'}`} style={{ marginLeft: 'auto' }}>
                    {tr('统管调度', 'Master')}
                  </span>
                </div>
                <div className="m9 ell">{getProfileDisplayDescription(master, locale)}</div>
              </div>
            </>
          )}

          <span className="lbl" style={{ padding: '6px 2px 0' }}>{tr('独立分身', 'Sub-Profiles')}</span>
          {clones.map((p) => {
            const rt = state.agents.find((a) => a.id === p.id)
            const pName = getProfileDisplayName(p, locale)
            return (
              <div key={p.id} className={`al row${selected?.id === p.id ? ' sel' : ''}`} onClick={() => setSelectedId(p.id)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span className="persona-dot" style={{ background: getSkinById(p.skin || 'arc-cyan').palette.signal }} />
                  <AppIcon name={p.icon} size={13} style={{ color: selected?.id === p.id ? 'var(--signal-hi)' : 'var(--second)' }} />
                  <b className="ell" style={{ font: '500 12px var(--saira)', color: 'var(--text)', minWidth: 0 }}>{pName}</b>
                  <span className={`st ${rt?.state || 'idle'}`} style={{ marginLeft: 'auto' }}>
                    {getAgentStateLabel(rt?.state, tr)}
                  </span>
                  <button
                    type="button"
                    className="icon-x"
                    disabled={deleting}
                    title={tr('删除分身', 'Delete profile')}
                    aria-label={tr(`删除 ${pName}`, `Delete ${pName}`)}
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
                    {confirmDeleteId === p.id ? tr('确认?', 'Confirm?') : <AppIcon name="delete" size={12} />}
                  </button>
                </div>
                <div className="m9 ell">{getProfileDisplayDescription(p, locale)}</div>
              </div>
            )
          })}
        </div>
      </Panel>

      <div className="col" style={{ gap: 12, minHeight: 0 }}>
        <Panel
          title={selected ? tr(`人设与记忆配置 · ${selectedLabel}`, `Persona & Memory · ${selectedLabel}`) : tr('节点配置', 'Profile Config')}
          icon={selected?.icon || 'command'}
          chip={selected?.id === 'command' ? tr('主控', 'Master') : tr('分身', 'Profile')}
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
                  {confirmDeleteId === selected.id ? tr('确认删除', 'Confirm Delete') : tr('删除', 'Delete')}
                </HudButton>
              )}
              <HudButton variant="primary" size="xs" icon="save" disabled={saving} onClick={saveProfile}>
                {saving ? tr('保存中…', 'Saving…') : tr('保存', 'Save')}
              </HudButton>
            </div>
          }
          style={{ flex: 1.55 }}
        >
          {selected && (
            <div className="scroll-y col" style={{ gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px,1fr) minmax(150px,1fr) minmax(180px,1.2fr)', gap: 10 }}>
                <div className="form-row">
                  <label>{tr('分身名称', 'Profile Name')}</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('分身名称', 'Profile name')} />
                </div>
                <div className="form-row">
                  <label>{tr('专属颜色', 'Accent Skin')}</label>
                  <HudSelect
                    value={skin}
                    onChange={setSkin}
                    options={allSkins.map((s) => ({ value: s.id, label: s.name, swatch: s.palette.signal }))}
                    placeholder={tr('选择主题色', 'Select skin')}
                  />
                </div>
                <div className="form-row">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <label style={{ margin: 0 }}>{tr('专属模型', 'Model Override')}</label>
                    <button type="button" className="lnk" onClick={() => setManualModel((v) => !v)}>
                      {manualModel ? tr('列表选择', 'List') : tr('手动输入', 'Manual')}
                    </button>
                  </div>
                  {manualModel ? (
                    <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={tr('留空跟随全局默认', 'Blank inherits default')} />
                  ) : (
                    <HudSelect
                      searchable
                      value={model}
                      onChange={setModel}
                      options={agentModelOptions}
                      placeholder={tr('跟随全局默认', 'Follow global default')}
                    />
                  )}
                </div>
              </div>
              <div className="form-row">
                <label>{tr('角色说明', 'Description')}</label>
                <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={tr('一句话描述职责', 'Short role summary')} />
              </div>
              <div className="form-row">
                <label>{tr('角色人设与风格', 'System Persona & Style')}</label>
                <textarea className="mini-area" rows={3} value={persona} onChange={(e) => setPersona(e.target.value)} />
              </div>
              <div className="form-row">
                <label>{tr('独立长期记忆', 'Dedicated Long-Term Memory')}</label>
                <textarea className="mini-area" rows={3} value={memory} onChange={(e) => setMemory(e.target.value)} />
              </div>
              <div className="form-row">
                <label>{tr('工具权限白名单', 'Allowed Tools')}</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {toolOptions.map((t) => {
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

        <Panel title={tr('执行与写入记录', 'Execution & Audit Log')} icon="activity" chip={runtimeMeta?.state === 'working' ? tr('运行中', 'Active') : tr('日志', 'Logs')} style={{ flex: 0.48 }}>
          <div className="scroll-y col" style={{ gap: 4, font: '400 10px/1.45 var(--saira)' }}>
            {!relatedLogs.length && <div className="empty-sm">{tr('暂无该节点执行记录', 'No execution logs for this node')}</div>}
            {relatedLogs.map((l) => (
              <div key={l.id} style={{ display: 'grid', gridTemplateColumns: '68px minmax(0,1fr)', gap: 6, alignItems: 'baseline' }}>
                <span
                  style={{
                    fontSize: 9,
                    color: l.level === 'warn' ? 'var(--warn)' : l.level === 'alert' ? 'var(--alert)' : 'var(--second)',
                    opacity: l.level === 'info' ? 0.72 : 0.9,
                  }}
                >
                  {getProfileLabel(l.agent_id, state.profiles, locale)}
                </span>
                <span className="ell" style={{ color: 'var(--muted)' }}>{l.message}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title={tr('协作拓扑', 'Collaboration Topology')} icon="branch" chip={tr(`1 主 · ${clones.length} 分身`, `1 Master · ${clones.length} Profiles`)}>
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
              <text x="140" y="31" textAnchor="middle" fill="var(--signal-hi)" fontSize="10.5" fontFamily="var(--chakra)">{masterLabel}</text>
              <text x="140" y="44" textAnchor="middle" fill="var(--muted)" fontSize="7.5" fontFamily="var(--saira)">{tr('主调度核心', 'Master Core')}</text>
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
                  <text x={cx} y={cy - 2} textAnchor="middle" fill={on ? 'var(--signal-hi)' : 'var(--text)'} fontSize="10" fontFamily="var(--saira)">{getProfileDisplayName(p, locale)}</text>
                  <text x={cx} y={cy + 10} textAnchor="middle" fill="var(--muted)" fontSize="7.5" fontFamily="var(--saira)">{tr(`${p.tools.length} 项工具`, `${p.tools.length} tools`)}</text>
                </g>
              )
            })}
          </svg>
          <div className="scroll-y col" style={{ flex: 1, gap: 5, paddingTop: 4 }}>
            <span className="lbl">{tr('最近任务调度移交', 'Recent Handoffs')}</span>
            {!state.handoffs.length && <span className="m9" style={{ color: 'var(--muted)' }}>{tr('主控向分身派发任务时将在此实时显示。', 'Delegated tasks between profiles will appear here.')}</span>}
            {state.handoffs.slice(0, 8).map((h, i) => (
              <div key={i} className="hf">
                <span className="m9" style={{ color: 'var(--second)' }}>{getProfileLabel(h.from, state.profiles, locale)} → {getProfileLabel(h.to, state.profiles, locale)}</span>
                <span className="ell" style={{ fontSize: 10, color: 'var(--muted)' }}>{h.task}</span>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </section>
  )
}
