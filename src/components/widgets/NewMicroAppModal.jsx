import React, { useState } from 'react'
import { AppIcon } from '../ui/AppIcon'
import { HudSelect } from '../ui/HudSelect'
import { HudButton } from '../ui/HudButton'

export const APP_ICON_OPTIONS = [
  { value: 'fitness', label: '活力 / 运动', icon: 'fitness' },
  { value: 'water', label: '饮水 / 健康', icon: 'water' },
  { value: 'book', label: '阅读 / 学习', icon: 'book' },
  { value: 'target', label: '目标 / 打卡', icon: 'target' },
  { value: 'coffee', label: '日常 / 习惯', icon: 'coffee' },
  { value: 'finance', label: '资产 / 预算', icon: 'finance' },
  { value: 'work', label: '工作 / 效率', icon: 'work' },
  { value: 'app', label: '通用微应用', icon: 'app' },
]

const MOUNT_SLOT_OPTIONS = [
  { value: 'none', label: '暂不挂载（仅保存在工作台）', icon: 'app' },
  { value: '0', label: '首页 · 左 1 栏位', icon: 'workbench' },
  { value: '1', label: '首页 · 左 2 栏位', icon: 'workbench' },
  { value: '2', label: '首页 · 左 3 栏位', icon: 'workbench' },
  { value: '3', label: '首页 · 右 1 栏位', icon: 'workbench' },
  { value: '4', label: '首页 · 右 2 栏位', icon: 'workbench' },
  { value: '5', label: '首页 · 右 3 栏位', icon: 'workbench' },
]

export function NewMicroAppModal({ onClose, onCreate, defaultSlot = null }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('fitness')
  const [kind, setKind] = useState('counter')
  const [unit, setUnit] = useState('次')
  const [target, setTarget] = useState(5)
  const [mountSlot, setMountSlot] = useState(
    defaultSlot !== null && defaultSlot !== undefined ? String(defaultSlot) : 'none'
  )

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    const items =
      kind === 'counter'
        ? [{ id: `i-${Date.now()}`, label: `今日${name.trim()}`, value: 0, target: Number(target) || 5, unit }]
        : kind === 'notes'
          ? [{ id: `i-${Date.now()}`, label: `${name.trim()} 初始备忘`, note: '' }]
          : [{ id: `i-${Date.now()}`, label: `第一条${name.trim()}记录`, done: false }]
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
          <h3>新建自定义微应用</h3>
          <button type="button" className="icon-x" onClick={onClose} aria-label="关闭">
            <AppIcon name="close" size={16} />
          </button>
        </div>
        <form className="col" style={{ gap: 11 }} onSubmit={submit}>
          <div className="form-row">
            <label>应用名称</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如：健身训练记录 / 追剧清单" autoFocus />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-row">
              <label>图标</label>
              <HudSelect value={icon} onChange={setIcon} options={APP_ICON_OPTIONS} />
            </div>
            <div className="form-row">
              <label>模板类型</label>
              <HudSelect
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'counter', label: '打卡计数器', icon: 'telemetry' },
                  { value: 'checklist', label: '勾选清单', icon: 'todo' },
                  { value: 'notes', label: '自由备忘/计划板', icon: 'notes' },
                ]}
              />
            </div>
          </div>
          {kind === 'counter' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-row">
                <label>单位</label>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="次/杯/分钟" />
              </div>
              <div className="form-row">
                <label>每日目标</label>
                <input type="number" value={target} onChange={(e) => setTarget(e.target.value)} />
              </div>
            </div>
          )}
          <div className="form-row">
            <label>自动挂载到首页栏位</label>
            <HudSelect value={mountSlot} onChange={setMountSlot} options={MOUNT_SLOT_OPTIONS} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <HudButton onClick={onClose}>取消</HudButton>
            <HudButton type="submit" variant="primary" size="md" icon="add">创建并挂载</HudButton>
          </div>
        </form>
      </div>
    </div>
  )
}
