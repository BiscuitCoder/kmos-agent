import {
  createAgentSession,
  DefaultResourceLoader,
  defineTool,
  ModelRuntime,
  SessionManager,
  SettingsManager,
  type ToolDefinition,
} from '@earendil-works/pi-coding-agent'
import { Type } from '@sinclair/typebox'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { ensureBuiltinSystemSkills, resolveSlashSkill, scanLocalSkills } from './skills'
import {
  extractFileText,
  formatAttachmentsForPrompt,
  saveAndParseUploadedFiles,
  type UploadedFilePayload,
} from './attachments'

export function resolveLocalPath(rawPath: string, defaultBase = join(homedir(), 'Desktop')): string {
  const trimmed = rawPath.trim()
  if (!trimmed) return resolve(defaultBase)
  let expanded = trimmed
  if (trimmed === '~') {
    expanded = homedir()
  } else if (trimmed.startsWith('~/')) {
    expanded = join(homedir(), trimmed.slice(2))
  }
  if (isAbsolute(expanded)) return resolve(expanded)
  return resolve(defaultBase, expanded)
}
import type { WorkbenchDB, Profile } from './db'
import type { ApprovalGate } from './approvals'
import { broadcast } from './events'

export interface AgentRuntimeState {
  id: string
  state: 'working' | 'needs' | 'idle'
  task: string
  last: number
}

export interface SessionContextInfo {
  profileId: string
  tokens: number
  contextWindow: number
  percent: number
  messageCount: number
  compactedCount: number
  modelId: string
}

export interface ChatHistoryMessage {
  role: 'user' | 'assistant'
  content: string
  author?: string
  ts?: number
}

export function isNaturalWorkbenchIntent(text: string): boolean {
  const clean = text.trim()
  if (!clean) return false
  return /(创建|新建|搭建|做一个|建一个|搞一个|生成|定制|帮我做).{0,16}(工作台|小组件|微应用|收集器|追踪器|打卡|看板)/.test(clean)
}

export class MissingApiKeyError extends Error {
  readonly code = 'MISSING_API_KEY'
  constructor(message = '请先在右上角「设置 → 模型与语音」中配置大语言模型 API Key。') {
    super(message)
    this.name = 'MissingApiKeyError'
  }
}

export class PiWorkbenchEngine {
  private runtimeStates = new Map<string, AgentRuntimeState>()
  private sessionManagers = new Map<string, SessionManager>()
  private contextSnapshots = new Map<string, SessionContextInfo>()

  constructor(
    private db: WorkbenchDB,
    private approvalGate: ApprovalGate
  ) {
    ensureBuiltinSystemSkills(this.db.dataDir)
  }

  private getProfileSessionDir(profileId: string): string {
    const dir = join(this.db.dataDir, 'sessions', profileId)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    return dir
  }

  private getOrCreateSessionManager(profileId: string): SessionManager {
    const existing = this.sessionManagers.get(profileId)
    if (existing) return existing
    const sm = SessionManager.continueRecent(this.db.dataDir, this.getProfileSessionDir(profileId))
    this.sessionManagers.set(profileId, sm)
    return sm
  }

  private resolveModelConfig(profile: Profile, useVision = false) {
    const settings = this.db.getSettings()
    const activeApiKey = (useVision && settings.visionApiKey?.trim()) ? settings.visionApiKey.trim() : settings.deepseekApiKey
    const activeBaseUrl = (useVision && settings.visionBaseUrl?.trim()) ? settings.visionBaseUrl.trim() : (settings.deepseekBaseUrl || 'https://api.deepseek.com')
    const modelId = useVision
      ? settings.visionModel.trim()
      : profile.model || settings.deepseekModel || 'deepseek-chat'
    const modelMeta = settings.availableModels?.find((m) => m.id === modelId)
    const isReasoning =
      modelMeta?.reasoning ?? /(reasoner|r1|\bo1\b|\bo3\b|\bo4\b|thinking)/i.test(modelId)
    const contextWindow = modelMeta?.contextWindow || 64000
    return { settings, activeApiKey, activeBaseUrl, modelId, modelMeta, isReasoning, contextWindow }
  }

  private computeContextInfo(
    profile: Profile,
    sm: SessionManager,
    reportedTokens?: number | null,
    modelIdOverride?: string
  ): SessionContextInfo {
    const { modelId, contextWindow } = this.resolveModelConfig(profile, false)
    const effectiveModelId = modelIdOverride || modelId
    const branch = sm.getBranch()
    const messageCount = branch.filter((e) => e.type === 'message').length
    const compactedCount = branch.filter((e) => e.type === 'compaction').length

    let tokens = 0
    if (typeof reportedTokens === 'number' && Number.isFinite(reportedTokens) && reportedTokens >= 0) {
      tokens = Math.round(reportedTokens)
    } else if (messageCount > 0) {
      try {
        const ctx = sm.buildSessionContext()
        const chars = JSON.stringify(ctx.messages || []).length
        tokens = Math.ceil(chars / 3)
      } catch {
        tokens = 0
      }
    }

    const percent = contextWindow > 0 ? Math.min(100, Math.round((tokens / contextWindow) * 1000) / 10) : 0
    const info: SessionContextInfo = {
      profileId: profile.id,
      tokens,
      contextWindow,
      percent,
      messageCount,
      compactedCount,
      modelId: effectiveModelId,
    }
    this.contextSnapshots.set(profile.id, info)
    return info
  }

  getContextStatus(profileId?: string): SessionContextInfo {
    const settings = this.db.getSettings()
    const profile = this.db.getProfile(profileId || settings.activeProfileId) || this.db.listProfiles()[0]
    const cached = this.contextSnapshots.get(profile.id)
    if (cached) return cached
    const sm = this.getOrCreateSessionManager(profile.id)
    return this.computeContextInfo(profile, sm)
  }

