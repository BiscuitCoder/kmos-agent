import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from './index'
import { WorkbenchDB } from './db'
import { ensureBuiltinSystemSkills, importSkillToAegis, resolveSlashSkill, scanLocalSkills, uninstallAegisSkill } from './skills'
import { isNaturalWorkbenchIntent } from './piEngine'

function safeRm(dir: string) {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  } catch (err: any) {
    if (err?.code !== 'EBUSY' && err?.code !== 'EPERM') throw err
  }
}

function makeTestEnv() {
  const dir = mkdtempSync(join(tmpdir(), 'aegis-test-'))
  const env = createApp(dir)
  return {
    ...env,
    cleanup: () => {
      env.db.db.close()
      safeRm(dir)
    },
  }
}

describe('KMOS Sidecar', () => {
  test('seeds master + sub-profiles with clean Remix icon keys (no emojis)', () => {
    const { db, cleanup } = makeTestEnv()
    try {
      const profiles = db.listProfiles()
      expect(profiles.length).toBeGreaterThanOrEqual(4)
      expect(profiles.every((p) => /^[a-z0-9-]+$/.test(p.icon))).toBe(true)
      const command = profiles.find((p) => p.id === 'command')
      expect(command).toBeTruthy()
      expect(command!.tools.includes('delegate')).toBe(true)
      expect(command!.tools.includes('fs_read')).toBe(true)
      expect(command!.tools.includes('fs_write')).toBe(true)
      expect(command!.tools.includes('bash')).toBe(true)
      const apps = db.listCustomApps()
      expect(apps.length).toBeGreaterThan(0)
      expect(apps.every((a) => /^[a-z0-9-]+$/.test(a.icon))).toBe(true)
    } finally {
      cleanup()
    }
  })

  test('returns 400 MISSING_API_KEY when no LLM API key is configured', async () => {
    const { app, cleanup } = makeTestEnv()
    try {
      const res = await app.request('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: '你好' }], profileId: 'command' }),
      })
      expect(res.status).toBe(400)
      const json = (await res.json()) as { error: string }
      expect(json.error).toBe('MISSING_API_KEY')
    } finally {
      cleanup()
    }
  })

  test('persists profile soul, memory, and tools edits', async () => {
    const { app, db, cleanup } = makeTestEnv()
    try {
      const res = await app.request('/api/profiles/work', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: '你是极度严谨的产品总监分身',
          memory: 'Q4 核心目标：完成桌面端商业化首发',
          tools: ['todo', 'notes'],
        }),
      })
      expect(res.status).toBe(200)
      const updated = db.getProfile('work')
      expect(updated?.persona).toBe('你是极度严谨的产品总监分身')
      expect(updated?.memory).toBe('Q4 核心目标：完成桌面端商业化首发')
      expect(updated?.tools).toEqual(['todo', 'notes'])
    } finally {
      cleanup()
    }
  })

  test('approval gate resolves pending request and records always-allow rule', async () => {
    const { db, approvalGate, cleanup } = makeTestEnv()
    try {
      const pendingPromise = approvalGate.request({
        agent_id: 'work',
        type: 'FILE_WRITE',
        risk: 'LOW',
        title: '测试写入',
        sub: 'test',
        body: { path: '~/Desktop/test.md' },
        why: 'testing',
        rule: '测试自动放行规则',
      })
      const pending = db.listApprovals('pending').find((a) => a.title === '测试写入')
      expect(pending).toBeTruthy()
      approvalGate.decide(pending!.id, true, true)
      const outcome = await pendingPromise
      expect(outcome.approved).toBe(true)
      expect(db.getSettings().autoRules.some((r) => r.rule === '测试自动放行规则' && r.mode === 'auto')).toBe(true)
    } finally {
      cleanup()
    }
  })

  test('migrates legacy command/work/life profiles to include local tools', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aegis-migrate-'))
    try {
      const db1 = new WorkbenchDB(dir)
      // Simulate a legacy DB before v2 migration
      db1.db.prepare(`UPDATE profiles SET tools_json=? WHERE id='command'`).run(JSON.stringify(['todo', 'notes', 'delegate']))
      db1.db.prepare(`UPDATE profiles SET tools_json=? WHERE id='work'`).run(JSON.stringify(['todo', 'notes', 'export_desktop']))
      db1.db.prepare(`DELETE FROM settings WHERE key='migrated_v2_local_tools'`).run()
      db1.db.close()

      const db2 = new WorkbenchDB(dir)
      const cmd = db2.getProfile('command')!
      const work = db2.getProfile('work')!
      expect(cmd.tools).toContain('fs_read')
      expect(cmd.tools).toContain('fs_write')
      expect(cmd.tools).toContain('bash')
      expect(work.tools).toContain('fs_read')
      expect(work.tools).toContain('fs_write')
      // After migration, manual removals are preserved on restart
      db2.updateProfile('command', { tools: ['todo'] })
      db2.db.close()

      const db3 = new WorkbenchDB(dir)
      expect(db3.getProfile('command')!.tools).toEqual(['todo'])
      db3.db.close()
    } finally {
      safeRm(dir)
    }
  })

  test('full_auto mode executes local fs_write, fs_read, list_local_dir, and bash immediately', async () => {
    const { db, engine, cleanup } = makeTestEnv()
    const workDir = mkdtempSync(join(tmpdir(), 'aegis-fs-'))
    try {
      db.updateSettings({ executionMode: 'full_auto' })
      const command = db.getProfile('command')!
      const tools = engine.getToolsForProfile(command)
      const byName = new Map(tools.map((t) => [t.name, t]))
      const filePath = join(workDir, 'sub', 'hello.txt')

      await byName.get('write_local_file')!.execute('t1', { path: filePath, content: 'hello aegis' } as any, undefined, undefined, {} as any)
      expect(existsSync(filePath)).toBe(true)
      expect(readFileSync(filePath, 'utf8')).toBe('hello aegis')

      const readRes = await byName.get('read_local_file')!.execute('t2', { path: filePath } as any, undefined, undefined, {} as any)
      expect((readRes.content[0] as any).text).toBe('hello aegis')

      const listRes = await byName.get('list_local_dir')!.execute('t3', { path: join(workDir, 'sub') } as any, undefined, undefined, {} as any)
      expect((listRes.content[0] as any).text).toContain('[FILE] hello.txt')

      const bashRes = await byName.get('run_shell_command')!.execute('t4', { command: 'echo ok-bash', cwd: workDir } as any, undefined, undefined, {} as any)
      expect((bashRes.content[0] as any).text).toContain('ok-bash')
    } finally {
      safeRm(workDir)
      cleanup()
    }
  })

  test('guarded mode pauses write_local_file until approved and skips write when denied', async () => {
    const { db, engine, approvalGate, cleanup } = makeTestEnv()
    const workDir = mkdtempSync(join(tmpdir(), 'aegis-guard-'))
    try {
      db.updateSettings({ executionMode: 'guarded' })
      const command = db.getProfile('command')!
      const writeTool = engine.getToolsForProfile(command).find((t) => t.name === 'write_local_file')!

      const allowedPath = join(workDir, 'approved.txt')
      const p1 = writeTool.execute('g1', { path: allowedPath, content: 'approved-content' } as any, undefined, undefined, {} as any)
      const ap1 = db.listApprovals('pending').find((a) => a.sub === allowedPath)
      expect(ap1).toBeTruthy()
      expect(existsSync(allowedPath)).toBe(false)
      approvalGate.decide(ap1!.id, true, false)
      await p1
      expect(existsSync(allowedPath)).toBe(true)
      expect(readFileSync(allowedPath, 'utf8')).toBe('approved-content')

      const deniedPath = join(workDir, 'denied.txt')
      const p2 = writeTool.execute('g2', { path: deniedPath, content: 'nope' } as any, undefined, undefined, {} as any)
      const ap2 = db.listApprovals('pending').find((a) => a.sub === deniedPath)
      expect(ap2).toBeTruthy()
      approvalGate.decide(ap2!.id, false, false)
      const res2 = await p2
      expect(existsSync(deniedPath)).toBe(false)
      expect((res2.content[0] as any).text).toContain('拒绝')
    } finally {
      safeRm(workDir)
      cleanup()
    }
  })

  test('returns 400 when fetching models for remote provider without API key', async () => {
    const { app, cleanup } = makeTestEnv()
    try {
      const res = await app.request('/api/settings/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl: 'https://api.openai.com/v1' }),
      })
      expect(res.status).toBe(400)
      const json = (await res.json()) as { ok: boolean; message: string }
      expect(json.ok).toBe(false)
      expect(json.message).toContain('API Key')
    } finally {
      cleanup()
    }
  })

  test('deletes custom profile and resets activeProfileId to command while protecting command', async () => {
    const { app, db, cleanup } = makeTestEnv()
    try {
      const createRes = await app.request('/api/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '临时测试分身', description: 'temp' }),
      })
      expect(createRes.status).toBe(201)
      const created = (await createRes.json()) as { id: string }

      db.updateSettings({ activeProfileId: created.id })
      expect(db.getSettings().activeProfileId).toBe(created.id)

      const delMaster = await app.request('/api/profiles/command', { method: 'DELETE' })
      expect(delMaster.status).toBe(400)

      const delRes = await app.request(`/api/profiles/${created.id}`, { method: 'DELETE' })
      expect(delRes.status).toBe(200)
      expect(db.getProfile(created.id)).toBeNull()
      expect(db.getSettings().activeProfileId).toBe('command')
    } finally {
      cleanup()
    }
  })

  test('strict mode requires approval even for read-only rules marked auto', async () => {
    const { db, engine, approvalGate, cleanup } = makeTestEnv()
    const workDir = mkdtempSync(join(tmpdir(), 'aegis-strict-'))
    try {
      db.updateSettings({ executionMode: 'strict' })
      const command = db.getProfile('command')!
      const readTool = engine.getToolsForProfile(command).find((t) => t.name === 'list_local_dir')!
      const promise = readTool.execute('s1', { path: workDir } as any, undefined, undefined, {} as any)
      const pending = db.listApprovals('pending').find((a) => a.sub === workDir)
      expect(pending).toBeTruthy()
      approvalGate.decide(pending!.id, false, false)
      const res = await promise
      expect((res.content[0] as any).text).toContain('拒绝')
    } finally {
      safeRm(workDir)
      cleanup()
    }
  })

  test('defaults command overview slots to telemetry/usage/activity/schedule/artifacts/todo and migrates legacy defaults once', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aegis-slots-'))
    try {
      const db1 = new WorkbenchDB(dir)
      expect(db1.getProfile('command')!.slots).toEqual(['telemetry', 'usage', 'activity', 'schedule', 'artifacts', 'todo'])

      // Simulate legacy default slots before v3/v4/v5 migrations
      db1.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(['telemetry', 'schedule', 'todo', 'finance', 'notes', 'activity']))
      db1.db.prepare(`DELETE FROM settings WHERE key IN ('migrated_v3_overview_slots','migrated_v4_default_slots','migrated_v5_default_slots')`).run()
      db1.db.close()

      const db2 = new WorkbenchDB(dir)
      expect(db2.getProfile('command')!.slots).toEqual(['telemetry', 'usage', 'activity', 'schedule', 'artifacts', 'todo'])

      // Manual customization after migration must be preserved
      db2.updateProfile('command', { slots: ['empty', 'usage', 'empty', 'notes', 'empty', 'artifacts'] })
      db2.db.close()

      const db3 = new WorkbenchDB(dir)
      expect(db3.getProfile('command')!.slots).toEqual(['empty', 'usage', 'empty', 'notes', 'empty', 'artifacts'])
      db3.db.close()

      // v5 migration upgrades previous default telemetry/usage/schedule/notes/todo/artifacts once
      const db4 = new WorkbenchDB(dir)
      db4.db.prepare(`UPDATE profiles SET slots_json=? WHERE id='command'`).run(JSON.stringify(['telemetry', 'usage', 'schedule', 'notes', 'todo', 'artifacts']))
      db4.db.prepare(`DELETE FROM settings WHERE key='migrated_v5_default_slots'`).run()
      db4.db.close()

      const db5 = new WorkbenchDB(dir)
      expect(db5.getProfile('command')!.slots).toEqual(['telemetry', 'usage', 'activity', 'schedule', 'artifacts', 'todo'])
      db5.updateProfile('command', { slots: ['empty', 'empty', 'empty', 'empty', 'empty', 'empty'] })
      db5.db.close()

      const db6 = new WorkbenchDB(dir)
      expect(db6.getProfile('command')!.slots).toEqual(['empty', 'empty', 'empty', 'empty', 'empty', 'empty'])
      db6.db.close()
    } finally {
      safeRm(dir)
    }
  })

  test('records written files in artifacts table and exposes them via /api/artifacts', async () => {
    const { app, db, engine, cleanup } = makeTestEnv()
    const workDir = mkdtempSync(join(tmpdir(), 'aegis-art-'))
    try {
      db.updateSettings({ executionMode: 'full_auto' })
      const command = db.getProfile('command')!
      const writeTool = engine.getToolsForProfile(command).find((t) => t.name === 'write_local_file')!
      const filePath = join(workDir, 'report.md')
      await writeTool.execute('a1', { path: filePath, content: '# Demo Report\nHello' } as any, undefined, undefined, {} as any)

      const list = db.listArtifacts()
      expect(list.length).toBe(1)
      expect(list[0].name).toBe('report.md')
      expect(list[0].path).toBe(filePath)
      expect(list[0].kind).toBe('md')
      expect(list[0].size_bytes).toBeGreaterThan(0)

      const res = await app.request('/api/artifacts')
      expect(res.status).toBe(200)
      const json = (await res.json()) as Array<{ name: string }>
      expect(json[0].name).toBe('report.md')
    } finally {
      safeRm(workDir)
      cleanup()
    }
  })

  test('scans local agent skills, imports into KMOS, and uninstalls cleanly', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'aegis-skills-data-'))
    const extRoot = mkdtempSync(join(tmpdir(), 'aegis-skills-ext-'))
    try {
      const skillDir = join(extRoot, 'demo-writer')
      mkdirSync(skillDir, { recursive: true })
      writeFileSync(
        join(skillDir, 'SKILL.md'),
        '---\nname: Demo Writer\ndescription: Helps write crisp summaries.\n---\n\n# Demo Writer\n',
        'utf8'
      )

      const scanBefore = scanLocalSkills(dataDir, [
        { agent: 'aegis', label: 'KMOS (Pi)', dir: join(dataDir, 'pi-agent', 'skills') },
        { agent: 'claude', label: 'Claude Code', dir: extRoot },
      ])
      expect(scanBefore.skills.some((s) => s.agent === 'aegis' && s.slug === 'workbench-builder')).toBe(true)
      const claudeSkills = scanBefore.skills.filter((s) => s.agent === 'claude')
      expect(claudeSkills.length).toBe(1)
      expect(claudeSkills[0].name).toBe('Demo Writer')
      expect(claudeSkills[0].installedInAegis).toBe(false)

      const imported = importSkillToAegis(dataDir, skillDir, 'demo-writer')
      expect(imported.agent).toBe('aegis')
      expect(imported.installedInAegis).toBe(true)

      const scanAfter = scanLocalSkills(dataDir, [
        { agent: 'aegis', label: 'KMOS (Pi)', dir: join(dataDir, 'pi-agent', 'skills') },
        { agent: 'claude', label: 'Claude Code', dir: extRoot },
      ])
      expect(scanAfter.skills.some((s) => s.agent === 'aegis' && s.slug === 'demo-writer')).toBe(true)
      expect(scanAfter.skills.find((s) => s.agent === 'claude')!.installedInAegis).toBe(true)

      expect(uninstallAegisSkill(dataDir, 'demo-writer')).toBe(true)
      expect(uninstallAegisSkill(dataDir, 'demo-writer')).toBe(false)
    } finally {
      safeRm(dataDir)
      safeRm(extRoot)
    }
  })

  test('returns paginated SkillHub search metadata', async () => {
    const { app, cleanup } = makeTestEnv()
    try {
      const res = await app.request('/api/skills/hub/search?q=&page=2&pageSize=4')
      expect(res.status).toBe(200)
      const json = (await res.json()) as {
        items: Array<{ slug: string }>
        total: number
        page: number
        pageSize: number
        totalPages: number
      }
      expect(Array.isArray(json.items)).toBe(true)
      expect(json.pageSize).toBe(4)
      expect(json.page).toBe(2)
      expect(typeof json.total).toBe('number')
      expect(json.totalPages).toBeGreaterThanOrEqual(1)
    } finally {
      cleanup()
    }
  })

  test('aggregates MiniMax voice ASR and TTS usage into getUsageSummary', () => {
    const { db, cleanup } = makeTestEnv()
    try {
      db.addUsage('voice-asr', 'minimax/asr-1.0', 75, 12, 0.0003)
      db.addUsage('voice-tts', 'minimax/speech-2.8-turbo', 120, 0, 0.0072)
      const summary = db.getUsageSummary()
      expect(summary.byAgent.some((a) => a.agent_id === 'voice-asr' && a.tokens_in === 75)).toBe(true)
      expect(summary.byAgent.some((a) => a.agent_id === 'voice-tts' && a.tokens_in === 120)).toBe(true)
      expect(summary.todayUsd).toBeGreaterThan(0.007)
    } finally {
      cleanup()
    }
  })

  test('assigns distinct default theme skins per profile and persists skin updates', async () => {
    const { app, db, cleanup } = makeTestEnv()
    try {
      expect(db.getProfile('command')?.skin).toBe('arc-cyan')
      expect(db.getProfile('work')?.skin).toBe('deep-blue')
      expect(db.getProfile('finance')?.skin).toBe('ember-ops')
      expect(db.getProfile('life')?.skin).toBe('ice-mono')

      const res = await app.request('/api/profiles/work', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skin: 'ember-ops' }),
      })
      expect(res.status).toBe(200)
      expect(db.getProfile('work')?.skin).toBe('ember-ops')
    } finally {
      cleanup()
    }
  })

  test('resolves leading /skill slash invocation and extracts clean prompt', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'aegis-slash-'))
    try {
      const skillDir = join(dataDir, 'pi-agent', 'skills', 'demo-writer')
      mkdirSync(skillDir, { recursive: true })
      writeFileSync(
        join(skillDir, 'SKILL.md'),
        '---\nname: Demo Writer\ndescription: Crisp summaries\n---\n\nAlways output 3 bullet points.\n',
        'utf8'
      )

      const matched = resolveSlashSkill(dataDir, '/demo-writer 总结今日会议')
      expect(matched).toBeTruthy()
      expect(matched!.skill.slug).toBe('demo-writer')
      expect(matched!.cleanPrompt).toBe('总结今日会议')
      expect(matched!.content).toContain('Always output 3 bullet points.')

      expect(resolveSlashSkill(dataDir, '普通对话没有斜杠')).toBeNull()
      expect(resolveSlashSkill(dataDir, '/nonexistent test')).toBeNull()
    } finally {
      safeRm(dataDir)
    }
  })

  test('custom_app_manage creates feed workbench with items, auto-mounts, updates, and cross-lists', async () => {
    const { db, engine, cleanup } = makeTestEnv()
    try {
      // Leave slot index 2 empty on command profile
      const cmd = db.getProfile('command')!
      db.updateProfile('command', { slots: ['telemetry', 'usage', 'empty', 'schedule', 'artifacts', 'todo'] })

      const tool = engine.getToolsForProfile(cmd).find((t) => t.name === 'custom_app_manage')!
      const created = await tool.execute(
        'w1',
        {
          action: 'create',
          name: '新闻收集器',
          kind: 'feed',
          description: '汇总科技与 AI 要闻',
          mountSlot: 'auto',
          items: [
            { label: 'AI 桌面智能体新进展', note: '支持斜杠命令动态创建小组件', tag: 'AI', url: 'https://example.com' },
          ],
        } as any,
        undefined,
        undefined,
        {} as any
      )
      const appObj = created.details as { id: string; items: Array<{ label: string }> }
      expect(appObj.id).toBeTruthy()
      expect(appObj.items.length).toBe(1)
      expect(db.getProfile('command')!.slots[2]).toBe(`custom:${appObj.id}`)

      await tool.execute(
        'w2',
        {
          action: 'set_items',
          appId: appObj.id,
          items: [
            { label: '新闻 A', tag: '科技', note: '摘要 A' },
            { label: '新闻 B', tag: '产品', note: '摘要 B' },
          ],
        } as any,
        undefined,
        undefined,
        {} as any
      )
      expect(db.getCustomApp(appObj.id)!.items.length).toBe(2)

      const listed = await tool.execute('w3', { action: 'list' } as any, undefined, undefined, {} as any)
      expect((listed.details as Array<{ id: string }>).some((a) => a.id === appObj.id)).toBe(true)
    } finally {
      cleanup()
    }
  })

  test('persists and masks vision model settings and reads local image files as image blocks', async () => {
    const { app, db, engine, cleanup } = makeTestEnv()
    const workDir = mkdtempSync(join(tmpdir(), 'aegis-vision-'))
    try {
      const patchRes = await app.request('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visionModel: 'gpt-4o-mini',
          visionBaseUrl: 'https://api.openai.com/v1',
          visionApiKey: 'sk-vision-secret-123',
        }),
      })
      expect(patchRes.status).toBe(200)
      const safe = (await patchRes.json()) as {
        visionModel: string
        visionBaseUrl: string
        visionApiKey: string
        hasVisionKey: boolean
      }
      expect(safe.visionModel).toBe('gpt-4o-mini')
      expect(safe.visionBaseUrl).toBe('https://api.openai.com/v1')
      expect(safe.hasVisionKey).toBe(true)
      expect(safe.visionApiKey).toBe('••••••••')
      expect(db.getSettings().visionApiKey).toBe('sk-vision-secret-123')

      // Updating with mask placeholder keeps real key intact
      await app.request('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visionApiKey: '••••••••' }),
      })
      expect(db.getSettings().visionApiKey).toBe('sk-vision-secret-123')

      // read_local_file returns an image content block for .png files
      db.updateSettings({ executionMode: 'full_auto' })
      const imgPath = join(workDir, 'tiny.png')
      const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
      writeFileSync(imgPath, pngBytes)
      const readTool = engine.getToolsForProfile(db.getProfile('command')!).find((t) => t.name === 'read_local_file')!
      const res = await readTool.execute('img1', { path: imgPath } as any, undefined, undefined, {} as any)
      const imgBlock = (res.content as Array<any>).find((c) => c.type === 'image')
      expect(imgBlock).toBeTruthy()
      expect(imgBlock.mimeType).toBe('image/png')
      expect(imgBlock.data).toBe(pngBytes.toString('base64'))
    } finally {
      safeRm(workDir)
      cleanup()
    }
  })

  test('ensureBuiltinSystemSkills creates workbench-builder SKILL.md and detects natural workbench intent', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'aegis-wb-skill-'))
    try {
      ensureBuiltinSystemSkills(dataDir)
      const scanned = scanLocalSkills(dataDir)
      const wbSkill = scanned.skills.find((s) => s.agent === 'aegis' && s.slug === 'workbench-builder')
      expect(wbSkill).toBeTruthy()
      expect(wbSkill!.name).toContain('工作台')
      expect(isNaturalWorkbenchIntent('帮我创建一个新闻收集工作台')).toBe(true)
      expect(isNaturalWorkbenchIntent('做一个喝水打卡小组件')).toBe(true)
      expect(isNaturalWorkbenchIntent('今天天气怎么样')).toBe(false)
    } finally {
      safeRm(dataDir)
    }
  })

  test('bootstrap exposes context, /api/chat/new resets it, and /api/chat/compact handles empty session gracefully', async () => {
    const { app, db, cleanup } = makeTestEnv()
    try {
      const bootRes = await app.request('/api/bootstrap')
      expect(bootRes.status).toBe(200)
      const boot = (await bootRes.json()) as {
        context: { profileId: string; tokens: number; contextWindow: number; percent: number }
        chatHistory: Array<{ role: string; content: string }>
      }
      expect(boot.context).toBeTruthy()
      expect(boot.context.contextWindow).toBeGreaterThan(0)
      expect(boot.context.tokens).toBe(0)
      expect(Array.isArray(boot.chatHistory)).toBe(true)

      const historyRes = await app.request('/api/chat/history?profileId=command')
      expect(historyRes.status).toBe(200)
      const historyJson = await historyRes.json()
      expect(Array.isArray(historyJson)).toBe(true)

      const newRes = await app.request('/api/chat/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: 'command' }),
      })
      expect(newRes.status).toBe(200)
      const newJson = (await newRes.json()) as { ok: boolean; context: { tokens: number; messageCount: number; percent: number } }
      expect(newJson.ok).toBe(true)
      expect(newJson.context.tokens).toBe(0)
      expect(newJson.context.messageCount).toBe(0)
      expect(newJson.context.percent).toBe(0)

      // Without key -> 400
      const noKeyCompact = await app.request('/api/chat/compact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: 'command' }),
      })
      expect(noKeyCompact.status).toBe(400)

      // With key on empty session -> ok: false graceful message
      db.updateSettings({ deepseekApiKey: 'sk-test-compact' })
      const compactRes = await app.request('/api/chat/compact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: 'command' }),
      })
      expect(compactRes.status).toBe(200)
      const compactJson = (await compactRes.json()) as { ok: boolean; message: string }
      expect(compactJson.ok).toBe(false)
      expect(compactJson.message).toContain('无需压缩')
    } finally {
      cleanup()
    }
  })

  test('seeds built-in habit-memory system skill and evolves profile memory via memory_evolve', async () => {
    const { db, engine, cleanup } = makeTestEnv()
    try {
      ensureBuiltinSystemSkills(db.dataDir)
      const scanned = scanLocalSkills(db.dataDir)
      const habitSkill = scanned.skills.find((s) => s.agent === 'aegis' && s.slug === 'habit-memory')
      expect(habitSkill).toBeTruthy()
      const skillContent = readFileSync(habitSkill!.skillFile, 'utf8')
      expect(skillContent).toContain('name: habit-memory')
      expect(skillContent).toContain('memory_evolve')

      const command = db.getProfile('command')!
      const tools = (engine as unknown as { buildTools: (profile: typeof command) => Array<{ name: string; execute: (id: string, params: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }> }> }).buildTools(command)
      const memoryTool = tools.find((t) => t.name === 'memory_evolve')
      expect(memoryTool).toBeTruthy()

      const readRes = await memoryTool!.execute('1', { action: 'read' })
      expect(readRes.content[0].text.length).toBeGreaterThan(0)

      await memoryTool!.execute('2', { action: 'append', entry: '偏好每天早上 8:30 接收精简版晨报' })
      expect(db.getProfile('command')?.memory).toContain('偏好每天早上 8:30 接收精简版晨报')

      const beforeDup = db.getProfile('command')?.memory
      await memoryTool!.execute('3', { action: 'append', entry: '偏好每天早上 8:30 接收精简版晨报' })
      expect(db.getProfile('command')?.memory).toBe(beforeDup)

      await memoryTool!.execute('4', { action: 'replace', entry: '已整理：每日 8:30 晨报；回答保持简洁中文。' })
      expect(db.getProfile('command')?.memory).toBe('已整理：每日 8:30 晨报；回答保持简洁中文。')
    } finally {
      cleanup()
    }
  })

  test('persists language setting and defaults invalid values to system', async () => {
    const { app, db, cleanup } = makeTestEnv()
    try {
      expect(db.getSettings().language).toBe('system')

      const patchEn = await app.request('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: 'en' }),
      })
      expect(patchEn.status).toBe(200)
      expect(((await patchEn.json()) as { language: string }).language).toBe('en')
      expect(db.getSettings().language).toBe('en')

      const patchZh = await app.request('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: 'zh' }),
      })
      expect(patchZh.status).toBe(200)
      expect(((await patchZh.json()) as { language: string }).language).toBe('zh')

      const patchSystem = await app.request('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: 'system' }),
      })
      expect(patchSystem.status).toBe(200)
      expect(((await patchSystem.json()) as { language: string }).language).toBe('system')

      db.updateSettings({ language: 'fr' as any })
      expect(db.getSettings().language).toBe('system')
    } finally {
      cleanup()
    }
  })

  test('normalizes legacy autoRules to canonical type keys while preserving mode', () => {
    const { db, approvalGate, cleanup } = makeTestEnv()
    try {
      const defaults = db.getSettings().autoRules
      expect(defaults.some((r) => r.type === 'fs_read' && r.mode === 'auto')).toBe(true)
      expect(defaults.some((r) => r.type === 'bash' && r.mode === 'ask')).toBe(true)

      db.updateSettings({
        autoRules: [
          { rule: '执行系统命令（Bash）', mode: 'auto' },
          { rule: '读取本地文件与目录', mode: 'ask' },
        ] as any,
      })

      const migrated = db.getSettings().autoRules
      expect(migrated.find((r) => r.type === 'bash')?.mode).toBe('auto')
      expect(migrated.find((r) => r.type === 'fs_read')?.mode).toBe('ask')
      expect(migrated.filter((r) => r.type === 'bash').length).toBe(1)

      expect(approvalGate.isRuleAutoAllowed('bash')).toBe(true)
      expect(approvalGate.isRuleAutoAllowed('执行系统命令（Bash）')).toBe(true)
      expect(approvalGate.isRuleAutoAllowed('fs_read')).toBe(false)
      expect(approvalGate.isRuleAutoAllowed('读取本地文件与目录')).toBe(false)
    } finally {
      cleanup()
    }
  })

  test('bootstrap summarizes unmounted custom apps and GET /api/custom-apps/:id returns full items', async () => {
    const { app, db, cleanup } = makeTestEnv()
    try {
      const items = Array.from({ length: 8 }, (_, idx) => ({
        id: `item-${idx + 1}`,
        label: `条目 ${idx + 1}`,
        tag: idx % 2 === 0 ? 'AI' : '产品',
        note: `摘要 ${idx + 1}`,
      }))

      const createRes = await app.request('/api/custom-apps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile_id: 'command',
          name: '情报追踪器',
          kind: 'feed',
          icon: 'spark',
          schema: { description: '追踪行业动态' },
          items,
        }),
      })
      expect(createRes.status).toBe(201)
      const created = (await createRes.json()) as { id: string; items: unknown[] }
      expect(created.items.length).toBe(8)

      // Unmounted app should be truncated to 5 items in bootstrap
      const bootRes = await app.request('/api/bootstrap')
      expect(bootRes.status).toBe(200)
      const boot = (await bootRes.json()) as {
        allCustomApps: Array<{ id: string; itemCount: number; truncated?: boolean; items: unknown[] }>
      }
      const summary = boot.allCustomApps.find((a) => a.id === created.id)
      expect(summary).toBeTruthy()
      expect(summary!.itemCount).toBe(8)
      expect(summary!.truncated).toBe(true)
      expect(summary!.items.length).toBe(5)

      // Detail endpoint returns full 8 items
      const detailRes = await app.request(`/api/custom-apps/${created.id}`)
      expect(detailRes.status).toBe(200)
      const detail = (await detailRes.json()) as { id: string; items: unknown[] }
      expect(detail.id).toBe(created.id)
      expect(detail.items.length).toBe(8)

      // Mounting to command slots includes full items in bootstrap
      const command = db.getProfile('command')!
      db.updateProfile('command', { slots: [`custom:${created.id}`, ...command.slots.slice(1)] })
      const mountedBootRes = await app.request('/api/bootstrap')
      const mountedBoot = (await mountedBootRes.json()) as {
        allCustomApps: Array<{ id: string; itemCount: number; truncated?: boolean; items: unknown[] }>
      }
      const mountedSummary = mountedBoot.allCustomApps.find((a) => a.id === created.id)
      expect(mountedSummary!.itemCount).toBe(8)
      expect(mountedSummary!.truncated).toBe(false)
      expect(mountedSummary!.items.length).toBe(8)

      // Unknown ID returns 404
      const missingRes = await app.request('/api/custom-apps/non-existent-id')
      expect(missingRes.status).toBe(404)
    } finally {
      cleanup()
    }
  })

  test('defaults userTitle to Boss, clamps voiceSpeed, reloads session, and supports client_manage', async () => {
    const { app, db, engine, cleanup } = makeTestEnv()
    try {
      expect(db.getSettings().userTitle).toBe('Boss')
      expect(db.getSettings().voiceSpeed).toBe(1.08)

      db.updateSettings({ voiceSpeed: 3.5 })
      expect(db.getSettings().voiceSpeed).toBe(2)
      db.updateSettings({ voiceSpeed: 0.1 })
      expect(db.getSettings().voiceSpeed).toBe(0.5)
      db.updateSettings({ voiceSpeed: 1.25 })
      expect(db.getSettings().voiceSpeed).toBe(1.25)

      const reloadRes = await app.request('/api/chat/reload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: 'command' }),
      })
      expect(reloadRes.status).toBe(200)
      const reloaded = (await reloadRes.json()) as {
        ok: boolean
        profileId: string
        userTitle: string
        assistantName: string
      }
      expect(reloaded.ok).toBe(true)
      expect(reloaded.profileId).toBe('command')
      expect(reloaded.userTitle).toBe('Boss')

      const command = db.getProfile('command')!
      const tools = (
        engine as unknown as {
          buildTools: (profile: typeof command) => Array<{
            name: string
            execute: (id: string, params: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }>
          }>
        }
      ).buildTools(command)
      const clientTool = tools.find((t) => t.name === 'client_manage')
      expect(clientTool).toBeTruthy()

      const diagRes = await clientTool!.execute('1', { action: 'diagnose' })
      const diag = JSON.parse(diagRes.content[0].text) as {
        dbIntegrity: string
        settings: { userTitle: string; voiceSpeed: number }
      }
      expect(diag.dbIntegrity).toBe('ok')
      expect(diag.settings.userTitle).toBe('Boss')
      expect(diag.settings.voiceSpeed).toBe(1.25)

      await clientTool!.execute('2', {
        action: 'update_settings',
        patch: { userTitle: 'KK', voiceSpeed: 1.15, deepseekApiKey: 'should-not-write' },
      })
      expect(db.getSettings().userTitle).toBe('KK')
      expect(db.getSettings().voiceSpeed).toBe(1.15)
      expect(db.getSettings().deepseekApiKey).toBe('')

      const repairRes = await clientTool!.execute('3', { action: 'repair', resetChat: true })
      expect(repairRes.content[0].text).toContain('自修复完成')
    } finally {
      cleanup()
    }
  })
})
