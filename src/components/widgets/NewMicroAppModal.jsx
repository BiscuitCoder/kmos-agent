import React, { useState } from 'react'
import { AppIcon } from '../ui/AppIcon'
import { HudSelect } from '../ui/HudSelect'
import { HudButton } from '../ui/HudButton'
import { useI18n } from '../../lib/i18n'

export function NewMicroAppModal({ onClose, onCreate, defaultSlot = null }) {
  const { tr } = useI18n()
  const iconOptions = [
    { value: 'fitness', label: tr('活力 / 运动', 'Fitness / Sport'), icon: 'fitness' },
    { value: 'water', label: tr('饮水 / 健康', 'Water / Health'), icon: 'water' },
    { value: 'book', label: tr('阅读 / 学习', 'Reading / Study'), icon: 'book' },
    { value: 'target', label: tr('目标 / 打卡', 'Goals / Habits'), icon: 'target' },
    { value: 'coffee', label: tr('日常 / 习惯', 'Daily / Routine'), icon: 'coffee' },
    { value: 'finance', label: tr('资产 / 预算', 'Assets / Budget'), icon: 'finance' },
    { value: 'work', label: tr('工作 / 效率', 'Work / Focus'), icon: 'work' },
    { value: 'app', label: tr('通用微应用', 'General Micro-App'), icon: 'app' },
  ]
  const mountSlotOptions = [
    { value: 'none', label: tr('暂不挂载（仅保存在工作台）', 'Do not mount (save in Workbench)'), icon: 'app' },
    { value: '0', label: tr('首页 · 左 1 栏位', 'Overview · Left 1'), icon: 'workbench' },
    { value: '1', label: tr('首页 · 左 2 栏位', 'Overview · Left 2'), icon: 'workbench' },
    { value: '2', label: tr('首页 · 左 3 栏位', 'Overview · Left 3'), icon: 'workbench' },
    { value: '3', label: tr('首页 · 右 1 栏位', 'Overview · Right 1'), icon: 'workbench' },
    { value: '4', label: tr('首页 · 右 2 栏位', 'Overview · Right 2'), icon: 'workbench' },
    { value: '5', label: tr('首页 · 右 3 栏位', 'Overview · Right 3'), icon: 'workbench' },
  ]

  const [name, setName] = useState('')
  const [icon, setIcon] = useState('fitness')
  const [kind, setKind] = useState('counter')
  const [unit, setUnit] = useState(tr('次', 'x'))
  const [target, setTarget] = useState(5)
  const [mountSlot, setMountSlot] = useState(
    defaultSlot !== null && defaultSlot !== undefined ? String(defaultSlot) : 'none'
  )

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    const items =
      kind === 'counter'
        ? [{ id: `i-${Date.now()}`, label: tr(`今日${name.trim()}`, `Today: ${name.trim()}`), value: 0, target: Number(target) || 5, unit }]
        : kind === 'notes'
          ? [{ id: `i-${Date.now()}`, label: tr(`${name.trim()} 初始备忘`, `${name.trim()} Note`), note: '' }]
          : [{ id: `i-${Date.now()}`, label: tr(`第一条${name.trim()}记录`, `First ${name.trim()} item`), done: false }]
    await onCreate(
      {
        name: name.trim(),
        icon,
        kind,
        unit: kind === 'counter' ? unit : '',
        items,
      },
      mountSlot === 'none' ? null : Number(mountSlot)
    )
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hd">
          <h3>{tr('新建自定义微应用', 'New Custom Micro-App')}</h3>
          <button type="button" className="icon-x" onClick={onClose} aria-label={tr('关闭', 'Close')}>
            <AppIcon name="close" size={16} />
          </button>
        </div>
        <form className="col" style={{ gap: 11 }} onSubmit={submit}>
          <div className="form-row">
            <label>{tr('应用名称', 'App Name')}</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('如：健身训练记录 / 追剧清单', 'e.g. Workout Log / Watchlist')} autoFocus />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-row">
              <label>{tr('图标', 'Icon')}</label>
              <HudSelect value={icon} onChange={setIcon} options={iconOptions} />
            </div>
            <div className="form-row">
              <label>{tr('模板类型', 'Template Type')}</label>
              <HudSelect
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'counter', label: tr('打卡计数器', 'Counter'), icon: 'telemetry' },
                  { value: 'checklist', label: tr('勾选清单', 'Checklist'), icon: 'todo' },
                  { value: 'notes', label: tr('自由备忘/计划板', 'Notes Board'), icon: 'notes' },
                ]}
              />
            </div>
          </div>
          {kind === 'counter' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-row">
                <label>{tr('单位', 'Unit')}</label>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={tr('次/杯/分钟', 'reps / cups / min')} />
              </div>
              <div className="form-row">
                <label>{tr('每日目标', 'Daily Target')}</label>
                <input type="number" value={target} onChange={(e) => setTarget(e.target.value)} />
              </div>
            </div>
          )}
          <div className="form-row">
            <label>{tr('自动挂载到首页栏位', 'Mount to Overview Slot')}</label>
            <HudSelect value={mountSlot} onChange={setMountSlot} options={mountSlotOptions} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <HudButton onClick={onClose}>{tr('取消', 'Cancel')}</HudButton>
            <HudButton type="submit" variant="primary" size="md" icon="add">{tr('创建并挂载', 'Create & Mount')}</HudButton>
          </div>
        </form>
      </div>
    </div>
  )
}