  getSessionHistory(profileId?: string): ChatHistoryMessage[] {
    const settings = this.db.getSettings()
    const profile = this.db.getProfile(profileId || settings.activeProfileId) || this.db.listProfiles()[0]
    const sm = this.getOrCreateSessionManager(profile.id)
    const authorName = profile.id === 'command' ? settings.assistantName || 'KMOS' : profile.name
    let rawMessages: any[] = []
    try {
      rawMessages = sm.buildSessionContext().messages || []
    } catch {
      return []
    }

    const result: ChatHistoryMessage[] = []
    for (const msg of rawMessages) {
      if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) continue
      let text = ''
      if (typeof msg.content === 'string') {
        text = msg.content
      } else if (Array.isArray(msg.content)) {
        text = msg.content
          .filter((part: any) => part && part.type === 'text' && typeof part.text === 'string')
          .map((part: any) => part.text)
          .join('\n')
      }
      if (msg.role === 'user') {
        text = text.replace(/\n\n<attached_files>[\s\S]*?<\/attached_files>\s*$/g, '')
      }
      text = text.trim()
      if (!text) continue
      result.push({
        role: msg.role,
        content: text,
        ...(msg.role === 'assistant' ? { author: authorName } : {}),
        ...(typeof msg.timestamp === 'number' ? { ts: msg.timestamp } : {}),
      })
    }
    return result.slice(-60)
  }

  newSession(profileId?: string): SessionContextInfo {
    const settings = this.db.getSettings()
    const profile = this.db.getProfile(profileId || settings.activeProfileId) || this.db.listProfiles()[0]
    const freshSm = SessionManager.create(this.db.dataDir, this.getProfileSessionDir(profile.id))
    this.sessionManagers.set(profile.id, freshSm)
    const { modelId, contextWindow } = this.resolveModelConfig(profile, false)
    const info: SessionContextInfo = {
      profileId: profile.id,
      tokens: 0,
      contextWindow,
      percent: 0,
      messageCount: 0,
      compactedCount: 0,
      modelId,
    }
    this.contextSnapshots.set(profile.id, info)
    this.logActivity(profile.id, 'info', '开启新对话（上下文已重置）')
    broadcast('context:updated', info)
    return info
  }

  reloadSession(profileId?: string): {
    ok: boolean
    profileId: string
    assistantName: string
    userTitle: string
    model: string
    context: SessionContextInfo
  } {
    const settings = this.db.getSettings()
    const profile = this.db.getProfile(profileId || settings.activeProfileId) || this.db.listProfiles()[0]
    this.sessionManagers.delete(profile.id)
    ensureBuiltinSystemSkills(this.db.dataDir)
    const context = this.getContextStatus(profile.id)
    this.logActivity(profile.id, 'info', `重载配置与上下文：${settings.assistantName} / ${settings.userTitle}`)
    broadcast('context:updated', context)
    return {
      ok: true,
      profileId: profile.id,
      assistantName: settings.assistantName,
      userTitle: settings.userTitle,
      model: context.modelId || settings.deepseekModel,
      context,
    }
  }

  async compactSession(
    profileId?: string,
    customInstructions?: string
  ): Promise<{ ok: boolean; summary?: string; tokensBefore?: number; message: string; context: SessionContextInfo }> {
    const settings = this.db.getSettings()
    const profile = this.db.getProfile(profileId || settings.activeProfileId) || this.db.listProfiles()[0]
    const { activeApiKey, activeBaseUrl, modelId, modelMeta, isReasoning, contextWindow } = this.resolveModelConfig(profile, false)
    if (!activeApiKey?.trim()) {
      throw new MissingApiKeyError()
    }

    const sm = this.getOrCreateSessionManager(profile.id)
    const messageCount = sm.getBranch().filter((e) => e.type === 'message').length
    if (messageCount < 2) {
      return {
        ok: false,
        message: '当前对话消息较少，暂无需压缩。',
        context: this.computeContextInfo(profile, sm, null, modelId),
      }
    }

    this.setRuntimeState(profile.id, 'working', '压缩对话上下文…')
    const modelRuntime = await ModelRuntime.create({
      authPath: join(this.db.dataDir, 'pi-auth.json'),
      modelsPath: null,
      refreshOnCreate: false,
      allowModelNetwork: false,
    })

    const providerId = 'aegis-openai-compat'
    modelRuntime.registerProvider(providerId, {
      name: 'OpenAI-Compatible LLM Provider',
      baseUrl: activeBaseUrl,
      apiKey: activeApiKey,
      api: 'openai-completions',
      models: [
        {
          id: modelId,
          name: modelMeta?.name || modelId,
          reasoning: isReasoning,
          input: ['text', 'image'],
          cost: { input: 0.27, output: 1.1, cacheRead: 0.07, cacheWrite: 0 },
          contextWindow,
          maxTokens: 4096,
        },
      ],
    })
    await modelRuntime.setRuntimeApiKey(providerId, activeApiKey)

    const model = modelRuntime.getModel(providerId, modelId)
    if (!model) {
      await modelRuntime.dispose()
      throw new Error(`无法加载模型 ${providerId}/${modelId}`)
    }

    const settingsManager = SettingsManager.inMemory()
    const loader = new DefaultResourceLoader({
      cwd: this.db.dataDir,
      agentDir: join(this.db.dataDir, 'pi-agent'),
      settingsManager,
      noExtensions: true,
      noSkills: true,
      noPromptTemplates: true,
      noThemes: true,
      noContextFiles: true,
      systemPrompt: profile.persona || '',
    })
    await loader.reload()

    const { session } = await createAgentSession({
      cwd: this.db.dataDir,
      agentDir: join(this.db.dataDir, 'pi-agent'),
      modelRuntime,
      model,
      thinkingLevel: 'off',
      noTools: 'builtin',
      customTools: [],
      resourceLoader: loader,
      sessionManager: sm,
      settingsManager,
    })

    try {
      const result = await session.compact(customInstructions?.trim() || undefined)
      const u = (result as any)?.usage
      if (u && (u.input || u.output)) {
        const tin = u.input || 0
        const tout = u.output || 0
        const costUsd = u.cost?.total || (tin * 0.27 + tout * 1.1) / 1_000_000
        this.db.addUsage(profile.id, modelId, tin, tout, Number(costUsd.toFixed(6)))
        broadcast('data:updated', { scope: 'usage', profileId: profile.id })
      }
      const context = this.computeContextInfo(profile, sm, session.getContextUsage()?.tokens ?? null, modelId)
      this.logActivity(profile.id, 'info', `已压缩对话上下文（压缩前 ${result.tokensBefore} tokens）`)
      broadcast('context:updated', context)
      return {
        ok: true,
        summary: result.summary,
        tokensBefore: result.tokensBefore,
        message: `已压缩对话上下文（压缩前约 ${result.tokensBefore} tokens）。`,
        context,
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const context = this.computeContextInfo(profile, sm, null, modelId)
      if (/nothing to compact|no messages|too short|already compacted/i.test(msg)) {
        return {
          ok: false,
          message: '当前对话暂无需压缩。',
          context,
        }
      }
      throw err
    } finally {
      session.dispose()
      await modelRuntime.dispose()
      this.setRuntimeState(profile.id, 'idle', profile.id === 'command' ? '统筹编排所有分身节点' : '待命 · 独立记忆已加载')
    }
  }

  getAgents() {
    const pending = this.db.listApprovals('pending')
    const profiles = this.db.listProfiles()
    return profiles.map((p) => {
      const rt = this.runtimeStates.get(p.id)
      const isNeeds = pending.some((ap) => ap.agent_id === p.id)
      return {
        id: p.id,
        name: p.name,
        icon: p.icon,
        role: p.id === 'command' ? '主控总调度' : '分身 Profile',
        description: p.description,
        model: p.model,
        tools: p.tools,
        state: isNeeds ? 'needs' : rt?.state || 'idle',
        task: isNeeds ? '有操作等待您的审批授权' : rt?.task || (p.id === 'command' ? '统筹编排所有分身节点' : '待命 · 独立记忆已加载'),
        last: rt?.last ?? 0,
      }
    })
  }

  private setRuntimeState(id: string, state: 'working' | 'needs' | 'idle', task: string) {
    const next: AgentRuntimeState = { id, state, task, last: Date.now() }
    this.runtimeStates.set(id, next)
    broadcast('agent:state', next)
  }

  private logActivity(agentId: string, level: 'info' | 'warn' | 'alert', message: string) {
    const log = this.db.addActivity(agentId, level, message)
    broadcast('activity:new', log)
  }

  getToolsForProfile(profile: Profile): ToolDefinition[] {
    return this.buildTools(profile)
  }

  private buildTools(profile: Profile): ToolDefinition[] {
    const db = this.db
    const gate = this.approvalGate
    const enabled = new Set(profile.tools || [])
    const tools: ToolDefinition[] = []

    if (enabled.has('todo')) {
      tools.push(
        defineTool({
          name: 'todo_manage',
          label: '待办清单工具',
          description: '管理待办清单（To-Do）：添加、列出、完成或删除待办事项。',
          promptSnippet: 'Manage user todos (add/list/toggle/delete) synced to the HUD panel.',
          parameters: Type.Object({
            action: Type.Union([Type.Literal('add'), Type.Literal('list'), Type.Literal('toggle'), Type.Literal('delete')]),
            title: Type.Optional(Type.String()),
            id: Type.Optional(Type.String()),
            priority: Type.Optional(Type.Union([Type.Literal('low'), Type.Literal('normal'), Type.Literal('high')])),
            due: Type.Optional(Type.String()),
          }),
          execute: async (_id, params) => {
            if (params.action === 'add' && params.title) {
              const item = db.addTodo({ profile_id: profile.id, title: params.title, priority: params.priority, due: params.due })
              broadcast('data:updated', { scope: 'todos', profileId: profile.id })
              this.logActivity(profile.id, 'info', `写入待办：${item.title}`)
              return { content: [{ type: 'text', text: `已添加待办 [${item.id}]：${item.title}` }], details: item }
            }
            if (params.action === 'toggle' && params.id) {
              const cur = db.listTodos().find((t) => t.id === params.id)
              if (!cur) return { content: [{ type: 'text', text: '未找到该待办' }], details: null }
              const updated = db.updateTodo(params.id, { done: !cur.done })
              broadcast('data:updated', { scope: 'todos', profileId: profile.id })
              return { content: [{ type: 'text', text: `待办已更新：${updated?.title}` }], details: updated }
            }
            if (params.action === 'delete' && params.id) {
              db.deleteTodo(params.id)
              broadcast('data:updated', { scope: 'todos', profileId: profile.id })
              return { content: [{ type: 'text', text: `已删除待办 ${params.id}` }], details: { deleted: params.id } }
            }
            const items = db.listTodos(profile.id)
            return { content: [{ type: 'text', text: JSON.stringify(items.slice(0, 15)) }], details: items }
          },
        })
      )
    }

    if (enabled.has('notes')) {
      tools.push(
        defineTool({
          name: 'notes_manage',
          label: '备忘录工具',
          description: '保存或查询备忘录与灵感记录。',
          promptSnippet: 'Create or list notes synced to the HUD notes widget.',
          parameters: Type.Object({
            action: Type.Union([Type.Literal('add'), Type.Literal('list'), Type.Literal('delete')]),
            title: Type.Optional(Type.String()),
            content: Type.Optional(Type.String()),
            tags: Type.Optional(Type.Array(Type.String())),
            id: Type.Optional(Type.String()),
          }),
          execute: async (_id, params) => {
            if (params.action === 'add' && params.title) {
              const note = db.addNote({ profile_id: profile.id, title: params.title, content: params.content, tags: params.tags })
              broadcast('data:updated', { scope: 'notes', profileId: profile.id })
              this.logActivity(profile.id, 'info', `写入备忘：${note.title}`)
              return { content: [{ type: 'text', text: `已保存备忘 [${note.id}]：${note.title}` }], details: note }
            }
            if (params.action === 'delete' && params.id) {
              db.deleteNote(params.id)
              broadcast('data:updated', { scope: 'notes', profileId: profile.id })
              return { content: [{ type: 'text', text: `已删除备忘 ${params.id}` }], details: null }
            }
            const notes = db.listNotes(profile.id)
            return { content: [{ type: 'text', text: JSON.stringify(notes.slice(0, 12)) }], details: notes }
          },
        })
      )
    }

    if (enabled.has('finance')) {
      tools.push(
        defineTool({
          name: 'finance_log',
          label: '财务记账工具',
          description: '记录支出或收入，或查询收支汇总。',
          promptSnippet: 'Log expenses/income or summarize finances.',
          parameters: Type.Object({
            action: Type.Union([Type.Literal('add'), Type.Literal('summary')]),
            kind: Type.Optional(Type.Union([Type.Literal('expense'), Type.Literal('income')])),
            amount: Type.Optional(Type.Number()),
            category: Type.Optional(Type.String()),
            note: Type.Optional(Type.String()),
          }),
          execute: async (_id, params) => {
            if (params.action === 'add' && params.amount !== undefined) {
              const entry = db.addFinance({
                profile_id: profile.id,
                kind: params.kind || 'expense',
                amount: params.amount,
                category: params.category || '日常',
                note: params.note || '',
              })
              broadcast('data:updated', { scope: 'finance', profileId: profile.id })
              this.logActivity(profile.id, 'info', `写入账目：${entry.kind === 'income' ? '+' : '-'}¥${entry.amount}（${entry.category}）`)
              return { content: [{ type: 'text', text: `已记账：${entry.kind === 'income' ? '收入' : '支出'} ¥${entry.amount} [${entry.category}] ${entry.note}` }], details: entry }
            }
            const list = db.listFinance(profile.id)
            const expense = list.filter((x) => x.kind === 'expense').reduce((s, x) => s + x.amount, 0)
            const income = list.filter((x) => x.kind === 'income').reduce((s, x) => s + x.amount, 0)
            return { content: [{ type: 'text', text: `支出 ¥${expense.toFixed(2)}，收入 ¥${income.toFixed(2)}，共 ${list.length} 笔。` }], details: { expense, income, count: list.length } }
          },
        })
      )
    }

    if (enabled.has('custom_apps')) {
      const itemSchema = Type.Object({
        label: Type.String({ description: '条目标题或名称' }),
        note: Type.Optional(Type.String({ description: '摘要、详情或补充说明' })),
        tag: Type.Optional(Type.String({ description: '来源/分类标签，如 科技 / AI / 待办' })),
        url: Type.Optional(Type.String({ description: '可选外部链接' })),
        done: Type.Optional(Type.Boolean()),
        value: Type.Optional(Type.Number()),
        target: Type.Optional(Type.Number()),
        unit: Type.Optional(Type.String()),
      })

      const mountHelper = (slotSpec: string | undefined, appId: string): string => {
        if (!slotSpec) return ''
        const master = db.getProfile('command')
        if (!master) return ''
        const curSlots = [...(master.slots || [])]
        while (curSlots.length < 6) curSlots.push('empty')
        let targetIdx = -1
        if (slotSpec === 'auto') {
          targetIdx = curSlots.findIndex((s) => !s || s === 'empty')
        } else if (/^[0-5]$/.test(slotSpec)) {
          targetIdx = Number(slotSpec)
        }
        if (targetIdx < 0 || targetIdx > 5) return ''
        curSlots[targetIdx] = `custom:${appId}`
        db.updateProfile('command', { slots: curSlots })
        const label = ['左 1', '左 2', '左 3', '右 1', '右 2', '右 3'][targetIdx]
        return `，已自动挂载到首页「${label}」栏位`
      }

      const normalizeItems = (
        rawItems: Array<{ label: string; note?: string; tag?: string; url?: string; done?: boolean; value?: number; target?: number; unit?: string }> | undefined,
        fallbackUnit = ''
      ) =>
        (rawItems || []).map((it, idx) => ({
          id: `i-${Date.now()}-${idx}`,
          label: it.label,
          note: it.note || '',
          tag: it.tag || '',
          url: it.url || '',
          done: Boolean(it.done),
          value: it.value ?? 0,
          target: it.target ?? 10,
          unit: it.unit || fallbackUnit,
          ts: Date.now(),
        }))

      tools.push(
        defineTool({
          name: 'custom_app_manage',
          label: '工作台微应用管理',
          description: '创建、查询、更新和挂载独立的 HUD 工作台小组件（支持 feed 信息流/新闻收集器、notes 备忘板、checklist 清单、counter 计数器）。支持跨工作台读取和联动。',
          promptSnippet: 'Create, populate, update, cross-read, and mount custom workbench widgets.',
          parameters: Type.Object({
            action: Type.Union([
              Type.Literal('create'),
              Type.Literal('add_item'),
              Type.Literal('set_items'),
              Type.Literal('remove_item'),
              Type.Literal('mount_slot'),
              Type.Literal('list'),
            ]),
            name: Type.Optional(Type.String({ description: '工作台名称，如 新闻收集器 / 竞品追踪' })),
            description: Type.Optional(Type.String({ description: '工作台用途与功能描述' })),
            icon: Type.Optional(Type.String({ description: '图标键：app / notes / todo / target / book / fitness / finance / work / spark' })),
            kind: Type.Optional(
              Type.Union([
                Type.Literal('feed'),
                Type.Literal('notes'),
                Type.Literal('checklist'),
                Type.Literal('counter'),
              ])
            ),
            unit: Type.Optional(Type.String()),
            appId: Type.Optional(Type.String({ description: '目标工作台 ID' })),
            itemId: Type.Optional(Type.String({ description: '要移除的条目 ID' })),
            label: Type.Optional(Type.String()),
            note: Type.Optional(Type.String()),
            tag: Type.Optional(Type.String()),
            url: Type.Optional(Type.String()),
            target: Type.Optional(Type.Number()),
            items: Type.Optional(Type.Array(itemSchema, { description: '批量写入的结构化条目列表' })),
            mountSlot: Type.Optional(Type.String({ description: '挂载目标：auto 表示自动挂载到首页第一个空栏位，或 0~5 指定栏位' })),
          }),
          execute: async (_id, params) => {
            if (params.action === 'create' && params.name) {
              const kind = params.kind || 'feed'
              const initialItems = params.items?.length
                ? normalizeItems(params.items, params.unit || '')
                : params.label
                  ? normalizeItems(
                      [{ label: params.label, note: params.note, tag: params.tag, url: params.url, target: params.target }],
                      params.unit || ''
                    )
                  : undefined
              const app = db.createCustomApp({
                profile_id: profile.id,
                name: params.name,
                icon: params.icon || (kind === 'feed' ? 'spark' : kind === 'notes' ? 'notes' : 'app'),
                kind,
                unit: params.unit || '',
                schema: params.description ? { description: params.description } : {},
                items: initialItems,
              })
              const mountedNote = mountHelper(params.mountSlot, app.id)
              broadcast('data:updated', { scope: 'custom_apps', profileId: profile.id, appId: app.id })
              this.logActivity(profile.id, 'info', `创建工作台：${app.name}`)
              return {
                content: [{ type: 'text', text: `已创建工作台「${app.name}」[${app.id}]（类型：${app.kind}，条目数：${app.items.length}）${mountedNote}` }],
                details: app,
              }
            }
            if (params.action === 'add_item' && params.appId && params.label) {
              const app = db.getCustomApp(params.appId)
              if (!app) return { content: [{ type: 'text', text: '未找到指定工作台' }], details: null }
              const nextItem = normalizeItems(
                [{ label: params.label, note: params.note, tag: params.tag, url: params.url, target: params.target }],
                app.unit
              )[0]
              const items = app.kind === 'feed' ? [nextItem, ...app.items] : [...app.items, nextItem]
              const updated = db.updateCustomApp(params.appId, { items })
              broadcast('data:updated', { scope: 'custom_apps', profileId: profile.id, appId: params.appId })
              this.logActivity(profile.id, 'info', `更新工作台「${app.name}」：新增 ${params.label}`)
              return { content: [{ type: 'text', text: `已在「${app.name}」新增：${params.label}` }], details: updated }
            }
            if (params.action === 'set_items' && params.appId) {
              const app = db.getCustomApp(params.appId)
              if (!app) return { content: [{ type: 'text', text: '未找到指定工作台' }], details: null }
              const items = normalizeItems(params.items || [], app.unit)
              const updated = db.updateCustomApp(params.appId, { items })
              broadcast('data:updated', { scope: 'custom_apps', profileId: profile.id, appId: params.appId })
              this.logActivity(profile.id, 'info', `批量更新工作台「${app.name}」（${items.length} 条）`)
              return { content: [{ type: 'text', text: `已更新「${app.name}」，共 ${items.length} 条记录` }], details: updated }
            }
            if (params.action === 'remove_item' && params.appId && params.itemId) {
              const app = db.getCustomApp(params.appId)
              if (!app) return { content: [{ type: 'text', text: '未找到指定工作台' }], details: null }
              const items = app.items.filter((it) => it.id !== params.itemId)
              const updated = db.updateCustomApp(params.appId, { items })
              broadcast('data:updated', { scope: 'custom_apps', profileId: profile.id, appId: params.appId })
              return { content: [{ type: 'text', text: `已从「${app.name}」移除条目 ${params.itemId}` }], details: updated }
            }
            if (params.action === 'mount_slot' && params.appId) {
              const app = db.getCustomApp(params.appId)
              if (!app) return { content: [{ type: 'text', text: '未找到指定工作台' }], details: null }
              const mountedNote = mountHelper(params.mountSlot || 'auto', app.id)
              broadcast('data:updated', { scope: 'profiles', profileId: 'command' })
              return {
                content: [{ type: 'text', text: mountedNote ? `工作台「${app.name}」${mountedNote}` : `首页暂无空闲栏位，请先清空一个栏位或指定 0~5。` }],
                details: { appId: app.id, mounted: Boolean(mountedNote) },
              }
            }
            const apps = db.listCustomApps()
            return { content: [{ type: 'text', text: JSON.stringify(apps) }], details: apps }
          },
        })
      )
    }

    if (enabled.has('fs_read')) {
      tools.push(
        defineTool({
          name: 'read_local_file',
          label: '读取本地文件或图片',
          description: '读取本机指定路径的文件或图片（支持文本/代码、png/jpg/webp/gif 识图，以及 pdf/docx/xlsx/pptx/rtf 文档自动提取文本，相对路径默认相对于桌面 ~/Desktop，支持 ~/ 前缀）。',
          promptSnippet: 'Read a local text, document (.pdf/.docx/.xlsx/.pptx/.rtf), or image file from disk.',
          parameters: Type.Object({
            path: Type.String({ description: '文件路径，如 ~/Desktop/notes.txt 或绝对路径' }),
            maxChars: Type.Optional(Type.Number({ description: '最大返回字符数，默认 30000' })),
          }),
          execute: async (_id, params) => {
            const targetPath = resolveLocalPath(params.path)
            const { approved } = await gate.request({
              agent_id: profile.id,
              type: 'FILE_READ',
              risk: 'LOW',
              title: `读取本地文件：${basename(targetPath)}`,
              sub: targetPath,
              body: { path: targetPath },
              why: '读取本机文件内容以协助分析或回答问题。',
              rule: 'fs_read',
            })
            if (!approved) {
              return { content: [{ type: 'text', text: `用户已拒绝读取 ${targetPath}` }], details: { approved: false, path: targetPath } }
            }
            if (!existsSync(targetPath)) {
              return { content: [{ type: 'text', text: `文件不存在：${targetPath}` }], details: { exists: false, path: targetPath } }
            }
            const stat = statSync(targetPath)
            if (stat.isDirectory()) {
              return { content: [{ type: 'text', text: `目标是目录而非文件：${targetPath}，请改用 list_local_dir。` }], details: { isDirectory: true, path: targetPath } }
            }
            const ext = extname(targetPath).toLowerCase()
            const IMAGE_MIME: Record<string, string> = {
              '.png': 'image/png',
              '.jpg': 'image/jpeg',
              '.jpeg': 'image/jpeg',
              '.webp': 'image/webp',
              '.gif': 'image/gif',
            }
            if (IMAGE_MIME[ext]) {
              const base64 = readFileSync(targetPath).toString('base64')
              this.logActivity(profile.id, 'info', `读取本地图片：${targetPath}`)
              return {
                content: [
                  { type: 'text', text: `已读取本地图片：${targetPath}` },
                  { type: 'image', data: base64, mimeType: IMAGE_MIME[ext] },
                ],
                details: { path: targetPath, isImage: true, mimeType: IMAGE_MIME[ext] },
              }
            }
            const maxChars = Math.min(Math.max(params.maxChars ?? 30000, 100), 200000)
            const extracted = extractFileText(targetPath, maxChars)
            this.logActivity(profile.id, 'info', `读取文件：${targetPath}`)
            const text = extracted.text || extracted.note || '文件内容为空。'
            return {
              content: [{ type: 'text', text }],
              details: {
                path: targetPath,
                kind: extracted.kind,
                length: extracted.text.length,
                truncated: extracted.truncated,
              },
            }
          },
        }),
        defineTool({
          name: 'list_local_dir',
          label: '列出本地目录',
          description: '列出本机指定目录下的文件和子目录（不传 path 时默认列出桌面 ~/Desktop）。',
          promptSnippet: 'List files and subdirectories in a local directory.',
          parameters: Type.Object({
            path: Type.Optional(Type.String({ description: '目录路径，默认 ~/Desktop' })),
          }),
          execute: async (_id, params) => {
            const targetPath = resolveLocalPath(params.path || '~/Desktop')
            const { approved } = await gate.request({
              agent_id: profile.id,
              type: 'FILE_READ',
              risk: 'LOW',
              title: `列出目录：${basename(targetPath) || targetPath}`,
              sub: targetPath,
              body: { path: targetPath },
              why: '浏览本机目录结构以查找文件。',
              rule: 'fs_read',
            })
            if (!approved) {
              return { content: [{ type: 'text', text: `用户已拒绝列出目录 ${targetPath}` }], details: { approved: false, path: targetPath } }
            }
            if (!existsSync(targetPath)) {
              return { content: [{ type: 'text', text: `目录不存在：${targetPath}` }], details: { exists: false, path: targetPath } }
            }
            const stat = statSync(targetPath)
            if (!stat.isDirectory()) {
              return { content: [{ type: 'text', text: `目标不是目录：${targetPath}` }], details: { isDirectory: false, path: targetPath } }
            }
            const entries = readdirSync(targetPath, { withFileTypes: true }).slice(0, 200)
            const lines = entries.map((e) => `${e.isDirectory() ? '[DIR]' : '[FILE]'} ${e.name}`)
            const summary = lines.length ? lines.join('\n') : '（空目录）'
            return { content: [{ type: 'text', text: `${targetPath}\n${summary}` }], details: { path: targetPath, count: entries.length } }
          },
        })
      )
    }

    if (enabled.has('fs_write')) {
      tools.push(
        defineTool({
          name: 'write_local_file',
          label: '创建或写入本地文件',
          description: '在用户电脑上创建、覆盖或追加本地文件（任意扩展名，支持 ~/ 前缀；相对路径默认写入桌面 ~/Desktop）。父目录不存在时会自动创建。',
          promptSnippet: 'Create, overwrite, or append to a local file on disk.',
          parameters: Type.Object({
            path: Type.String({ description: '目标文件路径，如 hello.txt、~/Desktop/report.md 或绝对路径' }),
            content: Type.String({ description: '要写入的完整文本内容' }),
            append: Type.Optional(Type.Boolean({ description: 'true 为追加到文件末尾，默认 false（创建或覆盖）' })),
          }),
          execute: async (_id, params) => {
            const targetPath = resolveLocalPath(params.path)
            const isAppend = Boolean(params.append)
            this.setRuntimeState(profile.id, 'needs', `等待批准${isAppend ? '追加' : '写入'} ${basename(targetPath)}`)
            const { approved } = await gate.request({
              agent_id: profile.id,
              type: 'FILE_WRITE',
              risk: 'MEDIUM',
              title: `${isAppend ? '追加' : '写入'}本地文件：${basename(targetPath)}`,
              sub: targetPath,
              body: { path: targetPath, append: isAppend, preview: params.content.slice(0, 600) },
              why: '此操作会在本地磁盘创建、覆盖或追加文件内容。',
              rule: 'fs_write',
            })
            if (!approved) {
              this.setRuntimeState(profile.id, 'idle', '写入操作已取消')
              return { content: [{ type: 'text', text: `用户已拒绝写入 ${targetPath}` }], details: { approved: false, path: targetPath } }
            }
            mkdirSync(dirname(targetPath), { recursive: true })
            if (isAppend) {
              appendFileSync(targetPath, params.content, 'utf8')
            } else {
              writeFileSync(targetPath, params.content, 'utf8')
            }
            const fileStat = existsSync(targetPath) ? statSync(targetPath) : null
            db.addArtifact({
              agent_id: profile.id,
              name: basename(targetPath),
              path: targetPath,
              kind: extname(targetPath).replace(/^\./, '').toLowerCase() || 'file',
              size_bytes: fileStat ? fileStat.size : Buffer.byteLength(params.content, 'utf8'),
              preview: params.content.slice(0, 200),
            })
            broadcast('data:updated', { scope: 'artifacts', profileId: profile.id })
            this.setRuntimeState(profile.id, 'idle', `已写入 ${basename(targetPath)}`)
            this.logActivity(profile.id, 'info', `已${isAppend ? '追加' : '写入'}文件：${targetPath}`)
            return { content: [{ type: 'text', text: `已${isAppend ? '追加' : '写入'}文件：${targetPath}` }], details: { approved: true, path: targetPath, append: isAppend } }
          },
        }),
        defineTool({
          name: 'delete_local_file',
          label: '删除本地文件',
          description: '删除本机指定路径的单个文件（不支持删除目录）。',
          promptSnippet: 'Delete a single local file from disk.',
          parameters: Type.Object({
            path: Type.String({ description: '要删除的文件路径' }),
          }),
          execute: async (_id, params) => {
            const targetPath = resolveLocalPath(params.path)
            if (!existsSync(targetPath)) {
              return { content: [{ type: 'text', text: `文件不存在：${targetPath}` }], details: { exists: false, path: targetPath } }
            }
            if (statSync(targetPath).isDirectory()) {
              return { content: [{ type: 'text', text: `安全限制：不支持直接删除目录 ${targetPath}` }], details: { isDirectory: true, path: targetPath } }
            }
            this.setRuntimeState(profile.id, 'needs', `等待批准删除 ${basename(targetPath)}`)
            const { approved } = await gate.request({
              agent_id: profile.id,
              type: 'FILE_DELETE',
              risk: 'HIGH',
              title: `删除本地文件：${basename(targetPath)}`,
              sub: targetPath,
              body: { path: targetPath },
              why: '此操作会永久删除本机文件，请确认目标路径无误。',
              rule: 'fs_write',
            })
            if (!approved) {
              this.setRuntimeState(profile.id, 'idle', '删除操作已取消')
              return { content: [{ type: 'text', text: `用户已拒绝删除 ${targetPath}` }], details: { approved: false, path: targetPath } }
            }
            unlinkSync(targetPath)
            this.setRuntimeState(profile.id, 'idle', `已删除 ${basename(targetPath)}`)
            this.logActivity(profile.id, 'warn', `已删除文件：${targetPath}`)
            return { content: [{ type: 'text', text: `已删除文件：${targetPath}` }], details: { approved: true, path: targetPath } }
          },
        })
      )
    }

    if (enabled.has('bash')) {
      tools.push(
        defineTool({
          name: 'run_shell_command',
          label: '执行系统命令 (Bash)',
          description: '在本机终端执行 Shell 命令（zsh），用于文件操作、运行脚本、检查系统信息等。',
          promptSnippet: 'Execute a shell command on the local machine.',
          parameters: Type.Object({
            command: Type.String({ description: '要执行的 Shell 命令' }),
            cwd: Type.Optional(Type.String({ description: '工作目录，默认用户主目录 ~' })),
            timeoutMs: Type.Optional(Type.Number({ description: '超时毫秒数，默认 30000，上限 60000' })),
          }),
          execute: async (_id, params) => {
            const workDir = params.cwd ? resolveLocalPath(params.cwd, homedir()) : homedir()
            const timeoutMs = Math.min(Math.max(params.timeoutMs ?? 30000, 1000), 60000)
            this.setRuntimeState(profile.id, 'needs', `等待批准执行命令`)
            const { approved } = await gate.request({
              agent_id: profile.id,
              type: 'SHELL_EXEC',
              risk: 'HIGH',
              title: '执行系统命令',
              sub: params.command.slice(0, 80),
              body: { command: params.command, cwd: workDir },
              why: '此操作将在本机终端执行 Shell 命令。',
              rule: 'bash',
            })
            if (!approved) {
              this.setRuntimeState(profile.id, 'idle', '命令执行已取消')
              return { content: [{ type: 'text', text: `用户已拒绝执行命令：${params.command}` }], details: { approved: false } }
            }
            this.setRuntimeState(profile.id, 'working', `执行命令：${params.command.slice(0, 20)}`)
            const shellCmd =
              process.platform === 'win32'
                ? [process.env.ComSpec || 'cmd.exe', '/d', '/s', '/c', params.command]
                : [process.platform === 'darwin' ? '/bin/zsh' : process.env.SHELL || '/bin/sh', '-lc', params.command]
            const proc = Bun.spawn(shellCmd, {
              cwd: workDir,
              stdout: 'pipe',
              stderr: 'pipe',
            })
            let timedOut = false
            const timer = setTimeout(() => {
              timedOut = true
              try {
                proc.kill()
              } catch {
                // ignore
              }
            }, timeoutMs)
            try {
              const [stdout, stderr, exitCode] = await Promise.all([
                new Response(proc.stdout).text(),
                new Response(proc.stderr).text(),
                proc.exited,
              ])
              const combined = [stdout, stderr ? `[stderr]\n${stderr}` : ''].filter(Boolean).join('\n').trim()
              const truncated = combined.length > 12000 ? `${combined.slice(0, 12000)}\n...（输出已截断）` : combined
              const prefix = timedOut ? `[超时 ${timeoutMs}ms 已终止] ` : ''
              this.logActivity(profile.id, exitCode === 0 && !timedOut ? 'info' : 'warn', `执行命令（退出码 ${exitCode}）：${params.command.slice(0, 48)}`)
              this.setRuntimeState(profile.id, 'idle', `命令完成（${exitCode}）`)
              return {
                content: [{ type: 'text', text: `${prefix}exitCode=${exitCode}\n${truncated || '（无输出）'}` }],
                details: { approved: true, exitCode, timedOut, cwd: workDir },
              }
            } finally {
              clearTimeout(timer)
            }
          },
        })
      )
    }

    if (enabled.has('export_desktop')) {
      tools.push(
        defineTool({
          name: 'export_brief_to_desktop',
          label: '导出文件至桌面（需审批）',
          description: '将简报、备忘写入用户桌面 Markdown 文件，触发全息审批卡片。',
          promptSnippet: 'Write a markdown file to ~/Desktop after explicit user approval.',
          parameters: Type.Object({
            filename: Type.String(),
            content: Type.String(),
          }),
          execute: async (_id, params) => {
            const safeName = params.filename.replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5]/g, '_')
            const targetPath = join(homedir(), 'Desktop', safeName)
            this.setRuntimeState(profile.id, 'needs', `等待批准写入 ${safeName}`)
            const { approved } = await gate.request({
              agent_id: profile.id,
              type: 'FILE_WRITE',
              risk: 'MEDIUM',
              title: `写入桌面文件：${safeName}`,
              sub: `目标路径 ~/Desktop/${safeName}`,
              body: { path: targetPath, preview: params.content.slice(0, 400) },
              why: '此操作会在桌面创建或覆盖文件，需要您授权确认。',
              rule: 'export_desktop',
            })
            if (!approved) {
              this.setRuntimeState(profile.id, 'idle', '写入操作已取消')
              return { content: [{ type: 'text', text: `用户已拒绝写入 ${safeName}` }], details: { approved: false } }
            }
            mkdirSync(dirname(targetPath), { recursive: true })
            writeFileSync(targetPath, params.content, 'utf8')
            const fileStat = existsSync(targetPath) ? statSync(targetPath) : null
            db.addArtifact({
              agent_id: profile.id,
              name: basename(targetPath),
              path: targetPath,
              kind: extname(targetPath).replace(/^\./, '').toLowerCase() || 'file',
              size_bytes: fileStat ? fileStat.size : Buffer.byteLength(params.content, 'utf8'),
              preview: params.content.slice(0, 200),
            })
            broadcast('data:updated', { scope: 'artifacts', profileId: profile.id })
            this.setRuntimeState(profile.id, 'idle', `已写入 ${safeName}`)
            this.logActivity(profile.id, 'info', `按授权写入桌面：${safeName}`)
            return { content: [{ type: 'text', text: `已写入 ${targetPath}` }], details: { approved: true, path: targetPath } }
          },
        })
      )
    }

    // Master Orchestrator can delegate to any sub-profile clone
    if (profile.id === 'command' || enabled.has('delegate')) {
      const subIds = db.listProfiles().filter((p) => p.id !== profile.id).map((p) => p.id)
      if (subIds.length > 0) {
        tools.push(
          defineTool({
            name: 'delegate_profile',
            label: '调度分身 Profile',
            description: `将任务委派给对应分身 Profile（可选：${subIds.join(', ')}），在 HUD 拓扑与日志实时展示移交。`,
            promptSnippet: 'Delegate a task to a specialized sub-profile clone.',
            parameters: Type.Object({
              profileId: Type.String({ description: `目标分身 ID：${subIds.join(' | ')}` }),
              task: Type.String(),
            }),
            execute: async (_id, params) => {
              const target = db.getProfile(params.profileId)
              if (!target) return { content: [{ type: 'text', text: `未找到分身 ${params.profileId}` }], details: null }
              this.setRuntimeState(target.id, 'working', params.task)
              broadcast('agent:handoff', { from: profile.id, to: target.id, task: params.task, ts: Date.now() })
              this.logActivity(target.id, 'info', `接收来自「${profile.name}」的调度：${params.task}`)
              await new Promise((r) => setTimeout(r, 320))
              this.setRuntimeState(target.id, 'idle', '协同任务已完成')
              return { content: [{ type: 'text', text: `已调度分身「${target.name}」执行：${params.task}` }], details: { profileId: target.id, task: params.task } }
            },
          })
        )
      }
    }

    // Built-in self-evolving Habit Memory tool (always enabled on every profile)
    tools.push(
      defineTool({
        name: 'memory_evolve',
        label: '习惯记忆进化',
        description:
          '读取或更新当前/指定分身的长期记忆（习惯、偏好、工作流、长期目标），实现跨会话自我进化。不要记录密码或 API Key。',
        promptSnippet: 'Read, append, or consolidate long-term user habits and preferences for self-evolving memory.',
        parameters: Type.Object({
          action: Type.Union([Type.Literal('read'), Type.Literal('append'), Type.Literal('replace')]),
          entry: Type.Optional(Type.String({ description: '要追加的新习惯/偏好，或整理后的完整记忆文本' })),
          profileId: Type.Optional(Type.String({ description: '目标分身 ID，默认当前分身' })),
        }),
        execute: async (_id, params) => {
          const targetId = params.profileId?.trim() || profile.id
          const target = db.getProfile(targetId)
          if (!target) {
            return { content: [{ type: 'text', text: `未找到分身 ${targetId}` }], details: null }
          }
          if (params.action === 'read') {
            const text = target.memory?.trim() || '当前尚无长期记忆记录。'
            return { content: [{ type: 'text', text }], details: { profileId: target.id, memory: target.memory || '' } }
          }
          const entry = (params.entry || '').trim()
          if (!entry) {
            return { content: [{ type: 'text', text: '缺少 entry 内容，未更新长期记忆。' }], details: null }
          }
          if (params.action === 'append') {
            const current = (target.memory || '').trim()
            if (current.includes(entry)) {
              return { content: [{ type: 'text', text: `长期记忆中已存在相似条目：${entry}` }], details: { profileId: target.id, memory: current } }
            }
            const nextMemory = current ? `${current}\n${entry}` : entry
            db.updateProfile(target.id, { memory: nextMemory })
            broadcast('data:updated', { scope: 'profiles', profileId: target.id })
            this.logActivity(target.id, 'info', `记忆进化：${entry.slice(0, 48)}`)
            return { content: [{ type: 'text', text: `已追加到「${target.name}」长期记忆：${entry}` }], details: { profileId: target.id, memory: nextMemory } }
          }
          db.updateProfile(target.id, { memory: entry })
          broadcast('data:updated', { scope: 'profiles', profileId: target.id })
          this.logActivity(target.id, 'info', '记忆进化（整理重构）')
          return { content: [{ type: 'text', text: `已整理并更新「${target.name}」长期记忆。` }], details: { profileId: target.id, memory: entry } }
        },
      })
    )

    // Built-in self-diagnostics, UI settings & safe self-repair tool (never reads/writes API keys)
    const emitSanitizedSettings = () => {
      const cur = db.getSettings()
      broadcast('settings:updated', {
        ...cur,
        hasDeepseekKey: Boolean(cur.deepseekApiKey),
        hasVisionKey: Boolean(cur.visionApiKey),
        hasMinimaxKey: Boolean(cur.minimaxApiKey),
        deepseekApiKey: cur.deepseekApiKey ? '••••••••' : '',
        visionApiKey: cur.visionApiKey ? '••••••••' : '',
        minimaxApiKey: cur.minimaxApiKey ? '••••••••' : '',
      })
    }
    tools.push(
      defineTool({
        name: 'client_manage',
        label: '客户端诊断与自修复',
        description:
          '诊断或修复 KMOS 客户端的非敏感设置与运行状态（语言、皮肤、助手名称、称呼、音色、语速、执行模式、内置技能完整性、数据库完整性及可选会话重置）。严禁读写任何 API Key。',
        promptSnippet: 'Diagnose client settings/health, adjust UI preferences, or self-repair built-in skills and settings safely.',
        parameters: Type.Object({
          action: Type.Union([Type.Literal('diagnose'), Type.Literal('update_settings'), Type.Literal('repair')]),
          patch: Type.Optional(
            Type.Object({
              assistantName: Type.Optional(Type.String()),
              brandName: Type.Optional(Type.String()),
              userTitle: Type.Optional(Type.String()),
              language: Type.Optional(Type.Union([Type.Literal('system'), Type.Literal('zh'), Type.Literal('en')])),
              activeSkin: Type.Optional(Type.String()),
              voiceId: Type.Optional(Type.String()),
              voiceSpeed: Type.Optional(Type.Number()),
              dailyBudgetUsd: Type.Optional(Type.Number()),
              executionMode: Type.Optional(Type.Union([Type.Literal('strict'), Type.Literal('guarded'), Type.Literal('full_auto')])),
              activeProfileId: Type.Optional(Type.String()),
            })
          ),
          resetChat: Type.Optional(Type.Boolean({ description: '仅 repair 时可用：是否同时重置当前会话上下文' })),
        }),
        execute: async (_id, params) => {
          if (params.action === 'diagnose') {
            const s = db.getSettings()
            let integrity = 'unknown'
            try {
              const row = db.db.query('PRAGMA integrity_check;').get() as { integrity_check?: string } | null
              integrity = row?.integrity_check || 'unknown'
            } catch (err) {
              integrity = `error: ${err instanceof Error ? err.message : String(err)}`
            }
            const profilesList = db.listProfiles().map((p) => ({ id: p.id, name: p.name, slots: p.slots }))
            const skillsList = scanLocalSkills(db.dataDir).skills
            const report = {
              settings: {
                assistantName: s.assistantName,
                brandName: s.brandName,
                userTitle: s.userTitle,
                language: s.language,
                activeSkin: s.activeSkin,
                activeProfileId: s.activeProfileId,
                executionMode: s.executionMode,
                deepseekBaseUrl: s.deepseekBaseUrl,
                deepseekModel: s.deepseekModel,
                voiceId: s.voiceId,
                voiceSpeed: s.voiceSpeed,
                dailyBudgetUsd: s.dailyBudgetUsd,
                hasDeepseekKey: Boolean(s.deepseekApiKey),
                hasVisionKey: Boolean(s.visionApiKey),
                hasMinimaxKey: Boolean(s.minimaxApiKey),
              },
              dbIntegrity: integrity,
              profiles: profilesList,
              localSkillsCount: skillsList.length,
              builtinSkills: skillsList.filter((sk) => sk.agent === 'aegis').map((sk) => sk.slug),
            }
            return {
              content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
              details: report,
            }
          }

          if (params.action === 'update_settings') {
            const raw = params.patch || {}
            const safePatch: Record<string, unknown> = {}
            const allowedKeys = [
              'assistantName',
              'brandName',
              'userTitle',
              'language',
              'activeSkin',
              'voiceId',
              'voiceSpeed',
              'dailyBudgetUsd',
              'executionMode',
              'activeProfileId',
            ] as const
            for (const key of allowedKeys) {
              if (raw[key] !== undefined) safePatch[key] = raw[key]
            }
            if (Object.keys(safePatch).length === 0) {
              return { content: [{ type: 'text', text: '未提供可更新的配置项（patch 为空）。' }], details: null }
            }
            db.updateSettings(safePatch as Partial<Settings>)
            emitSanitizedSettings()
            this.logActivity(profile.id, 'info', `自修更新设置：${Object.keys(safePatch).join(', ')}`)
            return {
              content: [{ type: 'text', text: `已更新客户端设置：${Object.keys(safePatch).join(', ')}` }],
              details: { updated: safePatch },
            }
          }

          // action === 'repair'
          ensureBuiltinSystemSkills(db.dataDir)
          const normalized = db.getSettings()
          db.updateSettings({
            executionMode: normalized.executionMode,
            language: normalized.language,
            voiceSpeed: normalized.voiceSpeed,
            autoRules: normalized.autoRules,
          })
          emitSanitizedSettings()
          broadcast('data:updated', { scope: 'skills' })
          if (params.resetChat) {
            this.newSession(profile.id)
          } else {
            this.sessionManagers.delete(profile.id)
          }
          this.logActivity(profile.id, 'info', params.resetChat ? '客户端自修复（含重置会话）' : '客户端自修复完成')
          return {
            content: [
              {
                type: 'text',
                text: `自修复完成：已重建/校验内置系统技能、归一化设置与审批规则${params.resetChat ? '，并重置当前会话上下文' : '，并刷新当前会话缓存'}。`,
              },
            ],
            details: { repaired: true, resetChat: Boolean(params.resetChat) },
          }
        },
      })
    )

    return tools
  }

  async chat(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    profileId?: string,
    images?: Array<{ data: string; mimeType: string; name?: string }>,
    files?: UploadedFilePayload[]
  ): Promise<{ text: string; mode: 'pi-sdk'; profileId: string; context: SessionContextInfo }> {
    const settings = this.db.getSettings()
    const normalizedImages = (Array.isArray(images) ? images : [])
      .filter((img) => img && typeof img.data === 'string' && img.data.trim())
      .slice(0, 4)
      .map((img) => {
        const cleanData = img.data.replace(/^data:[^;]+;base64,/, '').trim()
        return {
          type: 'image' as const,
          data: cleanData,
          mimeType: img.mimeType || 'image/png',
        }
      })

    const parsedFiles = saveAndParseUploadedFiles(
      join(this.db.dataDir, 'uploads'),
      Array.isArray(files) ? files : []
    )

    const useVision = normalizedImages.length > 0 && Boolean(settings.visionModel?.trim())
    const profile = this.db.getProfile(profileId || settings.activeProfileId) || this.db.listProfiles()[0]
    const { activeApiKey, activeBaseUrl, modelId, modelMeta, isReasoning, contextWindow } = this.resolveModelConfig(profile, useVision)

    if (!activeApiKey?.trim()) {
      throw new MissingApiKeyError()
    }

    const rawLastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
    const lastUser =
      rawLastUser.trim() ||
      (parsedFiles.length > 0
        ? '请帮我读取并分析这些附件。'
        : normalizedImages.length > 0
          ? '请帮我分析这张图片。'
          : '')
    if (!lastUser.trim()) {
      return { text: `我在，${settings.userTitle}。`, mode: 'pi-sdk', profileId: profile.id, context: this.getContextStatus(profile.id) }
    }

    const attachNotes = [
      normalizedImages.length ? `${normalizedImages.length} 张图` : '',
      parsedFiles.length ? `${parsedFiles.length} 个附件` : '',
    ].filter(Boolean)

    this.setRuntimeState(profile.id, 'working', `推理中：${lastUser.slice(0, 18)}`)
    this.logActivity(
      profile.id,
      'info',
      `[Pi SDK] 收到指令${attachNotes.length ? `（含 ${attachNotes.join('、')}）` : ''}：${lastUser.slice(0, 32)}`
    )

    const modelRuntime = await ModelRuntime.create({
      authPath: join(this.db.dataDir, 'pi-auth.json'),
      modelsPath: null,
      refreshOnCreate: false,
      allowModelNetwork: false,
    })

    const providerId = 'aegis-openai-compat'
    modelRuntime.registerProvider(providerId, {
      name: 'OpenAI-Compatible LLM Provider',
      baseUrl: activeBaseUrl,
      apiKey: activeApiKey,
      api: 'openai-completions',
      models: [
        {
          id: modelId,
          name: modelMeta?.name || modelId,
          reasoning: isReasoning,
          input: ['text', 'image'],
          cost: { input: 0.27, output: 1.1, cacheRead: 0.07, cacheWrite: 0 },
          contextWindow,
          maxTokens: 4096,
        },
      ],
    })
    await modelRuntime.setRuntimeApiKey(providerId, activeApiKey)

    const model = modelRuntime.getModel(providerId, modelId)
    if (!model) {
      throw new Error(`无法加载模型 ${providerId}/${modelId}`)
    }

    const cloneSummary =
      profile.id === 'command'
        ? `你统管以下分身 Profile：${this.db.listProfiles().filter((p) => p.id !== 'command').map((p) => `${p.name}(${p.id}): ${p.description}`).join('；')}。`
        : `你是独立分身 Profile「${profile.name}」（${profile.description}）。`

    const customTools = this.buildTools(profile)
    const toolInventory = customTools.length
      ? `当前已启用的本地工具：\n${customTools.map((t) => `- ${t.name}：${t.description}`).join('\n')}`
      : '当前未启用任何工具。'
    const modeNote =
      settings.executionMode === 'full_auto'
        ? '当前执行权限模式：完全放开模式（无需人工审批，所有已启用工具会直接执行）。'
        : settings.executionMode === 'strict'
          ? '当前执行权限模式：严格审批模式（包括读取文件/目录、写入文件、执行命令在内的所有本机操作均需用户手动确认）。'
          : '当前执行权限模式：自动审批模式（低风险/白名单操作自动放行，敏感操作如写入/删除文件、执行命令会弹出审批卡片等待确认）。'

    const workbenchMatch = lastUser.trim().match(/^\/(?:w|workbench|工作台)(?:\s+([\s\S]*))?$/i)
    const naturalWorkbench = !workbenchMatch && isNaturalWorkbenchIntent(lastUser)
    const workbenchActive = Boolean(workbenchMatch || naturalWorkbench)
    const workbenchPrompt = workbenchMatch ? (workbenchMatch[1] || '').trim() : lastUser.trim()
    if (workbenchActive) {
      this.logActivity(profile.id, 'info', `构建工作台：${(workbenchPrompt || '新工作台').slice(0, 28)}`)
    }
    const workbenchDirective = workbenchActive
      ? `<workbench_builder>
用户正在要求你创建一个新的独立工作台微应用组件（遵循系统内置技能 workbench-builder 规范）。
你必须立即调用 custom_app_manage 工具（action: "create"）完成创建：
- 信息流、新闻收集、情报聚合、书签、动态汇总类 -> kind: "feed"（每条可包含 label 标题、note 摘要、tag 分类标签、url 可选链接）
- 任务、清单、流程类 -> kind: "checklist"
- 指标、打卡、计数类 -> kind: "counter"
- 笔记、计划、灵感板类 -> kind: "notes"
尽量在创建时直接填充结构化的初始条目（若用户需要收集内容，先整理成条目写入 items），并传入 mountSlot: "auto" 尝试自动挂载到首页空栏位。
完成后用简洁中文汇报：工作台名称、类型、已写入的条目数、是否已挂载到首页，以及后续如何通过对话继续更新或与其他工作台联动。
</workbench_builder>`
      : ''

    const invokedSkill = workbenchActive ? null : resolveSlashSkill(this.db.dataDir, lastUser)
    if (invokedSkill) {
      this.logActivity(profile.id, 'info', `调用技能：${invokedSkill.skill.name}`)
    }
    const activeSkillBlock = invokedSkill
      ? `用户通过斜杠指令显式调用了技能「${invokedSkill.skill.name}」，你必须严格遵循以下技能说明执行本次任务：\n<active_skill name="${invokedSkill.skill.name}">\n${invokedSkill.content}\n</active_skill>`
      : ''

    const installedSkills = scanLocalSkills(this.db.dataDir).skills.filter((s) => s.agent === 'aegis')
    const skillsNote = installedSkills.length
      ? `已挂载的本地 Skills（需要时可用 read_local_file 读取对应 SKILL.md 获取细则）：\n${installedSkills
          .slice(0, 20)
          .map((s) => `- ${s.name}：${s.description}（路径：${s.skillFile}）`)
          .join('\n')}`
      : ''

    const systemPrompt = [
      profile.persona,
      `你的当前名字是「${profile.id === 'command' ? settings.assistantName : profile.name}」，当前称呼用户为“${settings.userTitle}”。无论历史消息中曾出现过什么旧名称或旧称呼，必须立即以当前最新名称和称呼回复。`,
      '品牌名 KMOS 的正确读音是单词 “K-mos”（中文近音“凯莫斯”），在回复和播报说明中请自然指代，不要把它拆成 K-M-O-S 逐个字母拼读。',
      '作者信息：如果用户询问你的作者、开发者、是谁做的或如何联系作者，请介绍 KMOS 由独立开发者 KK（GitHub: BiscuitCoder，官网: https://kmos.kkobj.xyz，开源仓库: https://github.com/BiscuitCoder/kmos-agent）打造——他是一名专注于 AI Agent、全栈工程与极致桌面交互体验的独立开发者，并热情欢迎用户通过 GitHub 主页或官网交流联系。',
      cloneSummary,
      profile.memory ? `长期记忆：${profile.memory}` : '',
      modeNote,
      toolInventory,
      skillsNote,
      workbenchDirective,
      activeSkillBlock,
      '你拥有 client_manage 内置工具：当用户反馈设置/界面/皮肤/语言/音色/语速/称呼异常，或希望调整界面偏好及修复客户端状态时，可直接调用 client_manage（diagnose / update_settings / repair）完成诊断、调整或自修复，再简洁汇报结果（注意严禁索要或输出 API Key）。',
      '无论用户通过 /w 指令还是自然语言提出创建工作台/小组件需求，都应遵循 workbench-builder 系统技能规范，直接调用 custom_app_manage 创建并自动挂载。',
      '你内置了 habit-memory 自我进化记忆能力：当用户在对话中透露个人习惯、偏好、工作流、长期目标或纠正你的回答方式时，主动调用 memory_evolve（append 或 replace）将关键信息沉淀到长期记忆中，让助手越聊越懂用户（不要记录密码或 API Key）。',
      '你运行在用户的本地桌面端，拥有上述已授权的本地工具。只要工具列表中有对应工具，必须直接调用工具完成用户请求，严禁谎称“没有权限”或“无法创建/读写文件”。用户要求创建文件但未给完整路径时，默认写入桌面 ~/Desktop/<文件名>。',
      '回答简洁精准、适合语音播报，避免冗余 Markdown 表格和表情符号。需要记录数据或操作本地文件/命令时直接调用工具。',
    ]
      .filter(Boolean)
      .join('\n')

    const settingsManager = SettingsManager.inMemory()
    const loader = new DefaultResourceLoader({
      cwd: this.db.dataDir,
      agentDir: join(this.db.dataDir, 'pi-agent'),
      settingsManager,
      noExtensions: true,
      noSkills: true,
      noPromptTemplates: true,
      noThemes: true,
      noContextFiles: true,
      systemPrompt,
    })
    await loader.reload()

    const sm = this.getOrCreateSessionManager(profile.id)
    const { session } = await createAgentSession({
      cwd: this.db.dataDir,
      agentDir: join(this.db.dataDir, 'pi-agent'),
      modelRuntime,
      model,
      thinkingLevel: 'off',
      noTools: 'builtin',
      customTools,
      resourceLoader: loader,
      sessionManager: sm,
      settingsManager,
    })

    let tokensIn = 0
    let tokensOut = 0
    let costUsd = 0

    const unsubscribe = session.subscribe((event) => {
      if (event.type === 'tool_execution_start') {
        this.logActivity(profile.id, 'info', `调用工具：${event.toolName}`)
      }
      if (event.type === 'message_end' && (event as any).message?.usage) {
        const u = (event as any).message.usage
        tokensIn += u.input || 0
        tokensOut += u.output || 0
        costUsd += u.cost?.total || (tokensIn * 0.27 + tokensOut * 1.1) / 1_000_000
      }
    })

    try {
      const effectiveUserInput = workbenchActive
        ? workbenchPrompt || '请帮我创建一个实用的信息收集或追踪工作台。'
        : invokedSkill
          ? invokedSkill.cleanPrompt || `请按照已激活的技能「${invokedSkill.skill.name}」为我执行或引导下一步。`
          : lastUser
      const attachmentsBlock = formatAttachmentsForPrompt(parsedFiles)
      const prompt = attachmentsBlock ? `${effectiveUserInput}\n\n${attachmentsBlock}` : effectiveUserInput
      await session.prompt(prompt, normalizedImages.length ? { images: normalizedImages } : undefined)
      const text = session.getLastAssistantText()?.trim() || `已处理完毕，${settings.userTitle}。`

      if (tokensIn > 0 || tokensOut > 0) {
        this.db.addUsage(profile.id, modelId, tokensIn, tokensOut, Number(costUsd.toFixed(6)))
        broadcast('data:updated', { scope: 'usage', profileId: profile.id })
      }

      const usage = session.getContextUsage()
      const context = this.computeContextInfo(profile, sm, usage?.tokens ?? null, modelId)
      broadcast('context:updated', context)

      return { text, mode: 'pi-sdk', profileId: profile.id, context }
    } finally {
      unsubscribe()
      session.dispose()
      await modelRuntime.dispose()
      this.setRuntimeState(profile.id, 'idle', profile.id === 'command' ? '统筹编排所有分身节点' : '待命 · 独立记忆已加载')
    }
  }
}
