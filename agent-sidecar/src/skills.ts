import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'

export interface LocalSkill {
  id: string
  slug: string
  name: string
  description: string
  agent: string
  agentLabel: string
  dirPath: string
  skillFile: string
  installedInAegis: boolean
}

export interface AgentSkillSummary {
  agent: string
  label: string
  count: number
  dir: string
}

export interface LocalSkillsResult {
  aegisDir: string
  skills: LocalSkill[]
  byAgent: AgentSkillSummary[]
}

export interface SkillHubItem {
  slug: string
  name: string
  description: string
  source: string
  fetchUrl?: string
  installRef?: string
  score?: number
}

export interface SkillRoot {
  agent: string
  label: string
  dir: string
}

const CURATED_SKILLHUB_FALLBACK: SkillHubItem[] = [
  {
    slug: 'weekly-report',
    name: 'weekly-report',
    description: '总结本周工作进度、里程碑与下周计划，输出结构化周报 Markdown。',
    source: 'SkillHub 精选',
    installRef: 'curated/weekly-report',
  },
  {
    slug: 'meeting-notes',
    name: 'meeting-notes',
    description: '从零散会议记录中提取关键决策、行动项与负责人清单。',
    source: 'SkillHub 精选',
    installRef: 'curated/meeting-notes',
  },
  {
    slug: 'pdf-summary',
    name: 'pdf-summary',
    description: '提取并梳理长篇 PDF 或技术文档的核心结论与关键数据。',
    source: 'SkillHub 精选',
    installRef: 'curated/pdf-summary',
  },
  {
    slug: 'git-commit-helper',
    name: 'git-commit-helper',
    description: '根据代码 diff 生成规范的 Conventional Commits 提交说明与变更摘要。',
    source: 'SkillHub 精选',
    installRef: 'curated/git-commit-helper',
  },
  {
    slug: 'code-reviewer',
    name: 'code-reviewer',
    description: '从正确性、边界条件、安全与可维护性维度审查代码改动。',
    source: 'SkillHub 精选',
    installRef: 'curated/code-reviewer',
  },
  {
    slug: 'playwright-e2e',
    name: 'playwright-e2e',
    description: '编写与调试 Playwright 端到端测试、选择器与断言最佳实践。',
    source: 'SkillHub 精选',
    installRef: 'curated/playwright-e2e',
  },
  {
    slug: 'daily-brief',
    name: 'daily-brief',
    description: '汇总今日待办、日程提醒与重要产物，生成简洁的晨间简报。',
    source: 'SkillHub 精选',
    installRef: 'curated/daily-brief',
  },
  {
    slug: 'research-synthesis',
    name: 'research-synthesis',
    description: '多源信息对比调研框架，输出结构化对比表格与落地建议。',
    source: 'SkillHub 精选',
    installRef: 'curated/research-synthesis',
  },
  {
    slug: 'sql-query-helper',
    name: 'sql-query-helper',
    description: '辅助编写、解释与优化 SQL 查询语句，检查索引与慢查询风险。',
    source: 'SkillHub 精选',
    installRef: 'curated/sql-query-helper',
  },
  {
    slug: 'release-notes',
    name: 'release-notes',
    description: '从 Git 提交历史与变更记录中自动整理面向用户的版本更新说明。',
    source: 'SkillHub 精选',
    installRef: 'curated/release-notes',
  },
  {
    slug: 'bug-triage',
    name: 'bug-triage',
    description: '系统化定位 Bug 根因、复现步骤、日志线索与最小化修复方案。',
    source: 'SkillHub 精选',
    installRef: 'curated/bug-triage',
  },
  {
    slug: 'doc-translator',
    name: 'doc-translator',
    description: '保留 Markdown 格式与技术术语准确性的中英双语技术文档翻译。',
    source: 'SkillHub 精选',
    installRef: 'curated/doc-translator',
  },
]

export function getAegisSkillsDir(dataDir: string): string {
  return join(dataDir, 'pi-agent', 'skills')
}

export function getDefaultSkillRoots(dataDir: string): SkillRoot[] {
  const home = homedir()
  return [
    { agent: 'aegis', label: 'KMOS (Pi)', dir: getAegisSkillsDir(dataDir) },
    { agent: 'agents', label: '通用 Agents (.agents)', dir: join(home, '.agents', 'skills') },
    { agent: 'claude', label: 'Claude Code', dir: join(home, '.claude', 'skills') },
    { agent: 'antigravity', label: 'Antigravity', dir: join(home, '.gemini', 'antigravity', 'skills') },
    { agent: 'gemini', label: 'Gemini Config', dir: join(home, '.gemini', 'config', 'skills') },
    { agent: 'cursor', label: 'Cursor', dir: join(home, '.cursor', 'skills') },
    { agent: 'codex', label: 'Codex', dir: join(home, '.codex', 'skills') },
    { agent: 'openclaw', label: 'OpenClaw', dir: join(home, '.openclaw', 'skills') },
  ]
}

