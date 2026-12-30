export const DEFAULT_SLOTS = ['telemetry', 'usage', 'activity', 'schedule', 'artifacts', 'todo']

export function getSlotLabels(tr) {
  return [
    tr('左 1', 'Left 1'),
    tr('左 2', 'Left 2'),
    tr('左 3', 'Left 3'),
    tr('右 1', 'Right 1'),
    tr('右 2', 'Right 2'),
    tr('右 3', 'Right 3'),
  ]
}

export function getSlotOptions(tr) {
  return [
    { value: 'empty', label: tr('留空（不显示）', 'Empty (hidden)'), icon: 'close' },
    { value: 'telemetry', label: tr('系统遥测', 'Telemetry'), desc: tr('实时 CPU / 内存监控', 'Live CPU / memory monitor'), icon: 'telemetry' },
    { value: 'usage', label: tr('Token 用量', 'Token Usage'), desc: tr('今日花费、预算与消耗', 'Daily spend, budget & tokens'), icon: 'usage' },
    { value: 'schedule', label: tr('定时任务', 'Schedules'), desc: tr('自动化计划与执行状态', 'Automation plans & status'), icon: 'schedule' },
    { value: 'notes', label: tr('备忘录', 'Notes'), desc: tr('灵感速记与信息卡片', 'Quick notes & memo cards'), icon: 'notes' },
    { value: 'todo', label: tr('待办清单', 'Todos'), desc: tr('任务追踪与完成勾选', 'Task tracking & checklist'), icon: 'todo' },
    { value: 'artifacts', label: tr('产物', 'Artifacts'), desc: tr('AI 创建或导出的文件资源', 'Files created or exported by AI'), icon: 'file' },
    { value: 'finance', label: tr('财务记账', 'Finance'), desc: tr('收支明细与金额统计', 'Income, expenses & totals'), icon: 'finance' },
    { value: 'activity', label: tr('实时动态', 'Live Activity'), desc: tr('智能体执行日志流', 'Agent execution event stream'), icon: 'activity' },
  ]
}

export function getToolOptions(tr) {
  return [
    { id: 'todo', label: tr('待办读写', 'Todos R/W'), icon: 'todo' },
    { id: 'notes', label: tr('备忘录读写', 'Notes R/W'), icon: 'notes' },
    { id: 'finance', label: tr('财务记账', 'Finance'), icon: 'finance' },
    { id: 'custom_apps', label: tr('微应用管理', 'Micro-Apps'), icon: 'app' },
    { id: 'fs_read', label: tr('本地文件读取', 'Read Files'), icon: 'folder' },
    { id: 'fs_write', label: tr('本地文件写入', 'Write Files'), icon: 'file' },
    { id: 'bash', label: tr('终端命令 (Bash)', 'Terminal (Bash)'), icon: 'terminal' },
    { id: 'export_desktop', label: tr('导出桌面（需审批）', 'Export Desktop (Approval)'), icon: 'approval' },
    { id: 'delegate', label: tr('调度其他分身', 'Delegate Agents'), icon: 'branch' },
  ]
}

export function getExecutionModes(tr) {
  return [
    {
      value: 'strict',
      label: tr('严格审批', 'Strict'),
      drawerLabel: tr('严格审批', 'Strict Approval'),
      desc: tr('所有本机读写与命令均需确认', 'Confirm every operation including reads, writes, and commands'),
      icon: 'approval',
      danger: false,
    },
    {
      value: 'guarded',
      label: tr('自动审批', 'Guarded'),
      drawerLabel: tr('自动审批', 'Guarded Auto'),
      desc: tr('安全项自动放行，敏感操作按规则确认', 'Safe actions run automatically; sensitive ones follow rules'),
      icon: 'spark',
      danger: false,
    },
    {
      value: 'full_auto',
      label: tr('完全放开', 'Full Auto'),
      drawerLabel: tr('完全放开', 'Full Auto'),
      desc: tr('跳过所有审批弹窗，直接自动执行已授权工具', 'Skip all prompts and automatically execute authorized tools'),
      icon: 'unlock',
      danger: true,
    },
  ]
}

