import { existsSync } from 'node:fs'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { streamSSE } from 'hono/streaming'
import { WorkbenchDB, type AvailableModel } from './db'
import { ApprovalGate } from './approvals'
import { MissingApiKeyError, PiWorkbenchEngine } from './piEngine'
import { broadcast, subscribeEvents } from './events'
import { synthesizeSpeech, transcribeAudio } from './voice'
import { getHostTelemetry } from './telemetry'
import {
  importSkillToAegis,
  installFromSkillHub,
  scanLocalSkills,
  searchSkillHub,
  uninstallAegisSkill,
} from './skills'

const NON_CHAT_MODEL_RE = /(embedding|whisper|tts-|dall-e|moderation|rerank|bge-|text-embedding|audio-)/i
const REASONING_MODEL_RE = /(reasoner|deepseek-r1|\bo1\b|\bo3\b|\bo4\b|thinking)/i

function isLocalBaseUrl(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl)
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1'
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(baseUrl)
  }
}

async function fetchProviderModels(baseUrl: string, apiKey: string): Promise<AvailableModel[]> {
  const clean = baseUrl.trim().replace(/\/+$/, '')
  const candidates = [clean.endsWith('/models') ? clean : `${clean}/models`]
  if (!clean.endsWith('/models') && !clean.endsWith('/v1')) {
    candidates.push(`${clean}/v1/models`)
  }

  const headers: Record<string, string> = {}
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`
  }

  let lastStatus = 0
  let rawJson: any = null
  for (let i = 0; i < candidates.length; i++) {
    const url = candidates[i]
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(12000),
    })
    if (res.ok) {
      rawJson = await res.json()
      break
    }
    lastStatus = res.status
    if (res.status !== 404 || i === candidates.length - 1) {
      throw new Error(`HTTP ${res.status}`)
    }
  }

  if (!rawJson) {
    throw new Error(lastStatus ? `HTTP ${lastStatus}` : '无有效响应')
  }

  const list: any[] = Array.isArray(rawJson)
    ? rawJson
    : Array.isArray(rawJson.data)
      ? rawJson.data
      : Array.isArray(rawJson.models)
        ? rawJson.models
        : []

  const seen = new Set<string>()
  const normalized: AvailableModel[] = []

  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const rawId = typeof item.id === 'string' ? item.id : typeof item.name === 'string' ? item.name : ''
    const id = rawId.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)

    const rawName = typeof item.name === 'string' ? item.name.trim() : ''
    const ownedBy =
      typeof item.owned_by === 'string'
        ? item.owned_by
        : typeof item.ownedBy === 'string'
          ? item.ownedBy
          : undefined
    const ctxCandidate = Number(item.context_length || item.context_window || item.max_context_length || 0)
    const contextWindow = Number.isInteger(ctxCandidate) && ctxCandidate > 0 ? ctxCandidate : undefined
    const reasoning = Boolean(item.reasoning) || REASONING_MODEL_RE.test(id)

    const model: AvailableModel = { id }
    if (rawName && rawName !== id) model.name = rawName
    if (ownedBy) model.ownedBy = ownedBy
    if (contextWindow) model.contextWindow = contextWindow
    if (reasoning) model.reasoning = true
    normalized.push(model)
  }

  const chatModels = normalized.filter((m) => !NON_CHAT_MODEL_RE.test(m.id))
  const finalModels = (chatModels.length > 0 ? chatModels : normalized)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 150)

  return finalModels
}

export function createApp(customDataDir?: string) {
  const db = new WorkbenchDB(customDataDir)
  const approvalGate = new ApprovalGate(db)
  const engine = new PiWorkbenchEngine(db, approvalGate)
  const authToken = process.env.AEGIS_TOKEN || ''

  const app = new Hono()

  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) return 'http://localhost:5173'
        if (
          /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin) ||
          origin.startsWith('tauri://') ||
          /^https?:\/\/tauri\.localhost$/.test(origin)
        ) {
          return origin
        }
        return ''
      },
      allowHeaders: ['Content-Type', 'Authorization', 'X-Aegis-Token'],
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    })
  )

  // Security guard for desktop sidecar mode when AEGIS_TOKEN is injected by Tauri
  app.use('/api/*', async (c, next) => {
    if (!authToken || c.req.path === '/api/health') return next()
    const header = c.req.header('X-Aegis-Token') || c.req.header('Authorization')?.replace(/^Bearer\s+/i, '') || c.req.query('token')
    if (header !== authToken) {
      return c.json({ error: 'Unauthorized sidecar access' }, 401)
    }
    return next()
  })

  const sanitizeSettings = () => {
    const s = db.getSettings()
    return {
      ...s,
      hasDeepseekKey: Boolean(s.deepseekApiKey),
      hasVisionKey: Boolean(s.visionApiKey),
      hasMinimaxKey: Boolean(s.minimaxApiKey),
      deepseekApiKey: s.deepseekApiKey ? '••••••••' : '',
      visionApiKey: s.visionApiKey ? '••••••••' : '',
      minimaxApiKey: s.minimaxApiKey ? '••••••••' : '',
    }
  }

  app.get('/api/health', (c) => c.json({ ok: true, engine: 'pi-sdk', version: '0.1.0' }))
  app.get('/api/telemetry', (c) => c.json(getHostTelemetry()))

  app.get('/api/bootstrap', (c) => {
    const settings = db.getSettings()
    const profileId = c.req.query('profileId') || settings.activeProfileId
    const profiles = db.listProfiles()
    const commandProfile = profiles.find((p) => p.id === 'command') || profiles[0]
    const mountedCustomIds = new Set<string>()
    for (const slot of commandProfile?.slots || []) {
      if (typeof slot === 'string' && slot.startsWith('custom:')) {
        mountedCustomIds.add(slot.slice('custom:'.length))
      }
    }
    return c.json({
      settings: sanitizeSettings(),
      profiles,
      todos: db.listTodos(profileId),
      notes: db.listNotes(profileId),
      finance: db.listFinance(profileId),
      customApps: db.listCustomAppSummaries({ profileId, previewLimit: 5, fullIds: mountedCustomIds }),
      allCustomApps: db.listCustomAppSummaries({ previewLimit: 5, fullIds: mountedCustomIds }),
      agents: engine.getAgents(),
      approvals: db.listApprovals(),
      schedules: db.listSchedules(),
      usage: db.getUsageSummary(),
      activity: db.listActivity(35),
      artifacts: db.listArtifacts(50),
      context: engine.getContextStatus(profileId),
      chatHistory: engine.getSessionHistory(profileId),
    })
  })

  app.get('/api/events', (c) => {
    return streamSSE(c, async (stream) => {
      await stream.writeSSE({ event: 'connected', data: JSON.stringify({ ok: true }) })
      const unsub = subscribeEvents((evt) => {
        stream.writeSSE({ event: evt.event, data: JSON.stringify(evt.data) }).catch(() => {})
      })
      const keepAlive = setInterval(() => {
        stream.writeSSE({ event: 'ping', data: '{}' }).catch(() => {})
      }, 15000)
      c.req.raw.signal.addEventListener('abort', () => {
        clearInterval(keepAlive)
        unsub()
      })
      await new Promise((resolve) => c.req.raw.signal.addEventListener('abort', resolve))
    })
  })

  // Chat powered 100% by Pi SDK (requires real LLM API Key)
  app.post('/api/chat', async (c) => {
    const body = (await c.req.json()) as {
      messages: Array<{ role: 'user' | 'assistant'; content: string }>
      profileId?: string
      images?: Array<{ data: string; mimeType: string; name?: string }>
      files?: Array<{ name: string; mimeType?: string; data: string; size?: number }>
    }
    if (!Array.isArray(body?.messages) || !body.messages.length) {
      return c.json({ error: 'INVALID_INPUT', message: '对话消息不能为空' }, 400)
    }
    try {
      const result = await engine.chat(body.messages, body.profileId, body.images, body.files)
      return c.json(result)
    } catch (error) {
      if (error instanceof MissingApiKeyError) {
        return c.json({ error: error.code, message: error.message }, 400)
      }
      const msg = error instanceof Error ? error.message : String(error)
      const log = db.addActivity(body.profileId || 'command', 'alert', `对话引擎错误：${msg}`)
      broadcast('activity:new', log)
      return c.json({ error: 'ENGINE_ERROR', message: msg }, 502)
    }
  })

  app.get('/api/chat/context', (c) => {
    const profileId = c.req.query('profileId') || db.getSettings().activeProfileId
    return c.json(engine.getContextStatus(profileId))
  })

  app.get('/api/chat/history', (c) => {
    const profileId = c.req.query('profileId') || db.getSettings().activeProfileId
    return c.json(engine.getSessionHistory(profileId))
  })

  app.post('/api/chat/new', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { profileId?: string }
    const context = engine.newSession(body?.profileId)
    return c.json({ ok: true, context })
  })

  app.post('/api/chat/reload', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { profileId?: string }
    const result = engine.reloadSession(body?.profileId)
    return c.json(result)
  })

  app.post('/api/chat/compact', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { profileId?: string; instructions?: string }
    try {
      const result = await engine.compactSession(body?.profileId, body?.instructions)
      return c.json(result)
    } catch (error) {
      if (error instanceof MissingApiKeyError) {
        return c.json({ error: error.code, message: error.message }, 400)
      }
      const msg = error instanceof Error ? error.message : String(error)
      const log = db.addActivity(body?.profileId || 'command', 'alert', `上下文压缩失败：${msg}`)
      broadcast('activity:new', log)
      return c.json({ error: 'COMPACT_ERROR', message: msg }, 502)
    }
  })

  // Fetch available models for any OpenAI-compatible LLM provider
  app.post('/api/settings/models', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      apiKey?: string
      deepseekApiKey?: string
      baseUrl?: string
      deepseekBaseUrl?: string
      persist?: boolean
    }
    const saved = db.getSettings()
    const rawKey = (body.apiKey ?? body.deepseekApiKey ?? '').trim()
    const apiKey = rawKey && rawKey !== '••••••••' ? rawKey : saved.deepseekApiKey
    const baseUrl = (body.baseUrl || body.deepseekBaseUrl || saved.deepseekBaseUrl || 'https://api.deepseek.com')
      .trim()
      .replace(/\/+$/, '')

    if (!apiKey && !isLocalBaseUrl(baseUrl)) {
      return c.json({ ok: false, message: '请先填写模型 API Key' }, 400)
    }

    try {
      const models = await fetchProviderModels(baseUrl, apiKey)
      if (body.persist !== false) {
        db.updateSettings({ availableModels: models })
        broadcast('settings:updated', sanitizeSettings())
      }
      return c.json({
        ok: true,
        models,
        count: models.length,
        message: `已获取 ${models.length} 个可用模型`,
      })
    } catch (e) {
      return c.json(
        {
          ok: false,
          message: `获取模型列表失败：${e instanceof Error ? e.message : String(e)}`,
        },
        502
      )
    }
  })

  // Test API connectivity for any OpenAI-compatible LLM provider
  app.post('/api/settings/test-connection', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      apiKey?: string
      deepseekApiKey?: string
      baseUrl?: string
      deepseekBaseUrl?: string
      model?: string
      deepseekModel?: string
    }
    const saved = db.getSettings()
    const rawKey = (body.apiKey ?? body.deepseekApiKey ?? '').trim()
    const apiKey = rawKey && rawKey !== '••••••••' ? rawKey : saved.deepseekApiKey
    const baseUrl = (body.baseUrl || body.deepseekBaseUrl || saved.deepseekBaseUrl || 'https://api.deepseek.com')
      .trim()
      .replace(/\/+$/, '')
    const model = (body.model || body.deepseekModel || saved.deepseekModel || 'deepseek-chat').trim()

    if (!apiKey && !isLocalBaseUrl(baseUrl)) {
      return c.json({ ok: false, message: '请先填写 API Key' }, 400)
    }

    const candidates = [`${baseUrl}/chat/completions`]
    if (!baseUrl.endsWith('/v1')) {
      candidates.push(`${baseUrl}/v1/chat/completions`)
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`
    }

    try {
      let lastStatus = 0
      for (let i = 0; i < candidates.length; i++) {
        const res = await fetch(candidates[i], {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            max_tokens: 8,
            messages: [{ role: 'user', content: 'ping' }],
          }),
          signal: AbortSignal.timeout(12000),
        })
        if (res.ok) {
          return c.json({ ok: true, message: `连接成功：${model} 响应正常` })
        }
        lastStatus = res.status
        if (res.status !== 404 || i === candidates.length - 1) {
          return c.json({ ok: false, message: `连接失败：HTTP ${res.status}` }, 502)
        }
      }
      return c.json({ ok: false, message: `连接失败：HTTP ${lastStatus}` }, 502)
    } catch (e) {
      return c.json({ ok: false, message: `连接异常：${e instanceof Error ? e.message : String(e)}` }, 502)
    }
  })

  // Voice endpoints (MiniMax ASR/TTS with graceful fallback flag)
  app.post('/api/voice/listen', async (c) => {
    const buf = await c.req.arrayBuffer()
    const result = await transcribeAudio(db, buf)
    return c.json(result, result.error && !result.fallback ? 400 : 200)
  })

  app.post('/api/voice/speak', async (c) => {
    const body = (await c.req.json()) as { text: string; voiceId?: string; speed?: number; pitch?: number }
    if (!body?.text) return c.json({ error: '朗读内容为空' }, 400)
    const result = await synthesizeSpeech(db, body.text, body)
    if (result.fallback || !result.audio) {
      return c.json({ fallback: true }, 200)
    }
    return new Response(result.audio, {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    })
  })

  // Settings
  app.patch('/api/settings', async (c) => {
    const patch = (await c.req.json()) as Record<string, any>
    // Do not overwrite real API keys with mask placeholder
    if (patch.deepseekApiKey === '••••••••') delete patch.deepseekApiKey
    if (patch.visionApiKey === '••••••••') delete patch.visionApiKey
    if (patch.minimaxApiKey === '••••••••') delete patch.minimaxApiKey
    db.updateSettings(patch)
    const safe = sanitizeSettings()
    broadcast('settings:updated', safe)
    return c.json(safe)
  })

  // Profiles CRUD
  app.get('/api/profiles', (c) => c.json(db.listProfiles()))
  app.post('/api/profiles', async (c) => {
    const body = await c.req.json()
    if (!body?.name) return c.json({ error: '空间名称不能为空' }, 400)
    const profile = db.createProfile(body)
    broadcast('data:updated', { scope: 'profiles', profileId: profile.id })
    return c.json(profile, 201)
  })
  app.patch('/api/profiles/:id', async (c) => {
    const updated = db.updateProfile(c.req.param('id'), await c.req.json())
    if (!updated) return c.json({ error: '未找到空间' }, 404)
    broadcast('data:updated', { scope: 'profiles', profileId: updated.id })
    return c.json(updated)
  })
  app.delete('/api/profiles/:id', (c) => {
    const ok = db.deleteProfile(c.req.param('id'))
    if (!ok) return c.json({ error: '默认总控空间不可删除或不存在' }, 400)
    broadcast('data:updated', { scope: 'profiles' })
    return c.json({ ok: true })
  })

  // Todos CRUD
  app.get('/api/todos', (c) => c.json(db.listTodos(c.req.query('profileId'))))
  app.post('/api/todos', async (c) => {
    const body = await c.req.json()
    if (!body?.title) return c.json({ error: '内容不能为空' }, 400)
    const item = db.addTodo(body)
    broadcast('data:updated', { scope: 'todos', profileId: item.profile_id })
    return c.json(item, 201)
  })
  app.patch('/api/todos/:id', async (c) => {
    const item = db.updateTodo(c.req.param('id'), await c.req.json())
    if (!item) return c.json({ error: '未找到待办' }, 404)
    broadcast('data:updated', { scope: 'todos', profileId: item.profile_id })
    return c.json(item)
  })
  app.delete('/api/todos/:id', (c) => {
    db.deleteTodo(c.req.param('id'))
    broadcast('data:updated', { scope: 'todos' })
    return c.json({ ok: true })
  })

  // Notes CRUD
  app.get('/api/notes', (c) => c.json(db.listNotes(c.req.query('profileId'))))
  app.post('/api/notes', async (c) => {
    const body = await c.req.json()
    if (!body?.title) return c.json({ error: '标题不能为空' }, 400)
    const item = db.addNote(body)
    broadcast('data:updated', { scope: 'notes', profileId: item.profile_id })
    return c.json(item, 201)
  })
  app.patch('/api/notes/:id', async (c) => {
    const item = db.updateNote(c.req.param('id'), await c.req.json())
    if (!item) return c.json({ error: '未找到备忘' }, 404)
    broadcast('data:updated', { scope: 'notes', profileId: item.profile_id })
    return c.json(item)
  })
  app.delete('/api/notes/:id', (c) => {
    db.deleteNote(c.req.param('id'))
    broadcast('data:updated', { scope: 'notes' })
    return c.json({ ok: true })
  })

  // Finance CRUD
  app.get('/api/finance', (c) => c.json(db.listFinance(c.req.query('profileId'))))
  app.post('/api/finance', async (c) => {
    const body = await c.req.json()
    const item = db.addFinance(body)
    broadcast('data:updated', { scope: 'finance', profileId: item.profile_id })
    return c.json(item, 201)
  })
  app.delete('/api/finance/:id', (c) => {
    db.deleteFinance(c.req.param('id'))
    broadcast('data:updated', { scope: 'finance' })
    return c.json({ ok: true })
  })

  // Custom Micro-Apps CRUD
  app.get('/api/custom-apps', (c) => c.json(db.listCustomApps(c.req.query('profileId'))))
  app.get('/api/custom-apps/:id', (c) => {
    const appItem = db.getCustomApp(c.req.param('id'))
    if (!appItem) return c.json({ error: '未找到微应用' }, 404)
    return c.json(appItem)
  })
  app.post('/api/custom-apps', async (c) => {
    const body = await c.req.json()
    if (!body?.name) return c.json({ error: '微应用名称不能为空' }, 400)
    const appItem = db.createCustomApp(body)
    broadcast('data:updated', { scope: 'custom_apps', profileId: appItem.profile_id, appId: appItem.id })
    return c.json(appItem, 201)
  })
  app.patch('/api/custom-apps/:id', async (c) => {
    const appItem = db.updateCustomApp(c.req.param('id'), await c.req.json())
    if (!appItem) return c.json({ error: '未找到微应用' }, 404)
    broadcast('data:updated', { scope: 'custom_apps', profileId: appItem.profile_id, appId: appItem.id })
    return c.json(appItem)
  })
  app.delete('/api/custom-apps/:id', (c) => {
    const id = c.req.param('id')
    db.deleteCustomApp(id)
    broadcast('data:updated', { scope: 'custom_apps', appId: id })
    return c.json({ ok: true })
  })

  // Approvals
  app.get('/api/approvals', (c) => c.json(db.listApprovals()))
  app.post('/api/approvals/:id/decide', async (c) => {
    const body = (await c.req.json()) as { approved: boolean; always?: boolean }
    const updated = approvalGate.decide(c.req.param('id'), Boolean(body?.approved), Boolean(body?.always))
    if (!updated) return c.json({ error: '未找到审批记录' }, 404)
    return c.json(updated)
  })

  // Schedules
  app.get('/api/schedules', (c) => c.json(db.listSchedules()))
  app.post('/api/schedules', async (c) => {
    const body = await c.req.json()
    if (!body?.name) return c.json({ error: '计划名称不能为空' }, 400)
    const item = db.addSchedule(body)
    broadcast('data:updated', { scope: 'schedules' })
    return c.json(item, 201)
  })
  app.patch('/api/schedules/:id', async (c) => {
    const body = (await c.req.json()) as { enabled: boolean }
    const item = db.toggleSchedule(c.req.param('id'), Boolean(body?.enabled))
    if (!item) return c.json({ error: '未找到计划' }, 404)
    broadcast('data:updated', { scope: 'schedules' })
    return c.json(item)
  })
  app.delete('/api/schedules/:id', (c) => {
    db.deleteSchedule(c.req.param('id'))
    broadcast('data:updated', { scope: 'schedules' })
    return c.json({ ok: true })
  })

  app.get('/api/usage', (c) => c.json(db.getUsageSummary()))
  app.get('/api/activity', (c) => c.json(db.listActivity(50)))

  // Artifacts CRUD & Open
  app.get('/api/artifacts', (c) => c.json(db.listArtifacts(50)))
  app.delete('/api/artifacts/:id', (c) => {
    db.deleteArtifact(c.req.param('id'))
    broadcast('data:updated', { scope: 'artifacts' })
    return c.json({ ok: true })
  })
  app.post('/api/artifacts/open', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { path?: string; reveal?: boolean }
    const targetPath = (body.path || '').trim()
    if (!targetPath || !existsSync(targetPath)) {
      return c.json({ ok: false, error: '文件不存在或已被移动' }, 404)
    }
    try {
      const cmd = process.platform === 'darwin'
        ? (body.reveal ? ['open', '-R', targetPath] : ['open', targetPath])
        : process.platform === 'win32'
          ? ['explorer', body.reveal ? `/select,${targetPath}` : targetPath]
          : ['xdg-open', targetPath]
      Bun.spawn(cmd, { stdout: 'ignore', stderr: 'ignore' })
      return c.json({ ok: true })
    } catch (e) {
      return c.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500)
    }
  })

  // Skills: local scan across agents + SkillHub discovery/install
  app.get('/api/skills/local', (c) => c.json(scanLocalSkills(db.dataDir)))
  app.post('/api/skills/local/import', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { sourceDir?: string; slug?: string }
    if (!body?.sourceDir) return c.json({ error: '缺少源目录路径' }, 400)
    try {
      const skill = importSkillToAegis(db.dataDir, body.sourceDir, body.slug)
      const log = db.addActivity('command', 'info', `导入本地 Skill：${skill.name}`)
      broadcast('activity:new', log)
      broadcast('data:updated', { scope: 'skills' })
      return c.json({ ok: true, skill })
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400)
    }
  })
  app.delete('/api/skills/local/:slug', (c) => {
    try {
      const ok = uninstallAegisSkill(db.dataDir, c.req.param('slug'))
      if (!ok) return c.json({ error: '未找到该 Skill' }, 404)
      broadcast('data:updated', { scope: 'skills' })
      return c.json({ ok: true })
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400)
    }
  })
  app.get('/api/skills/hub/search', async (c) => {
    const q = c.req.query('q') || ''
    const page = Number(c.req.query('page') || 1)
    const pageSize = Number(c.req.query('pageSize') || 6)
    const result = await searchSkillHub(q, page, pageSize)
    return c.json(result)
  })
  app.post('/api/skills/hub/install', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      slug?: string
      name?: string
      description?: string
      fetchUrl?: string
      installRef?: string
      content?: string
    }
    if (!body?.slug && !body?.name) return c.json({ error: '缺少 Skill 标识' }, 400)
    try {
      const skill = await installFromSkillHub(db.dataDir, {
        slug: body.slug || body.name || '',
        name: body.name,
        description: body.description,
        fetchUrl: body.fetchUrl,
        installRef: body.installRef,
        content: body.content,
      })
      const log = db.addActivity('command', 'info', `安装 SkillHub 技能：${skill.name}`)
      broadcast('activity:new', log)
      broadcast('data:updated', { scope: 'skills' })
      return c.json({ ok: true, skill })
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 500)
    }
  })

  return { app, db, approvalGate, engine }
}

if (import.meta.main) {
  const port = Number(process.env.AEGIS_PORT || 4318)
  const { app } = createApp()
  Bun.serve({
    hostname: '127.0.0.1',
    port,
    fetch: app.fetch,
    idleTimeout: 120,
  })
  console.log(`[KMOS Sidecar] Pi-powered workbench listening on http://127.0.0.1:${port}`)
}
