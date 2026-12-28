import React from 'react'
import { TelemetryWidget } from './TelemetryWidget'
import { TodoWidget } from './TodoWidget'
import { NotesWidget } from './NotesWidget'
import { FinanceWidget } from './FinanceWidget'
import { ScheduleMiniWidget } from './ScheduleMiniWidget'
import { ActivityMiniWidget } from './ActivityMiniWidget'
import { CustomAppWidget } from './CustomAppWidget'
import { NewMicroAppModal, APP_ICON_OPTIONS } from './NewMicroAppModal'
import { UsageMiniWidget } from './UsageMiniWidget'
import { ArtifactsWidget } from './ArtifactsWidget'
import { formatTelemetrySource } from '../../lib/formatters'

export {
  TelemetryWidget,
  TodoWidget,
  NotesWidget,
  FinanceWidget,
  ScheduleMiniWidget,
  ActivityMiniWidget,
  CustomAppWidget,
  NewMicroAppModal,
  APP_ICON_OPTIONS,
  UsageMiniWidget,
  ArtifactsWidget,
}

export function renderSlotContent(slotKey, props) {
  const { telemetry, todos, notes, finance, schedules, activity, usage, artifacts, hasKey, allCustomApps, profiles, actions, onGoSchedules } = props
  if (!slotKey || slotKey === 'empty') {
    return { empty: true, title: '空闲槽位', icon: 'add', chip: '空闲', body: null }
  }
  if (slotKey === 'telemetry') {
    return { title: '系统遥测', icon: 'telemetry', chip: formatTelemetrySource(telemetry.source), body: <TelemetryWidget telemetry={telemetry} compact /> }
  }
  if (slotKey === 'usage') {
    const today = Number(usage?.todayUsd || 0)
    return { title: 'Token 用量', icon: 'usage', chip: `$${today.toFixed(3)}`, body: <UsageMiniWidget usage={usage} hasKey={hasKey} profiles={profiles} /> }
  }
  if (slotKey === 'artifacts') {
    const list = artifacts || []
    return { title: '产物', icon: 'file', chip: `${list.length} 文件`, body: <ArtifactsWidget artifacts={list} profiles={profiles} actions={actions} /> }
  }
  if (slotKey === 'todo') {
    const open = todos.filter((t) => !t.done).length
    return { title: '待办清单', icon: 'todo', chip: `${open} 待办`, chipWarn: open > 0, body: <TodoWidget todos={todos} actions={actions} compact /> }
  }
  if (slotKey === 'notes') {
    return { title: '备忘录', icon: 'notes', chip: `${notes.length} 条`, body: <NotesWidget notes={notes} actions={actions} compact /> }
  }
  if (slotKey === 'finance') {
    const exp = finance.filter((f) => f.kind === 'expense').reduce((s, f) => s + Number(f.amount || 0), 0)
    return { title: '财务记账', icon: 'finance', chip: `¥${exp.toFixed(0)}`, body: <FinanceWidget finance={finance} actions={actions} compact /> }
  }
  if (slotKey === 'schedule') {
    return { title: '定时任务', icon: 'schedule', chip: `${schedules.filter((s) => s.enabled).length} 启用`, body: <ScheduleMiniWidget schedules={schedules} onGoSchedules={onGoSchedules} /> }
  }
  if (slotKey === 'activity') {
    return { title: '实时动态', icon: 'activity', chip: '实时', body: <ActivityMiniWidget activity={activity} profiles={profiles} /> }
  }
  if (slotKey.startsWith('custom:')) {
    const id = slotKey.slice('custom:'.length)
    const app = allCustomApps.find((a) => a.id === id)
    return {
      title: app ? app.name : '自定义微应用',
      icon: app ? app.icon : 'app',
      chip: '自定义',
      body: <CustomAppWidget app={app} actions={actions} />,
    }
  }
  return { title: '空闲槽位', icon: 'app', chip: '空闲', body: <div className="empty-sm">点击添加小组件</div> }
}
