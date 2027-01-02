import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export interface AvailableModel {
  id: string
  name?: string
  ownedBy?: string
  contextWindow?: number
  reasoning?: boolean
}

export type ExecutionMode = 'strict' | 'guarded' | 'full_auto'
export type LanguageSetting = 'system' | 'zh' | 'en'
export type AutoRuleType =
  | 'fs_read'
  | 'fs_write'
  | 'export_desktop'
  | 'bash'
  | 'data_read'
  | 'data_write'
  | 'budget_alert'
  | (string & {})

export interface AutoRule {
  type: AutoRuleType
  rule: string
  mode: 'auto' | 'ask'
}

const LEGACY_RULE_TYPE_MAP: Record<string, AutoRuleType> = {
  '读取本地文件与目录': 'fs_read',
  '写入或修改本地文件': 'fs_write',
  '写入桌面或外部文件': 'export_desktop',
  '执行系统命令（Bash）': 'bash',
  '只读查询（待办/备忘/记账统计）': 'data_read',
  '新增待办 / 备忘 / 记账记录': 'data_write',
  '单日花费超出预算阈值': 'budget_alert',
}

export function normalizeRuleType(ruleOrType: string): AutoRuleType {
  const key = String(ruleOrType || '').trim()
  if (!key) return key
  return LEGACY_RULE_TYPE_MAP[key] || key
}

export interface Settings {
  brandName: string
  assistantName: string
  userTitle: string
  language: LanguageSetting
  activeSkin: string
  activeProfileId: string
  executionMode: ExecutionMode
  deepseekApiKey: string
  deepseekBaseUrl: string
  deepseekModel: string
  availableModels: AvailableModel[]
  visionApiKey: string
  visionBaseUrl: string
  visionModel: string
  minimaxApiKey: string
  voiceId: string
  voiceSpeed: number
  dailyBudgetUsd: number
  onboarded: boolean
  autoRules: AutoRule[]
}

export interface Profile {
  id: string
  name: string
  icon: string
  skin: string
  description: string
  persona: string
  model: string
  memory: string
  tools: string[]
  slots: string[]
  created_at: number
}

export interface TodoItem {
  id: string
  profile_id: string
  title: string
  done: number
  priority: 'low' | 'normal' | 'high'
  due: string
  created_at: number
}

export interface NoteItem {
  id: string
  profile_id: string
  title: string
  content: string
  tags: string[]
  updated_at: number
}

export interface FinanceItem {
  id: string
  profile_id: string
  kind: 'expense' | 'income'
  amount: number
  category: string
  note: string
  created_at: number
}

export interface CustomAppItem {
  id: string
  label: string
  done?: boolean
  value?: number
  target?: number
  unit?: string
  note?: string
  tag?: string
  url?: string
  ts?: number
}

export interface CustomApp {
  id: string
  profile_id: string
  name: string
  icon: string
  kind: 'checklist' | 'counter' | 'tracker' | 'notes' | 'feed' | 'table'
  unit: string
  schema: Record<string, unknown>
  items: CustomAppItem[]
  created_at: number
}

export interface CustomAppSummary extends CustomApp {
  itemCount: number
  truncated?: boolean
}

export interface ArtifactItem {
  id: string
  agent_id: string
  name: string
  path: string
  kind: string
  size_bytes: number
  preview: string
  created_at: number
}

export const DEFAULT_COMMAND_SLOTS = ['telemetry', 'usage', 'activity', 'schedule', 'artifacts', 'todo']
const PREV_COMMAND_SLOTS = ['telemetry', 'usage', 'schedule', 'notes', 'todo', 'artifacts']
const LEGACY_COMMAND_SLOTS = ['telemetry', 'schedule', 'todo', 'finance', 'notes', 'activity']

export interface ApprovalRecord {
  id: string
  agent_id: string
  type: string
  risk: 'LOW' | 'MEDIUM' | 'HIGH'
  title: string
  sub: string
  body: Record<string, unknown>
  why: string
  rule: string
  status: 'pending' | 'approved' | 'denied'
  created_at: number
}

export interface ScheduleItem {
  id: string
  profile_id: string
  name: string
  agent_id: string
  cron: string
  cadence: string
  prompt: string
  enabled: number
  last_status: string
  last_run: string
}

export interface ActivityLog {
  id: number
  agent_id: string
  level: 'info' | 'warn' | 'alert'
  message: string
  created_at: number
}

export interface UsageSummary {
  todayUsd: number
  totalUsd: number
  tokensIn: number
  tokensOut: number
  dailyBudgetUsd: number
  byAgent: Array<{ agent_id: string; tokens_in: number; tokens_out: number; cost_usd: number; calls: number }>
  daily: Array<{ day: string; cost_usd: number }>
}

export const ALL_PROFILE_TOOLS = [
  'todo',
  'notes',
  'finance',
  'custom_apps',
  'fs_read',
  'fs_write',
  'bash',
  'export_desktop',
  'delegate',
]

export const DEFAULT_SETTINGS: Settings = {
  brandName: 'KMOS',
  assistantName: 'KMOS',
  userTitle: 'Boss',
  language: 'system',
  activeSkin: 'arc-cyan',
  activeProfileId: 'command',
  executionMode: 'guarded',
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
  deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
  deepseekModel: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
  availableModels: [],
  visionApiKey: process.env.VISION_API_KEY || '',
  visionBaseUrl: process.env.VISION_BASE_URL || '',
  visionModel: process.env.VISION_MODEL || '',
  minimaxApiKey: process.env.MINIMAX_API_KEY || '',
  voiceId: 'male-qn-jingying',
  voiceSpeed: 1.08,
  dailyBudgetUsd: 5,
  onboarded: false,
  autoRules: [
    { type: 'fs_read', rule: 'fs_read', mode: 'auto' },
    { type: 'fs_write', rule: 'fs_write', mode: 'ask' },
    { type: 'export_desktop', rule: 'export_desktop', mode: 'ask' },
    { type: 'bash', rule: 'bash', mode: 'ask' },
    { type: 'data_read', rule: 'data_read', mode: 'auto' },
    { type: 'data_write', rule: 'data_write', mode: 'auto' },
    { type: 'budget_alert', rule: 'budget_alert', mode: 'ask' },
  ],
}