export function getExecutionModeMeta(mode, tr) {
  const list = getExecutionModes(tr)
  return list.find((m) => m.value === mode) || list[1]
}

const LEGACY_AUTO_RULE_KEY = {
  '读取本地文件与目录': 'fs_read',
  '写入或修改本地文件': 'fs_write',
  '写入桌面或外部文件': 'export_desktop',
  '执行系统命令（Bash）': 'bash',
  '只读查询（待办/备忘/记账统计）': 'data_read',
  '新增待办 / 备忘 / 记账记录': 'data_write',
  '单日花费超出预算阈值': 'budget_alert',
}

export const AUTO_RULE_META = {
  fs_read: { zh: '读取本地文件与目录', en: 'Read local files & directories', icon: 'folder' },
  fs_write: { zh: '写入或修改本地文件', en: 'Write or modify local files', icon: 'file' },
  export_desktop: { zh: '写入桌面或外部文件', en: 'Write desktop or external files', icon: 'approval' },
  bash: { zh: '执行系统命令（Bash）', en: 'Run system commands (Bash)', icon: 'terminal' },
  data_read: { zh: '只读查询（待办 / 备忘 / 记账）', en: 'Read-only queries (Todos / Notes / Finance)', icon: 'activity' },
  data_write: { zh: '新增待办 / 备忘 / 记账记录', en: 'Create todos / notes / finance records', icon: 'todo' },
  budget_alert: { zh: '单日花费超出预算阈值', en: 'Daily spend exceeds budget threshold', icon: 'usage' },
}

export function resolveAutoRuleType(ruleItem) {
  const raw = typeof ruleItem === 'string' ? ruleItem : ruleItem?.type || ruleItem?.rule || ''
  return LEGACY_AUTO_RULE_KEY[raw] || raw
}

export function getAutoRuleMeta(ruleItem, tr) {
  const type = resolveAutoRuleType(ruleItem)
  const meta = AUTO_RULE_META[type]
  if (meta) {
    return {
      type,
      label: tr(meta.zh, meta.en),
      icon: meta.icon,
    }
  }
  const fallback = typeof ruleItem === 'string' ? ruleItem : ruleItem?.rule || type
  return {
    type,
    label: fallback,
    icon: 'approval',
  }
}

export const APPROVAL_ACTION_TYPE_META = {
  FILE_READ: { zh: '文件读取', en: 'File Read', icon: 'folder' },
  FILE_WRITE: { zh: '文件写入', en: 'File Write', icon: 'file' },
  FILE_DELETE: { zh: '文件删除', en: 'File Delete', icon: 'delete' },
  SHELL_EXEC: { zh: '终端命令', en: 'Shell Exec', icon: 'terminal' },
  EXPORT_DESKTOP: { zh: '导出桌面', en: 'Export Desktop', icon: 'approval' },
}

export function getApprovalTypeLabel(type, tr) {
  const meta = APPROVAL_ACTION_TYPE_META[type]
  if (!meta) return type || tr('工具调用', 'Tool Call')
  return tr(meta.zh, meta.en)
}

export const CUSTOM_APP_KIND_META = {
  counter: { zh: '计数器', en: 'Counter' },
  tracker: { zh: '追踪器', en: 'Tracker' },
  checklist: { zh: '清单', en: 'Checklist' },
  notes: { zh: '备忘板', en: 'Notes' },
  feed: { zh: '信息流', en: 'Feed' },
}

export function getCustomAppKindLabel(kind, tr) {
  const meta = CUSTOM_APP_KIND_META[kind]
  if (!meta) return kind || tr('清单', 'Checklist')
  return tr(meta.zh, meta.en)
}

export const AGENT_STATE_META = {
  idle: { zh: '待命', en: 'Idle' },
  working: { zh: '执行中', en: 'Active' },
  needs: { zh: '待审批', en: 'Needs OK' },
  stuck: { zh: '受阻', en: 'Blocked' },
}

export function getAgentStateLabel(state, tr) {
  const meta = AGENT_STATE_META[state]
  return meta ? tr(meta.zh, meta.en) : tr('待命', 'Idle')
}
