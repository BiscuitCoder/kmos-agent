import React from 'react'
import { Panel } from '../ui/Panel'
import { HudButton } from '../ui/HudButton'
import { TelemetryPanel } from '../widgets/TelemetryWidget'
import { TodoWidget } from '../widgets/TodoWidget'
import { NotesWidget } from '../widgets/NotesWidget'
import { FinanceWidget } from '../widgets/FinanceWidget'
import { ArtifactsWidget } from '../widgets/ArtifactsWidget'
import { UsageMiniWidget } from '../widgets/UsageMiniWidget'
import { ScheduleMiniWidget } from '../widgets/ScheduleMiniWidget'
import { ActivityMiniWidget } from '../widgets/ActivityMiniWidget'
import { useI18n } from '../../lib/i18n'

function StatPill({ label, value, tone = '' }) {
  return (
    <div className={`wb-stat-pill${tone ? ` is-${tone}` : ''}`}>
      <span className="m9">{label}</span>
      <b className="tab">{value}</b>
    </div>
  )
}

export function TodoMainView({ state, actions }) {
  const { tr } = useI18n()
  const total = state.todos.length
  const open = state.todos.filter((t) => !t.done).length
  const done = total - open
  return (
    <div className="wb-builtin-main">
      <div className="wb-stat-bar">
        <StatPill label={tr('全部任务', 'Total')} value={total} />
        <StatPill label={tr('待完成', 'Open')} value={open} tone={open > 0 ? 'warn' : ''} />
        <StatPill label={tr('已完成', 'Done')} value={done} tone={done > 0 ? 'ok' : ''} />
      </div>
      <Panel title={tr('待办清单', 'Todos')} icon="todo" chip={tr(`${open} 未完成`, `${open} open`)} chipWarn={open > 0} className="wb-main-panel">
        <TodoWidget todos={state.todos} actions={actions} />
      </Panel>
    </div>
  )
}

export function NotesMainView({ state, actions }) {
  const { tr } = useI18n()
  return (
    <div className="wb-builtin-main">
      <div className="wb-stat-bar">
        <StatPill label={tr('备忘条目', 'Notes')} value={state.notes.length} />
      </div>
      <Panel title={tr('备忘录', 'Notes')} icon="notes" chip={tr(`${state.notes.length} 条`, `${state.notes.length} notes`)} className="wb-main-panel">
        <NotesWidget notes={state.notes} actions={actions} />
      </Panel>
    </div>
  )
}

export function FinanceMainView({ state, actions }) {
  const { tr } = useI18n()
  const income = state.finance.filter((f) => f.kind === 'income').reduce((s, f) => s + Number(f.amount || 0), 0)
  const expense = state.finance.filter((f) => f.kind === 'expense').reduce((s, f) => s + Number(f.amount || 0), 0)
  const net = income - expense
  return (
    <div className="wb-builtin-main">
      <div className="wb-stat-bar">
        <StatPill label={tr('总收入', 'Income')} value={`¥${income.toFixed(0)}`} tone="ok" />
        <StatPill label={tr('总支出', 'Expense')} value={`¥${expense.toFixed(0)}`} tone={expense > 0 ? 'warn' : ''} />
        <StatPill label={tr('净结余', 'Net')} value={`¥${net.toFixed(0)}`} />
      </div>
      <Panel title={tr('财务记账', 'Finance')} icon="finance" chip={tr('收支统计', 'Ledger')} className="wb-main-panel">
        <FinanceWidget finance={state.finance} actions={actions} />
      </Panel>
    </div>
  )
}

export function ArtifactsMainView({ state, actions }) {
  const { tr } = useI18n()
  const list = state.artifacts || []
  return (
    <div className="wb-builtin-main">
      <div className="wb-stat-bar">
        <StatPill label={tr('生成产物', 'Artifacts')} value={list.length} />
      </div>
      <Panel title={tr('产物', 'Artifacts')} icon="file" chip={tr(`${list.length} 文件`, `${list.length} files`)} className="wb-main-panel">
        <ArtifactsWidget artifacts={list} profiles={state.profiles} actions={actions} />
      </Panel>
    </div>
  )
}

export function UsageMainView({ state }) {
  const { tr } = useI18n()
  const today = Number(state.usage?.todayUsd || 0)
  const total = Number(state.usage?.totalUsd || 0)
  return (
    <div className="wb-builtin-main">
      <div className="wb-stat-bar">
        <StatPill label={tr('今日花费', 'Today')} value={`$${today.toFixed(3)}`} />
        <StatPill label={tr('累计花费', 'Total')} value={`$${total.toFixed(3)}`} />
      </div>
      <Panel title={tr('Token 用量', 'Token Usage')} icon="usage" chip={`$${today.toFixed(3)}`} className="wb-main-panel">
        <UsageMiniWidget usage={state.usage} hasKey={state.settings.hasDeepseekKey} profiles={state.profiles} />
      </Panel>
    </div>
  )
}

export function TelemetryMainView() {
  return (
    <div className="wb-builtin-main">
      <TelemetryPanel />
    </div>
  )
}

export function ScheduleMainView({ state, navigate }) {
  const { tr } = useI18n()
  const total = state.schedules.length
  const enabled = state.schedules.filter((s) => s.enabled).length
  return (
    <div className="wb-builtin-main">
      <div className="wb-stat-bar">
        <StatPill label={tr('总计划', 'Total')} value={total} />
        <StatPill label={tr('已启用', 'Active')} value={enabled} tone={enabled > 0 ? 'ok' : ''} />
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <HudButton size="xs" icon="openExternal" onClick={() => navigate?.('schedules')}>
            {tr('打开完整定时管理', 'Open Schedules Page')}
          </HudButton>
        </div>
      </div>
      <Panel
        title={tr('定时任务', 'Schedules')}
        icon="schedule"
        chip={tr(`${enabled} 启用`, `${enabled} active`)}
        className="wb-main-panel"
      >
        <ScheduleMiniWidget schedules={state.schedules} onGoSchedules={() => navigate?.('schedules')} />
      </Panel>
    </div>
  )
}

export function ActivityMainView({ state }) {
  const { tr } = useI18n()
  return (
    <div className="wb-builtin-main">
      <div className="wb-stat-bar">
        <StatPill label={tr('日志条目', 'Events')} value={(state.activity || []).length} />
      </div>
      <Panel title={tr('实时动态', 'Live Activity')} icon="activity" chip={tr('实时', 'LIVE')} className="wb-main-panel">
        <ActivityMiniWidget activity={state.activity} profiles={state.profiles} />
      </Panel>
    </div>
  )
}
