import React from 'react'
import { TelemetryPanel, TelemetryWidget } from './TelemetryWidget'
import { TodoWidget } from './TodoWidget'
import { NotesWidget } from './NotesWidget'
import { FinanceWidget } from './FinanceWidget'
import { ScheduleMiniWidget } from './ScheduleMiniWidget'
import { ActivityMiniWidget } from './ActivityMiniWidget'
import { CustomAppWidget } from './CustomAppWidget'
import { UsageMiniWidget } from './UsageMiniWidget'
import { ArtifactsWidget } from './ArtifactsWidget'
import { getCurrentLocale, pickLocale } from '../../lib/i18n'

export {
  TelemetryPanel,
  TelemetryWidget,
  TodoWidget,
  NotesWidget,
  FinanceWidget,
  ScheduleMiniWidget,
  ActivityMiniWidget,
  CustomAppWidget,
  UsageMiniWidget,
  ArtifactsWidget,
}

export function renderSlotContent(slotKey, props, locale = getCurrentLocale()) {
  const {
    todos,
    notes,
    finance,
    schedules,
    activity,
    usage,
    artifacts,
    hasKey,
    allCustomApps,
    profiles,
    actions,
    onGoSchedules,
    onOpenWorkbench,
  } = props
  const t = (zh, en) => pickLocale(zh, en, locale)
  if (!slotKey || slotKey === 'empty') {
    return { empty: true, title: t('空闲槽位', 'Empty Slot'), icon: 'add', chip: t('空闲', 'Empty'), body: null }
  }
  if (slotKey === 'telemetry') {
    return { customPanel: true, isTelemetry: true }
  }
  if (slotKey === 'usage') {
    const today = Number(usage?.todayUsd || 0)
    return { title: t('Token 用量', 'Token Usage'), icon: 'usage', chip: `$${today.toFixed(3)}`, body: <UsageMiniWidget usage={usage} hasKey={hasKey} profiles={profiles} /> }
  }
  if (slotKey === 'artifacts') {
    const list = artifacts || []
    return { title: t('产物', 'Artifacts'), icon: 'file', chip: t(`${list.length} 文件`, `${list.length} files`), body: <ArtifactsWidget artifacts={list} profiles={profiles} actions={actions} /> }
  }
  if (slotKey === 'todo') {
    const open = todos.filter((tItem) => !tItem.done).length
    return { title: t('待办清单', 'Todos'), icon: 'todo', chip: t(`${open} 待办`, `${open} open`), chipWarn: open > 0, body: <TodoWidget todos={todos} actions={actions} compact /> }
  }
  if (slotKey === 'notes') {
    return { title: t('备忘录', 'Notes'), icon: 'notes', chip: t(`${notes.length} 条`, `${notes.length} notes`), body: <NotesWidget notes={notes} actions={actions} compact /> }
  }
  if (slotKey === 'finance') {
    const exp = finance.filter((f) => f.kind === 'expense').reduce((s, f) => s + Number(f.amount || 0), 0)
    return { title: t('财务记账', 'Finance'), icon: 'finance', chip: `¥${exp.toFixed(0)}`, body: <FinanceWidget finance={finance} actions={actions} compact /> }
  }
  if (slotKey === 'schedule') {
    return { title: t('定时任务', 'Schedules'), icon: 'schedule', chip: t(`${schedules.filter((s) => s.enabled).length} 启用`, `${schedules.filter((s) => s.enabled).length} active`), body: <ScheduleMiniWidget schedules={schedules} onGoSchedules={onGoSchedules} /> }
  }
  if (slotKey === 'activity') {
    return { title: t('实时动态', 'Live Activity'), icon: 'activity', chip: t('实时', 'LIVE'), body: <ActivityMiniWidget activity={activity} profiles={profiles} /> }
  }
  if (slotKey.startsWith('custom:')) {
    const id = slotKey.slice('custom:'.length)
    const app = allCustomApps.find((a) => a.id === id)
    return {
      title: app ? app.name : t('自定义微应用', 'Custom Micro-App'),
      icon: app ? app.icon : 'app',
      chip: t('自定义', 'Custom'),
      body: <CustomAppWidget app={app} actions={actions} compact onOpenWorkbench={onOpenWorkbench} />,
    }
  }
  return { title: t('空闲槽位', 'Empty Slot'), icon: 'app', chip: t('空闲', 'Empty'), body: <div className="empty-sm">{t('点击添加小组件', 'Click to add a widget')}</div> }
}
