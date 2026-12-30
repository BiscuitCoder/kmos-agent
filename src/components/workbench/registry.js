import { lazy } from 'react'
import { getCustomAppKindLabel } from '../../lib/domain'

const TodoMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.TodoMainView }))
)
const NotesMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.NotesMainView }))
)
const FinanceMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.FinanceMainView }))
)
const ArtifactsMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.ArtifactsMainView }))
)
const UsageMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.UsageMainView }))
)
const TelemetryMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.TelemetryMainView }))
)
const ScheduleMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.ScheduleMainView }))
)
const ActivityMainView = lazy(() =>
  import('./BuiltinMainViews').then((m) => ({ default: m.ActivityMainView }))
)
const CustomAppMainView = lazy(() =>
  import('./CustomAppMainView').then((m) => ({ default: m.CustomAppMainView }))
)

const TodoWidget = lazy(() =>
  import('../widgets/TodoWidget').then((m) => ({ default: m.TodoWidget }))
)
const NotesWidget = lazy(() =>
  import('../widgets/NotesWidget').then((m) => ({ default: m.NotesWidget }))
)
const FinanceWidget = lazy(() =>
  import('../widgets/FinanceWidget').then((m) => ({ default: m.FinanceWidget }))
)
const ArtifactsWidget = lazy(() =>
  import('../widgets/ArtifactsWidget').then((m) => ({ default: m.ArtifactsWidget }))
)
const UsageMiniWidget = lazy(() =>
  import('../widgets/UsageMiniWidget').then((m) => ({ default: m.UsageMiniWidget }))
)
const TelemetryPanel = lazy(() =>
  import('../widgets/TelemetryWidget').then((m) => ({ default: m.TelemetryPanel }))
)
const ScheduleMiniWidget = lazy(() =>
  import('../widgets/ScheduleMiniWidget').then((m) => ({ default: m.ScheduleMiniWidget }))
)
const ActivityMiniWidget = lazy(() =>
  import('../widgets/ActivityMiniWidget').then((m) => ({ default: m.ActivityMiniWidget }))
)
const CustomAppWidget = lazy(() =>
  import('../widgets/CustomAppWidget').then((m) => ({ default: m.CustomAppWidget }))
)