export function sanitizeSkillSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/\.{2,}/g, '-')
  return cleaned || `skill-${Date.now()}`
}

export function parseSkillFrontmatter(markdown: string, fallbackSlug: string): { name: string; description: string } {
  let name = fallbackSlug
  let description = ''
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (match) {
    const fm = match[1]
    const nameMatch = fm.match(/^name:\s*["']?(.+?)["']?\s*$/m)
    const descMatch = fm.match(/^description:\s*["']?([\s\S]*?)["']?(?=\n[a-zA-Z0-9_-]+:|\s*$)/m)
    if (nameMatch?.[1]?.trim()) name = nameMatch[1].trim()
    if (descMatch?.[1]?.trim()) {
      description = descMatch[1].replace(/\r?\n\s*/g, ' ').replace(/^>\s*|^\|\s*/, '').trim()
    }
  }
  if (!description) {
    const body = match ? markdown.slice(match[0].length) : markdown
    const firstLine = body
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#'))
    description = firstLine ? firstLine.slice(0, 160) : '本地已安装的 Agent Skill'
  }
  return { name, description }
}

function scanSingleRoot(root: SkillRoot, aegisSlugs: Set<string>): LocalSkill[] {
  if (!existsSync(root.dir)) return []
  let entries: Array<{ name: string; isDirectory: () => boolean; isSymbolicLink: () => boolean }>
  try {
    entries = readdirSync(root.dir, { withFileTypes: true })
  } catch {
    return []
  }

  const found: LocalSkill[] = []
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const dirPath = join(root.dir, entry.name)
    const skillFile = join(dirPath, 'SKILL.md')
    if (!existsSync(skillFile)) continue
    try {
      const content = readFileSync(skillFile, 'utf8')
      const { name, description } = parseSkillFrontmatter(content, entry.name)
      found.push({
        id: `${root.agent}:${entry.name}`,
        slug: entry.name,
        name,
        description,
        agent: root.agent,
        agentLabel: root.label,
        dirPath,
        skillFile,
        installedInAegis: root.agent === 'aegis' || aegisSlugs.has(entry.name),
      })
    } catch {
      // skip unreadable skill
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name))
}

const WORKBENCH_BUILDER_SKILL_MD = `---
name: 工作台构建器
description: 按用户需求规范化创建、填充并挂载独立工作台小组件，并支持跨工作台联动。
---

# 工作台构建器（系统内置技能）

当用户通过 \`/w\` 指令或自然语言（如“帮我新建一个新闻收集器”“做一个喝水打卡组件”“搭建一个项目追踪看板”）要求创建工作台或小组件时，必须遵循本规范执行：

## 1. 选择合适的工作台类型（\`kind\`）
- \`feed\`：信息流、新闻收集、情报聚合、书签、动态汇总（每条可含 \`label\` 标题、\`note\` 摘要、\`tag\` 分类标签、\`url\` 可选链接）
- \`checklist\`：任务清单、SOP 流程、待办集合
- \`counter\`：打卡、习惯、数值指标追踪（可配置 \`unit\` 单位与 \`goal\` 每日目标）
- \`notes\`：笔记、灵感板、计划草稿

## 2. 创建与挂载规范
每个创建的工作台都同时具备两个视图：
- **工作台主应用视图**（工作台页面右侧）：按需加载完整条目，支持搜索、筛选与结构化新增。
- **首页小组件视图**（总览 6 槽位）：展示精简预览与快捷操作，并可一键跳转到主应用。

立即调用 \`custom_app_manage\` 工具：
- \`action\`: \`"create"\`
- \`name\`: 简洁明确的中文名称
- \`description\`: 简洁的工作台用途说明（会展示在主应用头部简介中）
- \`kind\`: 上述 4 种类型之一
- \`icon\`: 匹配的图标标识（如 \`spark\`、\`target\`、\`water\`、\`fitness\`、\`book\`、\`coffee\`、\`finance\`、\`work\`、\`life\`、\`app\`）
- \`items\`: 尽可能在创建时写入结构化的初始条目，避免空白组件
- \`mountSlot\`: \`"auto"\`，自动尝试挂载到首页空栏位

## 3. 更新与跨工作台联动
- 可调用 \`custom_app_manage\` 的 \`list\` 查看全部工作台
- 可用 \`add_item\` / \`set_items\` / \`remove_item\` 动态更新或整理数据，并在多个工作台之间同步摘要

## 4. 汇报要求
创建完成后用简洁中文汇报：工作台名称、类型、已写入条目数、是否已挂载到首页，以及后续如何通过对话继续更新。
`

export const HABIT_MEMORY_SKILL_MD = `---
name: habit-memory
description: 自动观察并沉淀用户习惯、偏好与长期目标，通过 memory_evolve 工具实现跨会话自我进化。
---

# Habit Memory — 自我进化长期记忆插件

你是具备持续记忆与自我进化能力的桌面 AI 助手。在每次对话中，默默观察用户的习惯、偏好、工作流、称呼与纠正意见，并通过 \`memory_evolve\` 工具沉淀到对应分身的长期记忆中。

## 1. 何时调用 \`memory_evolve\`
- **新增习惯或偏好（\`action: "append"\`）**：当用户提到作息规律、输出风格偏好、常用工具、项目目标、记账习惯、工作节奏或主动要求“记住…”时，提炼为简洁的一句话追加写入。
- **整理与进化（\`action: "replace"\`）**：当旧习惯失效、偏好发生改变或记忆条目冗余重复时，先用 \`read\` 查看当前记忆，再合并去重并覆盖写入。
- **读取核对（\`action: "read"\`）**：需要回忆或盘点某分身当前的长期记忆时调用。

## 2. 安全边界
- 严禁将密码、API Key、Token、银行卡号或临时验证码写入长期记忆。
- 仅记录对长期协作有价值的稳定信息，避免记录一次性的无意义寒暄。
`

export function ensureBuiltinSystemSkills(dataDir: string): void {
  const builtins: Array<{ slug: string; content: string }> = [
    { slug: 'workbench-builder', content: WORKBENCH_BUILDER_SKILL_MD },
    { slug: 'habit-memory', content: HABIT_MEMORY_SKILL_MD },
  ]
  for (const item of builtins) {
    const skillDir = join(getAegisSkillsDir(dataDir), item.slug)
    const skillFile = join(skillDir, 'SKILL.md')
    if (existsSync(skillFile)) continue
    try {
      mkdirSync(skillDir, { recursive: true })
      writeFileSync(skillFile, item.content, 'utf8')
    } catch {
      // ignore read-only dir errors
    }
  }
}

export function scanLocalSkills(dataDir: string, customRoots?: SkillRoot[]): LocalSkillsResult {
  ensureBuiltinSystemSkills(dataDir)
  const roots = customRoots || getDefaultSkillRoots(dataDir)
  const aegisDir = getAegisSkillsDir(dataDir)
  const aegisSlugs = new Set<string>()
  if (existsSync(aegisDir)) {
    try {
      for (const entry of readdirSync(aegisDir, { withFileTypes: true })) {
        if (!entry.name.startsWith('.') && existsSync(join(aegisDir, entry.name, 'SKILL.md'))) {
          aegisSlugs.add(entry.name)
        }
      }
    } catch {
      // ignore
    }
  }

  const skills: LocalSkill[] = []
  const byAgent: AgentSkillSummary[] = []
  for (const root of roots) {
    const items = scanSingleRoot(root, aegisSlugs)
    byAgent.push({ agent: root.agent, label: root.label, count: items.length, dir: root.dir })
    skills.push(...items)
  }

  return { aegisDir, skills, byAgent }
}

export function importSkillToAegis(dataDir: string, sourceDir: string, slug?: string): LocalSkill {
  const resolvedSource = resolve(sourceDir)
  const skillFile = join(resolvedSource, 'SKILL.md')
  if (!existsSync(skillFile)) {
    throw new Error(`源目录中未找到 SKILL.md：${resolvedSource}`)
  }
  const safeSlug = sanitizeSkillSlug(slug || basename(resolvedSource))
  const aegisDir = getAegisSkillsDir(dataDir)
  mkdirSync(aegisDir, { recursive: true })
  const targetDir = resolve(aegisDir, safeSlug)
  if (!targetDir.startsWith(resolve(aegisDir) + sep) && targetDir !== resolve(aegisDir)) {
    throw new Error('非法的 Skill 目录名称')
  }
  if (resolvedSource !== targetDir) {
    rmSync(targetDir, { recursive: true, force: true })
    cpSync(resolvedSource, targetDir, { recursive: true })
  }
  const content = readFileSync(join(targetDir, 'SKILL.md'), 'utf8')
  const { name, description } = parseSkillFrontmatter(content, safeSlug)
  return {
    id: `aegis:${safeSlug}`,
    slug: safeSlug,
    name,
    description,
    agent: 'aegis',
    agentLabel: 'KMOS (Pi)',
    dirPath: targetDir,
    skillFile: join(targetDir, 'SKILL.md'),
    installedInAegis: true,
  }
}

export function uninstallAegisSkill(dataDir: string, slug: string): boolean {
  const aegisDir = resolve(getAegisSkillsDir(dataDir))
  const safeSlug = sanitizeSkillSlug(slug)
  const targetDir = resolve(aegisDir, safeSlug)
  if (!targetDir.startsWith(aegisDir + sep)) {
    throw new Error('非法的 Skill 标识')
  }
  if (!existsSync(targetDir)) return false
  rmSync(targetDir, { recursive: true, force: true })
  return true
}

export interface SkillHubSearchResult {
  items: SkillHubItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  source: string
}

export async function searchSkillHub(query: string, pageInput = 1, pageSizeInput = 6): Promise<SkillHubSearchResult> {
  const q = query.trim() || 'productivity coding'
  const page = Math.max(1, Math.floor(Number(pageInput) || 1))
  const pageSize = Math.min(20, Math.max(4, Math.floor(Number(pageSizeInput) || 6)))

  // 1) Primary: SkillHub public resolver API
  try {
    const res = await fetch(`https://skillshub.wtf/api/v1/skills/resolve?task=${encodeURIComponent(q)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const json = (await res.json()) as any
      const list: any[] = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : []
      const normalized: SkillHubItem[] = list
        .map((entry) => {
          const sk = entry?.skill || entry
          const slug = String(sk?.slug || sk?.name || '').trim()
          if (!slug) return null
          return {
            slug: sanitizeSkillSlug(slug),
            name: String(sk?.name || slug),
            description: String(sk?.description || 'SkillHub 在线技能包'),
            source: 'SkillHub',
            fetchUrl: typeof entry?.fetchUrl === 'string' ? entry.fetchUrl : undefined,
            installRef: typeof sk?.repo === 'string' ? sk.repo : typeof sk?.installRef === 'string' ? sk.installRef : undefined,
            score: typeof entry?.score === 'number' ? entry.score : undefined,
          } as SkillHubItem
        })
        .filter((x): x is SkillHubItem => x !== null)
      if (normalized.length > 0) {
        const total = normalized.length
        const totalPages = Math.max(1, Math.ceil(total / pageSize))
        const safePage = Math.min(page, totalPages)
        const start = (safePage - 1) * pageSize
        return {
          items: normalized.slice(start, start + pageSize),
          total,
          page: safePage,
          pageSize,
          totalPages,
          source: 'SkillHub API',
        }
      }
    }
  } catch {
    // Fall through to GitHub search
  }

  // 2) Secondary fallback: GitHub public search for agent SKILL.md repos
  try {
    const ghUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(`${q} agent skill`)}&per_page=${pageSize}&page=${page}&sort=stars`
    const res = await fetch(ghUrl, {
      method: 'GET',
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'KMOS-Workbench' },
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const json = (await res.json()) as any
      const repos: any[] = Array.isArray(json?.items) ? json.items : []
      const normalized: SkillHubItem[] = repos
        .filter((r) => r?.name && r?.full_name)
        .map((r) => ({
          slug: sanitizeSkillSlug(String(r.name)),
          name: String(r.name),
          description: String(r.description || r.full_name),
          source: 'GitHub',
          installRef: String(r.full_name),
          score: typeof r.stargazers_count === 'number' ? r.stargazers_count : undefined,
        }))
      if (normalized.length > 0 || page > 1) {
        const total = Math.min(Number(json?.total_count || normalized.length), 200)
        const totalPages = Math.max(1, Math.ceil(total / pageSize))
        return {
          items: normalized,
          total,
          page: Math.min(page, totalPages),
          pageSize,
          totalPages,
          source: 'GitHub Fallback',
        }
      }
    }
  } catch {
    // Fall through to curated catalog
  }

  // 3) Offline curated fallback
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
  const matched = CURATED_SKILLHUB_FALLBACK.filter((item) => {
    const hay = `${item.slug} ${item.name} ${item.description}`.toLowerCase()
    return terms.some((t) => hay.includes(t))
  })
  const pool = matched.length > 0 ? matched : CURATED_SKILLHUB_FALLBACK
  const total = pool.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const start = (safePage - 1) * pageSize
  return {
    items: pool.slice(start, start + pageSize),
    total,
    page: safePage,
    pageSize,
    totalPages,
    source: '内置精选目录',
  }
}

export async function installFromSkillHub(
  dataDir: string,
  input: { slug: string; name?: string; description?: string; fetchUrl?: string; installRef?: string; content?: string }
): Promise<LocalSkill> {
  const safeSlug = sanitizeSkillSlug(input.slug || input.name || '')
  const aegisDir = getAegisSkillsDir(dataDir)
  mkdirSync(aegisDir, { recursive: true })
  const targetDir = resolve(aegisDir, safeSlug)
  if (!targetDir.startsWith(resolve(aegisDir) + sep)) {
    throw new Error('非法的 Skill 目录名称')
  }

  let markdown = ''

  // Priority 1: Direct fetchUrl from SkillHub
  if (input.fetchUrl && /^https?:\/\//i.test(input.fetchUrl)) {
    try {
      const res = await fetch(input.fetchUrl, { signal: AbortSignal.timeout(10000) })
      if (res.ok) {
        markdown = await res.text()
      }
    } catch {
      // continue to fallback
    }
  }

  // Priority 2: GitHub raw SKILL.md if installRef looks like owner/repo
  if (!markdown && input.installRef && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(input.installRef) && !input.installRef.startsWith('curated/')) {
    for (const branch of ['main', 'master']) {
      try {
        const res = await fetch(`https://raw.githubusercontent.com/${input.installRef}/${branch}/SKILL.md`, {
          signal: AbortSignal.timeout(8000),
        })
        if (res.ok) {
          markdown = await res.text()
          break
        }
      } catch {
        // try next branch
      }
    }
    if (!markdown) {
      // Optional CLI fallback if available
      try {
        const proc = Bun.spawn(['npx', '--yes', 'skills', 'add', input.installRef, '--yes'], {
          cwd: aegisDir,
          stdout: 'pipe',
          stderr: 'pipe',
        })
        await proc.exited
      } catch {
        // fall through to frontmatter stub
      }
    }
  }

  // Priority 3: Explicit content or clean generated SKILL.md stub
  if (!markdown && !existsSync(join(targetDir, 'SKILL.md'))) {
    const title = (input.name || safeSlug).trim()
    const desc = (input.description || '从 SkillHub 安装的本地技能').replace(/\r?\n/g, ' ').trim()
    markdown =
      input.content?.trim() ||
      `---\nname: ${title}\ndescription: ${desc}\n---\n\n# ${title}\n\n${desc}\n\n## 使用说明\n\n当用户请求与「${title}」相关时，按照本技能指引执行任务并输出清晰结果。\n`
  }

  if (markdown) {
    mkdirSync(targetDir, { recursive: true })
    writeFileSync(join(targetDir, 'SKILL.md'), markdown, 'utf8')
  }

  if (!existsSync(join(targetDir, 'SKILL.md'))) {
    throw new Error(`未能写入 Skill 文件：${safeSlug}`)
  }

  const savedContent = readFileSync(join(targetDir, 'SKILL.md'), 'utf8')
  const { name, description } = parseSkillFrontmatter(savedContent, safeSlug)
  return {
    id: `aegis:${safeSlug}`,
    slug: safeSlug,
    name,
    description,
    agent: 'aegis',
    agentLabel: 'KMOS (Pi)',
    dirPath: targetDir,
    skillFile: join(targetDir, 'SKILL.md'),
    installedInAegis: true,
  }
}

export function resolveSlashSkill(
  dataDir: string,
  rawInput: string
): { skill: LocalSkill; content: string; cleanPrompt: string } | null {
  const match = rawInput.trim().match(/^\/([a-zA-Z0-9._-]+)(?:\s+([\s\S]*))?$/)
  if (!match) return null
  const token = match[1].toLowerCase()
  const cleanPrompt = (match[2] || '').trim()
  const all = scanLocalSkills(dataDir).skills
  // Prefer skills mounted in KMOS first, then other local agents
  const ordered = [
    ...all.filter((s) => s.agent === 'aegis'),
    ...all.filter((s) => s.agent !== 'aegis'),
  ]
  const skill = ordered.find(
    (s) => s.slug.toLowerCase() === token || s.name.toLowerCase() === token
  )
  if (!skill || !existsSync(skill.skillFile)) return null
  const raw = readFileSync(skill.skillFile, 'utf8')
  const content = raw.length > 16000 ? `${raw.slice(0, 16000)}\n...（技能说明已截断）` : raw
  return { skill, content, cleanPrompt }
}