const LEGACY_ICON_MAP: Record<string, string> = {
  '◎': 'command',
  '✦': 'life',
  '⬢': 'work',
  '◈': 'finance',
  '💧': 'water',
  '⚡': 'fitness',
  '⬡': 'app',
  '📚': 'book',
  '🏃': 'fitness',
  '☕': 'coffee',
  '🎯': 'target',
}

export function normalizeIconKey(icon: string | undefined, fallback = 'app'): string {
  if (!icon) return fallback
  const trimmed = icon.trim()
  if (LEGACY_ICON_MAP[trimmed]) return LEGACY_ICON_MAP[trimmed]
  if (/^[a-z0-9-]+$/i.test(trimmed)) return trimmed.toLowerCase()
  return fallback
}

export class WorkbenchDB {
  readonly db: Database
  readonly dataDir: string

  constructor(customDataDir?: string) {
    this.dataDir = customDataDir || process.env.AEGIS_DATA_DIR || join(homedir(), '.aegis')
    mkdirSync(this.dataDir, { recursive: true })
    this.db = new Database(join(this.dataDir, 'data.sqlite'))
    this.db.exec('PRAGMA journal_mode = WAL;')
    this.migrate()
    this.seedIfEmpty()
    this.normalizeLegacyRecords()
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'command',
        description TEXT NOT NULL DEFAULT '',
        persona TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT 'deepseek-chat',
        memory TEXT NOT NULL DEFAULT '',
        tools_json TEXT NOT NULL DEFAULT '["todo","notes","finance","custom_apps"]',
        slots_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS todos (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        title TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0,
        priority TEXT NOT NULL DEFAULT 'normal',
        due TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        amount REAL NOT NULL,
        category TEXT NOT NULL DEFAULT '日常',
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS custom_apps (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'app',
        kind TEXT NOT NULL DEFAULT 'checklist',
        unit TEXT NOT NULL DEFAULT '',
        schema_json TEXT NOT NULL DEFAULT '{}',
        items_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS approvals (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        type TEXT NOT NULL,
        risk TEXT NOT NULL,
        title TEXT NOT NULL,
        sub TEXT NOT NULL DEFAULT '',
        body_json TEXT NOT NULL DEFAULT '{}',
        why TEXT NOT NULL DEFAULT '',
        rule TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS schedules (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        name TEXT NOT NULL,
        agent_id TEXT NOT NULL,
        cron TEXT NOT NULL,
        cadence TEXT NOT NULL,
        prompt TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        last_status TEXT NOT NULL DEFAULT 'OK',
        last_run TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS usage_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        agent_id TEXT NOT NULL,
        model TEXT NOT NULL,
        tokens_in INTEGER NOT NULL DEFAULT 0,
        tokens_out INTEGER NOT NULL DEFAULT 0,
        cost_usd REAL NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        agent_id TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT 'info',
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS artifacts (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        name TEXT NOT NULL,
        path TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'file',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        preview TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
    `)

    // Safe column upgrade for existing DBs
    const cols = this.db.query("PRAGMA table_info('profiles')").all() as Array<{ name: string }>
    if (!cols.some((c) => c.name === 'tools_json')) {
      this.db.exec(`ALTER TABLE profiles ADD COLUMN tools_json TEXT NOT NULL DEFAULT '["todo","notes","finance","custom_apps"]';`)
      this.db.prepare(`UPDATE profiles SET tools_json=? WHERE id='command'`).run(JSON.stringify(ALL_PROFILE_TOOLS))
    }
    if (!cols.some((c) => c.name === 'skin')) {
      this.db.exec(`ALTER TABLE profiles ADD COLUMN skin TEXT NOT NULL DEFAULT '';`)
    }
  }

  private normalizeLegacyRecords() {
    const defaultSkins: Record<string, string> = {
      command: 'arc-cyan',
      life: 'ice-mono',
      work: 'deep-blue',
      finance: 'ember-ops',
    }
    const profs = this.db.query('SELECT id, icon, skin FROM profiles').all() as Array<{ id: string; icon: string; skin: string }>
    const upProf = this.db.prepare('UPDATE profiles SET icon=?, skin=? WHERE id=?')
    for (const p of profs) {
      const clean = normalizeIconKey(p.icon, p.id === 'command' ? 'command' : 'agent')
      const nextSkin = p.skin || defaultSkins[p.id] || 'arc-cyan'
      if (clean !== p.icon || nextSkin !== p.skin) upProf.run(clean, nextSkin, p.id)
    }

    const apps = this.db.query('SELECT id, icon, items_json FROM custom_apps').all() as Array<{ id: string; icon: string; items_json: string }>
    const upApp = this.db.prepare('UPDATE custom_apps SET icon=?, items_json=? WHERE id=?')
    for (const a of apps) {
      const cleanIcon = normalizeIconKey(a.icon, 'app')
      let itemsJson = a.items_json
      if (a.id === 'app-water') {
        try {
          const parsed = JSON.parse(a.items_json) as CustomAppItem[]
          const next = parsed.map((it) =>
            it.id === 'w1' ? { ...it, unit: '杯' } : it.id === 'w2' ? { ...it, unit: '分钟' } : it
          )
          itemsJson = JSON.stringify(next)
        } catch {
          // ignore
        }
      }
      if (cleanIcon !== a.icon || itemsJson !== a.items_json) {
        upApp.run(cleanIcon, itemsJson, a.id)
      }
    }

    // Update starter welcome note/todo if unchanged
    this.db.prepare(`UPDATE todos SET title='配置大模型与 MiniMax 语音 API Key 开启完整 Pi 智能与语音' WHERE title LIKE '%免 Key%' OR title LIKE '%可选%' OR title LIKE '%配置 DeepSeek%'`).run()
    this.db.prepare(`UPDATE todos SET title='试试在总控台发送指令：“记一笔咖啡 28 元”' WHERE title LIKE '%按住空格试试语音%'`).run()
    this.db.prepare(`UPDATE notes SET content='总览页固定为总控中枢；在问候语上方可随时切换对话分身（Profile），在「智能体」页可编辑每个分身的灵魂、记忆与工具权限。' WHERE title='欢迎使用全息 AI 指挥舱'`).run()

    // Idempotent v2 migration: grant local file/shell tools to existing default profiles once
    const migrated = this.db.query(`SELECT value FROM settings WHERE key='migrated_v2_local_tools'`).get() as { value: string } | null
    if (!migrated) {
      const additions: Record<string, string[]> = {
        command: ['fs_read', 'fs_write', 'bash', 'export_desktop'],
        work: ['fs_read', 'fs_write'],
        life: ['fs_read', 'fs_write'],
      }
      const rows = this.db.query('SELECT id, tools_json FROM profiles').all() as Array<{ id: string; tools_json: string }>
      const updateTools = this.db.prepare('UPDATE profiles SET tools_json=? WHERE id=?')
      for (const row of rows) {
        const extra = additions[row.id]
        if (!extra) continue
        try {
          const parsed = JSON.parse(row.tools_json || '[]')
          const list = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
          const next = [...new Set([...list, ...extra])]
          if (next.length !== list.length) {
            updateTools.run(JSON.stringify(next), row.id)
          }
        } catch {
          updateTools.run(JSON.stringify(extra), row.id)
        }
      }
      this.db
        .prepare(`INSERT INTO settings (key, value) VALUES ('migrated_v2_local_tools', 'true') ON CONFLICT(key) DO UPDATE SET value = 'true'`)
        .run()
    }

    // Idempotent v3 migration: upgrade old default command overview slots to Telemetry / Usage / Schedule / Notes / Todo / Artifacts
    const migratedSlots = this.db.query(`SELECT value FROM settings WHERE key='migrated_v3_overview_slots'`).get() as { value: string } | null
    if (!migratedSlots) {
      const cmdRow = this.db.query(`SELECT slots_json FROM profiles WHERE id='command'`).get() as { slots_json: string } | null
      if (cmdRow) {
        try {
          const parsed = JSON.parse(cmdRow.slots_json || '[]')
          const isOldDefault =
            Array.isArray(parsed) &&
            (parsed.length < 6 || JSON.stringify(parsed) === JSON.stringify(LEGACY_COMMAND_SLOTS))
          if (isOldDefault) {
            this.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(DEFAULT_COMMAND_SLOTS))
          }
        } catch {
          this.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(DEFAULT_COMMAND_SLOTS))
        }
      }
      this.db
        .prepare(`INSERT INTO settings (key, value) VALUES ('migrated_v3_overview_slots', 'true') ON CONFLICT(key) DO UPDATE SET value = 'true'`)
        .run()
    }

    // Idempotent v4 migration: ensure existing DBs whose command slots don't yet include usage + artifacts upgrade once
    const migratedSlotsV4 = this.db.query(`SELECT value FROM settings WHERE key='migrated_v4_default_slots'`).get() as { value: string } | null
    if (!migratedSlotsV4) {
      const cmdRow = this.db.query(`SELECT slots_json FROM profiles WHERE id='command'`).get() as { slots_json: string } | null
      if (cmdRow) {
        try {
          const parsed = JSON.parse(cmdRow.slots_json || '[]')
          const hasBoth = Array.isArray(parsed) && parsed.includes('usage') && parsed.includes('artifacts')
          if (!hasBoth) {
            this.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(DEFAULT_COMMAND_SLOTS))
          }
        } catch {
          this.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(DEFAULT_COMMAND_SLOTS))
        }
      }
      this.db
        .prepare(`INSERT INTO settings (key, value) VALUES ('migrated_v4_default_slots', 'true') ON CONFLICT(key) DO UPDATE SET value = 'true'`)
        .run()
    }

    // Idempotent v5 migration: update default overview slots to telemetry/usage/activity | schedule/artifacts/todo
    const migratedSlotsV5 = this.db.query(`SELECT value FROM settings WHERE key='migrated_v5_default_slots'`).get() as { value: string } | null
    if (!migratedSlotsV5) {
      const cmdRow = this.db.query(`SELECT slots_json FROM profiles WHERE id='command'`).get() as { slots_json: string } | null
      if (cmdRow) {
        try {
          const parsed = JSON.parse(cmdRow.slots_json || '[]')
          const serialized = JSON.stringify(parsed)
          const shouldUpgrade =
            !Array.isArray(parsed) ||
            serialized === JSON.stringify(PREV_COMMAND_SLOTS) ||
            serialized === JSON.stringify(LEGACY_COMMAND_SLOTS) ||
            !(parsed.includes('usage') && parsed.includes('artifacts'))
          if (shouldUpgrade) {
            this.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(DEFAULT_COMMAND_SLOTS))
          }
        } catch {
          this.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(DEFAULT_COMMAND_SLOTS))
        }
      }
      this.db
        .prepare(`INSERT INTO settings (key, value) VALUES ('migrated_v5_default_slots', 'true') ON CONFLICT(key) DO UPDATE SET value = 'true'`)
        .run()
    }
  }

  private seedIfEmpty() {
    const profileCount = (this.db.query('SELECT COUNT(*) as c FROM profiles').get() as { c: number }).c
    if (profileCount > 0) return

    const now = Date.now()
    const profiles: Array<Omit<Profile, 'created_at'>> = [
      {
        id: 'command',
        name: '总控核心',
        icon: 'command',
        skin: 'arc-cyan',
        description: '主调度中枢 · 统一编排所有分身、工具与全局任务',
        persona: '你是优雅、克制、反应敏锐的全息桌面 AI 总控管家，带一点冷峻幽默。先给结论再简洁展开，善于把复杂指令拆解并委派给各专业分身 Profile 执行。',
        model: 'deepseek-chat',
        memory: '用户偏爱极简精密的全息科幻副屏风格，把待办、记账、备忘录和系统监控统一在固定总控面板中。',
        tools: [...ALL_PROFILE_TOOLS],
        slots: [...DEFAULT_COMMAND_SLOTS],
      },
      {
        id: 'life',
        name: '个人生活',
        icon: 'life',
        skin: 'ice-mono',
        description: '日常习惯打卡、健康作息、灵感速记与生活待办',
        persona: '你是温暖细致的生活分身管家，专注于帮用户管理健康打卡、日常作息、采买清单与个人灵感。',
        model: 'deepseek-chat',
        memory: '每日饮水目标 8 杯，晚间运动 30 分钟。',
        tools: ['todo', 'notes', 'custom_apps', 'fs_read', 'fs_write'],
        slots: ['todo', 'notes', 'custom:app-water', 'telemetry', 'finance', 'activity'],
      },
      {
        id: 'work',
        name: '高效工作',
        icon: 'work',
        skin: 'deep-blue',
        description: '项目推进、会议纪要、周报撰写与优先级追踪',
        persona: '你是干练精准的工作分身助理，擅长拆解任务、提炼会议要点、生成结构化周报并守护截止时间。',
        model: 'deepseek-chat',
        memory: '优先关注标记为高优先级的截止事项与本周交付目标。',
        tools: ['todo', 'notes', 'custom_apps', 'fs_read', 'fs_write', 'export_desktop'],
        slots: ['todo', 'notes', 'schedule', 'telemetry', 'activity', 'finance'],
      },
      {
        id: 'finance',
        name: '财务管家',
        icon: 'finance',
        skin: 'ember-ops',
        description: '收支记账、消费分类分析与预算预警监控',
        persona: '你是严谨理性的私人财务分身，负责记录收支明细、汇总分类占比，并在消费接近预算上限时温和提醒。',
        model: 'deepseek-chat',
        memory: '月度日常消费预算目标 3000 元，重点关注餐饮与软件订阅支出。',
        tools: ['finance', 'notes', 'custom_apps', 'fs_read'],
        slots: ['finance', 'notes', 'todo', 'telemetry', 'schedule', 'activity'],
      },
    ]

    const insertProfile = this.db.prepare(
      `INSERT INTO profiles (id, name, icon, skin, description, persona, model, memory, tools_json, slots_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    for (const p of profiles) {
      insertProfile.run(
        p.id,
        p.name,
        p.icon,
        p.skin,
        p.description,
        p.persona,
        p.model,
        p.memory,
        JSON.stringify(p.tools),
        JSON.stringify(p.slots),
        now
      )
    }

    this.addTodo({ profile_id: 'command', title: '配置大模型与 MiniMax 语音 API Key 开启完整 Pi 智能与语音', priority: 'high', due: '今天' })
    this.addTodo({ profile_id: 'command', title: '试试在总控台发送指令：“记一笔咖啡 28 元”', priority: 'normal', due: '今天' })
    this.addTodo({ profile_id: 'work', title: '整理本周产品推进周报', priority: 'high', due: '周五 17:00' })
    this.addTodo({ profile_id: 'life', title: '晚间慢跑 30 分钟', priority: 'normal', due: '今天' })

    this.addNote({
      profile_id: 'command',
      title: '欢迎使用全息 AI 指挥舱',
      content: '总览页固定为总控中枢；在问候语上方可随时切换对话分身（Profile），在「智能体」页可编辑每个分身的灵魂、记忆与工具权限。',
      tags: ['指南'],
    })
    this.addNote({
      profile_id: 'work',
      title: '下个版本路线',
      content: '扩展更多官方与社区皮肤包（战术琥珀 / 冰核银 / 舰桥蓝），支持更多 Pi 工具插件。',
      tags: ['路线', '灵感'],
    })

    this.addFinance({ profile_id: 'command', kind: 'expense', amount: 28, category: '餐饮', note: '冰美式咖啡' })
    this.addFinance({ profile_id: 'command', kind: 'expense', amount: 46, category: '餐饮', note: '工作午餐' })
    this.addFinance({ profile_id: 'finance', kind: 'income', amount: 8800, category: '收入', note: '项目结款' })
    this.addFinance({ profile_id: 'finance', kind: 'expense', amount: 129, category: '订阅', note: '云服务与软件会员' })

    this.db.prepare(
      `INSERT INTO custom_apps (id, profile_id, name, icon, kind, unit, schema_json, items_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'app-water',
      'life',
      '健康打卡',
      'water',
      'counter',
      '杯',
      JSON.stringify({ description: '日常饮水与运动追踪' }),
      JSON.stringify([
        { id: 'w1', label: '今日喝水', value: 4, target: 8, unit: '杯' },
        { id: 'w2', label: '运动分钟', value: 15, target: 30, unit: '分钟' },
      ]),
      now
    )

    this.db.prepare(
      `INSERT INTO approvals (id, agent_id, type, risk, title, sub, body_json, why, rule, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(
      'ap-demo-1',
      'work',
      'FILE_WRITE',
      'LOW',
      '在桌面生成今日简报 Markdown',
      '示例审批项 · 确认或拒绝以测试安全网关',
      JSON.stringify({ path: '~/Desktop/daily-brief.md', preview: '# 今日简报\n- 待办 2 项\n- 今日支出 ¥74.00' }),
      '涉及写入桌面文件，根据安全策略需要您确认授权后执行。',
      '写入桌面或外部文件',
      now
    )

    const insertSched = this.db.prepare(
      `INSERT INTO schedules (id, profile_id, name, agent_id, cron, cadence, prompt, enabled, last_status, last_run)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    insertSched.run('sch-1', 'command', '早间简报汇总', 'command', '0 8 * * *', '每天 08:00', '汇总今日待办、预算状态与提醒。', 1, 'OK', '今天 08:00')
    insertSched.run('sch-2', 'finance', '晚间记账复盘', 'finance', '0 21 * * *', '每天 21:00', '统计今日支出并检查是否接近预算上限。', 1, 'OK', '昨天 21:00')
    insertSched.run('sch-3', 'work', '周报草稿提醒', 'work', '0 17 * * 5', '每周五 17:00', '根据本周完成的待办和备忘生成周报草稿。', 1, 'OK', '上周五 17:00')

    this.addActivity('command', 'info', '全息指挥舱主控核心已就绪，分身 Profile 架构已挂载。')
    this.addActivity('life', 'info', '个人生活分身就绪，独立记忆与健康打卡微应用已关联。')
    this.addActivity('work', 'warn', '有 1 项桌面写入操作正在等待您的授权。')
    this.addActivity('finance', 'info', '财务分身已连接本地 SQLite 账本。')

    this.addUsage('command', 'deepseek-chat', 1240, 380, 0.0021)
    this.addUsage('work', 'deepseek-chat', 860, 520, 0.0018)
  }

  getSettings(): Settings {
    const rows = this.db.query('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>
    const out: Record<string, unknown> = { ...DEFAULT_SETTINGS }
    for (const row of rows) {
      try {
        out[row.key] = JSON.parse(row.value)
      } catch {
        out[row.key] = row.value
      }
    }
    // Onboarding also saved the assistant name as the brand.
    if (out.brandName === 'A.E.G.I.S.' || out.brandName === 'AEGIS') out.brandName = DEFAULT_SETTINGS.brandName
    if (out.assistantName === 'AEGIS') out.assistantName = DEFAULT_SETTINGS.assistantName
    if (out.executionMode !== 'strict' && out.executionMode !== 'guarded' && out.executionMode !== 'full_auto') {
      out.executionMode = 'guarded'
    }
    if (out.language !== 'system' && out.language !== 'zh' && out.language !== 'en') {
      out.language = 'system'
    }
    const parsedSpeed = Number(out.voiceSpeed)
    out.voiceSpeed = Number.isFinite(parsedSpeed) ? Math.min(2, Math.max(0.5, parsedSpeed)) : DEFAULT_SETTINGS.voiceSpeed
    const rawRules = Array.isArray(out.autoRules)
      ? (out.autoRules as Array<{ type?: string; rule?: string; mode?: 'auto' | 'ask' }>).filter(
          (r) => r && (typeof r.type === 'string' || typeof r.rule === 'string')
        )
      : []
    const existingByType = new Map<string, AutoRule>()
    const mergedRules: AutoRule[] = []
    for (const r of rawRules) {
      const ruleType = normalizeRuleType(r.type || r.rule || '')
      if (!ruleType || existingByType.has(ruleType)) continue
      const normalized: AutoRule = {
        type: ruleType,
        rule: r.rule && !LEGACY_RULE_TYPE_MAP[r.rule] ? r.rule : ruleType,
        mode: r.mode === 'auto' ? 'auto' : 'ask',
      }
      existingByType.set(ruleType, normalized)
      mergedRules.push(normalized)
    }
    for (const defRule of DEFAULT_SETTINGS.autoRules) {
      if (!existingByType.has(defRule.type)) {
        mergedRules.push({ ...defRule })
      }
    }
    out.autoRules = mergedRules
    if (!out.deepseekApiKey && process.env.DEEPSEEK_API_KEY) {
      out.deepseekApiKey = process.env.DEEPSEEK_API_KEY
    }
    if (!out.minimaxApiKey && process.env.MINIMAX_API_KEY) {
      out.minimaxApiKey = process.env.MINIMAX_API_KEY
    }
    return out as unknown as Settings
  }

  updateSettings(patch: Partial<Settings>): Settings {
    const upsert = this.db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue
      if (k === 'voiceSpeed') {
        const n = Number(v)
        if (!Number.isFinite(n)) continue
        upsert.run(k, JSON.stringify(Math.min(2, Math.max(0.5, n))))
        continue
      }
      upsert.run(k, JSON.stringify(v))
    }
    return this.getSettings()
  }

  listProfiles(): Profile[] {
    const rows = this.db.query('SELECT * FROM profiles ORDER BY created_at ASC').all() as Array<any>
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      icon: normalizeIconKey(r.icon, r.id === 'command' ? 'command' : 'agent'),
      skin: r.skin || 'arc-cyan',
      description: r.description,
      persona: r.persona,
      model: r.model,
      memory: r.memory,
      tools: JSON.parse(r.tools_json || '["todo","notes","finance","custom_apps"]'),
      slots: JSON.parse(r.slots_json || '[]'),
      created_at: r.created_at,
    }))
  }

  getProfile(id: string): Profile | null {
    return this.listProfiles().find((p) => p.id === id) || null
  }

  createProfile(input: {
    id?: string
    name: string
    icon?: string
    skin?: string
    description?: string
    persona?: string
    model?: string
    memory?: string
    tools?: string[]
    slots?: string[]
  }): Profile {
    const id = (input.id || `p-${randomUUID().slice(0, 8)}`).toLowerCase().replace(/[^a-z0-9-_]/g, '')
    const now = Date.now()
    const slots = input.slots?.length ? input.slots : ['todo', 'notes', 'finance', 'telemetry', 'schedule', 'activity']
    const tools = input.tools?.length ? input.tools : ['todo', 'notes', 'finance', 'custom_apps', 'fs_read', 'fs_write']
    this.db.prepare(
      `INSERT INTO profiles (id, name, icon, skin, description, persona, model, memory, tools_json, slots_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.name.trim(),
      normalizeIconKey(input.icon, 'agent'),
      input.skin || 'arc-cyan',
      input.description || '自定义分身 Profile',
      input.persona || '你是贴心高效的全息桌面分身助理，用简洁精准的中文协助用户完成本领域事务。',
      input.model || 'deepseek-chat',
      input.memory || '',
      JSON.stringify(tools),
      JSON.stringify(slots),
      now
    )
    return this.getProfile(id)!
  }

  updateProfile(id: string, patch: Partial<Omit<Profile, 'id' | 'created_at'>>): Profile | null {
    const cur = this.getProfile(id)
    if (!cur) return null
    const next = { ...cur, ...patch }
    this.db.prepare(
      `UPDATE profiles SET name=?, icon=?, skin=?, description=?, persona=?, model=?, memory=?, tools_json=?, slots_json=? WHERE id=?`
    ).run(
      next.name,
      normalizeIconKey(next.icon, id === 'command' ? 'command' : 'agent'),
      next.skin || 'arc-cyan',
      next.description,
      next.persona,
      next.model,
      next.memory,
      JSON.stringify(next.tools || ['todo', 'notes', 'finance', 'custom_apps']),
      JSON.stringify(next.slots || []),
      id
    )
    return this.getProfile(id)
  }

  deleteProfile(id: string): boolean {
    if (id === 'command') return false
    const res = this.db.prepare('DELETE FROM profiles WHERE id=?').run(id)
    if (res.changes > 0 && this.getSettings().activeProfileId === id) {
      this.updateSettings({ activeProfileId: 'command' })
    }
    return res.changes > 0
  }

  listTodos(profileId?: string): TodoItem[] {
    if (profileId && profileId !== 'command') {
      return this.db.query('SELECT * FROM todos WHERE profile_id=? ORDER BY done ASC, created_at DESC').all(profileId) as TodoItem[]
    }
    return this.db.query('SELECT * FROM todos ORDER BY done ASC, created_at DESC').all() as TodoItem[]
  }

  addTodo(input: { profile_id: string; title: string; priority?: 'low' | 'normal' | 'high'; due?: string }): TodoItem {
    const id = `td-${randomUUID().slice(0, 8)}`
    const now = Date.now()
    this.db.prepare(
      'INSERT INTO todos (id, profile_id, title, done, priority, due, created_at) VALUES (?, ?, ?, 0, ?, ?, ?)'
    ).run(id, input.profile_id || 'command', input.title.trim(), input.priority || 'normal', input.due || '', now)
    return this.db.query('SELECT * FROM todos WHERE id=?').get(id) as TodoItem
  }

  updateTodo(id: string, patch: Partial<{ title: string; done: boolean | number; priority: string; due: string }>): TodoItem | null {
    const cur = this.db.query('SELECT * FROM todos WHERE id=?').get(id) as TodoItem | null
    if (!cur) return null
    this.db.prepare('UPDATE todos SET title=?, done=?, priority=?, due=? WHERE id=?').run(
      patch.title ?? cur.title,
      patch.done !== undefined ? (patch.done ? 1 : 0) : cur.done,
      patch.priority ?? cur.priority,
      patch.due ?? cur.due,
      id
    )
    return this.db.query('SELECT * FROM todos WHERE id=?').get(id) as TodoItem
  }

  deleteTodo(id: string): boolean {
    return this.db.prepare('DELETE FROM todos WHERE id=?').run(id).changes > 0
  }

  listNotes(profileId?: string): NoteItem[] {
    const rows = (profileId && profileId !== 'command'
      ? this.db.query('SELECT * FROM notes WHERE profile_id=? ORDER BY updated_at DESC').all(profileId)
      : this.db.query('SELECT * FROM notes ORDER BY updated_at DESC').all()) as Array<any>
    return rows.map((r) => ({
      id: r.id,
      profile_id: r.profile_id,
      title: r.title,
      content: r.content,
      tags: JSON.parse(r.tags_json || '[]'),
      updated_at: r.updated_at,
    }))
  }

  addNote(input: { profile_id: string; title: string; content?: string; tags?: string[] }): NoteItem {
    const id = `nt-${randomUUID().slice(0, 8)}`
    const now = Date.now()
    this.db.prepare(
      'INSERT INTO notes (id, profile_id, title, content, tags_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, input.profile_id || 'command', input.title.trim(), input.content || '', JSON.stringify(input.tags || []), now)
    return this.listNotes().find((n) => n.id === id)!
  }

  updateNote(id: string, patch: Partial<{ title: string; content: string; tags: string[] }>): NoteItem | null {
    const cur = this.listNotes().find((n) => n.id === id)
    if (!cur) return null
    this.db.prepare('UPDATE notes SET title=?, content=?, tags_json=?, updated_at=? WHERE id=?').run(
      patch.title ?? cur.title,
      patch.content ?? cur.content,
      JSON.stringify(patch.tags ?? cur.tags),
      Date.now(),
      id
    )
    return this.listNotes().find((n) => n.id === id)!
  }

  deleteNote(id: string): boolean {
    return this.db.prepare('DELETE FROM notes WHERE id=?').run(id).changes > 0
  }

  listFinance(profileId?: string): FinanceItem[] {
    if (profileId && profileId !== 'command' && profileId !== 'finance') {
      return this.db.query('SELECT * FROM finance WHERE profile_id=? ORDER BY created_at DESC LIMIT 100').all(profileId) as FinanceItem[]
    }
    return this.db.query('SELECT * FROM finance ORDER BY created_at DESC LIMIT 100').all() as FinanceItem[]
  }

  addFinance(input: {
    profile_id: string
    kind: 'expense' | 'income'
    amount: number
    category?: string
    note?: string
  }): FinanceItem {
    const id = `fn-${randomUUID().slice(0, 8)}`
    const now = Date.now()
    this.db.prepare(
      'INSERT INTO finance (id, profile_id, kind, amount, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, input.profile_id || 'finance', input.kind, Number(input.amount) || 0, input.category || '日常', input.note || '', now)
    return this.db.query('SELECT * FROM finance WHERE id=?').get(id) as FinanceItem
  }

  deleteFinance(id: string): boolean {
    return this.db.prepare('DELETE FROM finance WHERE id=?').run(id).changes > 0
  }

  private mapCustomAppRow(r: any): CustomApp {
    return {
      id: r.id,
      profile_id: r.profile_id,
      name: r.name,
      icon: normalizeIconKey(r.icon, 'app'),
      kind: r.kind,
      unit: r.unit,
      schema: JSON.parse(r.schema_json || '{}'),
      items: JSON.parse(r.items_json || '[]'),
      created_at: r.created_at,
    }
  }

  listCustomApps(profileId?: string): CustomApp[] {
    const rows = (profileId && profileId !== 'command'
      ? this.db.query('SELECT * FROM custom_apps WHERE profile_id=? ORDER BY created_at DESC').all(profileId)
      : this.db.query('SELECT * FROM custom_apps ORDER BY created_at DESC').all()) as Array<any>
    return rows.map((r) => this.mapCustomAppRow(r))
  }

  listCustomAppSummaries(options?: {
    profileId?: string
    previewLimit?: number
    fullIds?: Set<string>
  }): CustomAppSummary[] {
    const limit = options?.previewLimit ?? 5
    const fullIds = options?.fullIds
    return this.listCustomApps(options?.profileId).map((app) => {
      const itemCount = app.items.length
      if (fullIds?.has(app.id) || itemCount <= limit) {
        return { ...app, itemCount, truncated: false }
      }
      return {
        ...app,
        items: app.items.slice(0, limit),
        itemCount,
        truncated: true,
      }
    })
  }

  getCustomApp(id: string): CustomApp | null {
    const row = this.db.query('SELECT * FROM custom_apps WHERE id=?').get(id) as any
    return row ? this.mapCustomAppRow(row) : null
  }

  createCustomApp(input: {
    profile_id: string
    name: string
    icon?: string
    kind?: 'checklist' | 'counter' | 'tracker' | 'notes' | 'feed' | 'table'
    unit?: string
    schema?: Record<string, unknown>
    items?: CustomAppItem[]
  }): CustomApp {
    const id = `app-${randomUUID().slice(0, 8)}`
    const now = Date.now()
    const kind = input.kind || 'checklist'
    const starterItems: CustomAppItem[] = input.items?.length
      ? input.items
      : kind === 'counter' || kind === 'tracker'
        ? [{ id: `i-${randomUUID().slice(0, 6)}`, label: '今日进度', value: 0, target: 10, unit: input.unit || '次' }]
        : kind === 'notes'
          ? [{ id: `i-${randomUUID().slice(0, 6)}`, label: `${input.name} 初始记录`, note: '' }]
          : kind === 'feed'
            ? []
            : [{ id: `i-${randomUUID().slice(0, 6)}`, label: `第一条${input.name}记录`, done: false }]
    this.db.prepare(
      `INSERT INTO custom_apps (id, profile_id, name, icon, kind, unit, schema_json, items_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.profile_id || 'command',
      input.name.trim(),
      normalizeIconKey(input.icon, 'app'),
      kind,
      input.unit || (kind === 'counter' ? '次' : ''),
      JSON.stringify(input.schema || {}),
      JSON.stringify(starterItems),
      now
    )
    return this.getCustomApp(id)!
  }

  updateCustomApp(id: string, patch: Partial<Pick<CustomApp, 'name' | 'icon' | 'kind' | 'unit' | 'schema' | 'items'>>): CustomApp | null {
    const cur = this.getCustomApp(id)
    if (!cur) return null
    const next = { ...cur, ...patch }
    this.db.prepare(
      'UPDATE custom_apps SET name=?, icon=?, kind=?, unit=?, schema_json=?, items_json=? WHERE id=?'
    ).run(next.name, normalizeIconKey(next.icon, 'app'), next.kind, next.unit, JSON.stringify(next.schema), JSON.stringify(next.items), id)
    return this.getCustomApp(id)
  }

  deleteCustomApp(id: string): boolean {
    return this.db.prepare('DELETE FROM custom_apps WHERE id=?').run(id).changes > 0
  }

  listApprovals(status?: 'pending' | 'approved' | 'denied'): ApprovalRecord[] {
    const rows = (status
      ? this.db.query('SELECT * FROM approvals WHERE status=? ORDER BY created_at DESC').all(status)
      : this.db.query('SELECT * FROM approvals ORDER BY created_at DESC LIMIT 50').all()) as Array<any>
    return rows.map((r) => ({
      id: r.id,
      agent_id: r.agent_id,
      type: r.type,
      risk: r.risk,
      title: r.title,
      sub: r.sub,
      body: JSON.parse(r.body_json || '{}'),
      why: r.why,
      rule: r.rule,
      status: r.status,
      created_at: r.created_at,
    }))
  }

  createApproval(input: Omit<ApprovalRecord, 'id' | 'status' | 'created_at'>): ApprovalRecord {
    const id = `ap-${randomUUID().slice(0, 8)}`
    const now = Date.now()
    this.db.prepare(
      `INSERT INTO approvals (id, agent_id, type, risk, title, sub, body_json, why, rule, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(
      id,
      input.agent_id,
      input.type,
      input.risk,
      input.title,
      input.sub,
      JSON.stringify(input.body || {}),
      input.why,
      input.rule,
      now
    )
    return this.listApprovals().find((a) => a.id === id)!
  }

  setApprovalStatus(id: string, status: 'approved' | 'denied'): ApprovalRecord | null {
    const res = this.db.prepare('UPDATE approvals SET status=? WHERE id=?').run(status, id)
    if (res.changes === 0) return null
    return this.listApprovals().find((a) => a.id === id) || null
  }

  listSchedules(): ScheduleItem[] {
    return this.db.query('SELECT * FROM schedules ORDER BY id ASC').all() as ScheduleItem[]
  }

  addSchedule(input: Omit<ScheduleItem, 'id' | 'last_status' | 'last_run'>): ScheduleItem {
    const id = `sch-${randomUUID().slice(0, 8)}`
    this.db.prepare(
      `INSERT INTO schedules (id, profile_id, name, agent_id, cron, cadence, prompt, enabled, last_status, last_run)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OK', '待执行')`
    ).run(id, input.profile_id || 'command', input.name, input.agent_id || 'command', input.cron, input.cadence, input.prompt, input.enabled ?? 1)
    return this.db.query('SELECT * FROM schedules WHERE id=?').get(id) as ScheduleItem
  }

  toggleSchedule(id: string, enabled: boolean): ScheduleItem | null {
    this.db.prepare('UPDATE schedules SET enabled=? WHERE id=?').run(enabled ? 1 : 0, id)
    return this.db.query('SELECT * FROM schedules WHERE id=?').get(id) as ScheduleItem | null
  }

  deleteSchedule(id: string): boolean {
    return this.db.prepare('DELETE FROM schedules WHERE id=?').run(id).changes > 0
  }

  addUsage(agentId: string, model: string, tokensIn: number, tokensOut: number, costUsd: number) {
    this.db.prepare(
      'INSERT INTO usage_logs (agent_id, model, tokens_in, tokens_out, cost_usd, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(agentId, model, tokensIn, tokensOut, costUsd, Date.now())
  }

  getUsageSummary(): UsageSummary {
    const settings = this.getSettings()
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)
    const todayRow = this.db
      .query('SELECT COALESCE(SUM(cost_usd),0) as cost FROM usage_logs WHERE created_at >= ?')
      .get(startOfDay.getTime()) as { cost: number }
    const totalRow = this.db
      .query('SELECT COALESCE(SUM(cost_usd),0) as cost, COALESCE(SUM(tokens_in),0) as tin, COALESCE(SUM(tokens_out),0) as tout FROM usage_logs')
      .get() as { cost: number; tin: number; tout: number }
    const byAgent = this.db
      .query(
        'SELECT agent_id, SUM(tokens_in) as tokens_in, SUM(tokens_out) as tokens_out, SUM(cost_usd) as cost_usd, COUNT(*) as calls FROM usage_logs GROUP BY agent_id ORDER BY cost_usd DESC'
      )
      .all() as UsageSummary['byAgent']
    const daily = this.db
      .query(
        `SELECT strftime('%m-%d', created_at / 1000, 'unixepoch', 'localtime') as day, SUM(cost_usd) as cost_usd
         FROM usage_logs GROUP BY day ORDER BY day DESC LIMIT 14`
      )
      .all() as UsageSummary['daily']
    return {
      todayUsd: Number(todayRow.cost.toFixed(4)),
      totalUsd: Number(totalRow.cost.toFixed(4)),
      tokensIn: totalRow.tin,
      tokensOut: totalRow.tout,
      dailyBudgetUsd: settings.dailyBudgetUsd,
      byAgent,
      daily: daily.reverse(),
    }
  }

  addActivity(agentId: string, level: 'info' | 'warn' | 'alert', message: string): ActivityLog {
    const now = Date.now()
    const res = this.db
      .prepare('INSERT INTO activity_logs (agent_id, level, message, created_at) VALUES (?, ?, ?, ?)')
      .run(agentId, level, message, now)
    return { id: Number(res.lastInsertRowid), agent_id: agentId, level, message, created_at: now }
  }

  listActivity(limit = 40): ActivityLog[] {
    return this.db.query('SELECT * FROM activity_logs ORDER BY id DESC LIMIT ?').all(limit) as ActivityLog[]
  }

  listArtifacts(limit = 50): ArtifactItem[] {
    return this.db.query('SELECT * FROM artifacts ORDER BY created_at DESC LIMIT ?').all(limit) as ArtifactItem[]
  }

  addArtifact(input: {
    agent_id: string
    name: string
    path: string
    kind?: string
    size_bytes?: number
    preview?: string
  }): ArtifactItem {
    const now = Date.now()
    const existing = this.db.query('SELECT id FROM artifacts WHERE path=?').get(input.path) as { id: string } | null
    if (existing) {
      this.db
        .prepare('UPDATE artifacts SET agent_id=?, name=?, kind=?, size_bytes=?, preview=?, created_at=? WHERE id=?')
        .run(
          input.agent_id || 'command',
          input.name,
          input.kind || 'file',
          input.size_bytes ?? 0,
          (input.preview || '').slice(0, 240),
          now,
          existing.id
        )
      return this.db.query('SELECT * FROM artifacts WHERE id=?').get(existing.id) as ArtifactItem
    }
    const id = `art-${randomUUID().slice(0, 8)}`
    this.db
      .prepare(
        'INSERT INTO artifacts (id, agent_id, name, path, kind, size_bytes, preview, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        input.agent_id || 'command',
        input.name,
        input.path,
        input.kind || 'file',
        input.size_bytes ?? 0,
        (input.preview || '').slice(0, 240),
        now
      )
    return this.db.query('SELECT * FROM artifacts WHERE id=?').get(id) as ArtifactItem
  }

  deleteArtifact(id: string): boolean {
    return this.db.prepare('DELETE FROM artifacts WHERE id=?').run(id).changes > 0
  }
}