export const BUILTIN_WORKBENCHES = [
  {
    id: 'todo',
    icon: 'todo',
    category: 'builtin',
    getTitle: (tr) => tr('待办清单', 'Todos'),
    getDesc: (tr) => tr('任务追踪与完成勾选', 'Task tracking & checklist'),
    getChip: (state, tr) => {
      const open = (state.todos || []).filter((t) => !t.done).length
      return { text: tr(`${open} 待办`, `${open} open`), warn: open > 0 }
    },
    MainView: TodoMainView,
    WidgetView: TodoWidget,
  },
  {
    id: 'notes',
    icon: 'notes',
    category: 'builtin',
    getTitle: (tr) => tr('备忘录', 'Notes'),
    getDesc: (tr) => tr('灵感速记与信息卡片', 'Quick notes & memo cards'),
    getChip: (state, tr) => {
      const count = (state.notes || []).length
      return { text: tr(`${count} 条`, `${count} notes`), warn: false }
    },
    MainView: NotesMainView,
    WidgetView: NotesWidget,
  },
  {
    id: 'finance',
    icon: 'finance',
    category: 'builtin',
    getTitle: (tr) => tr('财务记账', 'Finance'),
    getDesc: (tr) => tr('收支明细与金额统计', 'Income, expenses & totals'),
    getChip: (state) => {
      const exp = (state.finance || [])
        .filter((f) => f.kind === 'expense')
        .reduce((s, f) => s + Number(f.amount || 0), 0)
      return { text: `¥${exp.toFixed(0)}`, warn: false }
    },
    MainView: FinanceMainView,
    WidgetView: FinanceWidget,
  },
  {
    id: 'artifacts',
    icon: 'file',
    category: 'builtin',
    getTitle: (tr) => tr('产物', 'Artifacts'),
    getDesc: (tr) => tr('AI 创建或导出的文件资源', 'Files created or exported by AI'),
    getChip: (state, tr) => {
      const count = (state.artifacts || []).length
      return { text: tr(`${count} 文件`, `${count} files`), warn: false }
    },
    MainView: ArtifactsMainView,
    WidgetView: ArtifactsWidget,
  },
  {
    id: 'usage',
    icon: 'usage',
    category: 'builtin',
    getTitle: (tr) => tr('Token 用量', 'Token Usage'),
    getDesc: (tr) => tr('今日花费、预算与消耗', 'Daily spend, budget & tokens'),
    getChip: (state) => {
      const today = Number(state.usage?.todayUsd || 0)
      return { text: `$${today.toFixed(3)}`, warn: false }
    },
    MainView: UsageMainView,
    WidgetView: UsageMiniWidget,
  },
  {
    id: 'telemetry',
    icon: 'telemetry',
    category: 'builtin',
    getTitle: (tr) => tr('系统遥测', 'Telemetry'),
    getDesc: (tr) => tr('实时 CPU / 内存监控', 'Live CPU / memory monitor'),
    getChip: (_state, tr) => ({ text: tr('实时', 'LIVE'), warn: false }),
    MainView: TelemetryMainView,
    WidgetView: TelemetryPanel,
  },
  {
    id: 'schedule',
    icon: 'schedule',
    category: 'builtin',
    getTitle: (tr) => tr('定时任务', 'Schedules'),
    getDesc: (tr) => tr('自动化计划与执行状态', 'Automation plans & status'),
    getChip: (state, tr) => {
      const count = (state.schedules || []).filter((s) => s.enabled).length
      return { text: tr(`${count} 启用`, `${count} active`), warn: false }
    },
    MainView: ScheduleMainView,
    WidgetView: ScheduleMiniWidget,
  },
  {
    id: 'activity',
    icon: 'activity',
    category: 'builtin',
    getTitle: (tr) => tr('实时动态', 'Live Activity'),
    getDesc: (tr) => tr('智能体执行日志流', 'Agent execution event stream'),
    getChip: (_state, tr) => ({ text: tr('实时', 'LIVE'), warn: false }),
    MainView: ActivityMainView,
    WidgetView: ActivityMiniWidget,
  },
]

export function resolveWorkbench(workbenchId, state, tr) {
  if (typeof workbenchId === 'string' && workbenchId.startsWith('custom:')) {
    const appId = workbenchId.slice('custom:'.length)
    const summaryApp = (state.allCustomApps || []).find((a) => a.id === appId) || null
    const detailApp = state.customAppDetails?.[appId] || null
    const app = detailApp || summaryApp
    const kind = app?.kind || 'checklist'
    const itemCount = detailApp ? detailApp.items.length : app?.itemCount ?? app?.items?.length ?? 0
    return {
      id: workbenchId,
      isCustom: true,
      appId,
      title: app ? app.name : tr('自定义微应用', 'Custom Micro-App'),
      desc: app?.schema?.description || tr('自定义工作台微应用', 'Custom workbench micro-app'),
      icon: app ? app.icon : 'app',
      kind,
      kindLabel: getCustomAppKindLabel(kind, tr),
      chip: tr(`${itemCount} 条`, `${itemCount} items`),
      chipWarn: false,
      itemCount,
      customApp: summaryApp,
      customAppDetail: detailApp,
      MainView: CustomAppMainView,
      WidgetView: CustomAppWidget,
    }
  }

  const builtin = BUILTIN_WORKBENCHES.find((item) => item.id === workbenchId) || BUILTIN_WORKBENCHES[0]
  const chipMeta = builtin.getChip(state, tr)
  return {
    id: builtin.id,
    isCustom: false,
    appId: null,
    title: builtin.getTitle(tr),
    desc: builtin.getDesc(tr),
    icon: builtin.icon,
    kind: builtin.id,
    kindLabel: tr('内置', 'Built-in'),
    chip: chipMeta.text,
    chipWarn: chipMeta.warn,
    itemCount: null,
    customApp: null,
    customAppDetail: null,
    MainView: builtin.MainView,
    WidgetView: builtin.WidgetView,
  }
}
