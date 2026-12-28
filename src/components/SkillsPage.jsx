import React, { useEffect, useState } from 'react'
import { Panel } from './ui/Panel'
import { AppIcon } from './ui/AppIcon'
import { HudButton } from './ui/HudButton'
import { EllipsisText } from './ui/HudTooltip'

const QUICK_TAGS = ['playwright', 'pdf', 'react', 'git', 'review', 'report']
const LOCAL_PAGE_SIZE = 8
const HUB_PAGE_SIZE = 6

export function SkillsPage({ actions }) {
  const [localData, setLocalData] = useState({ aegisDir: '', skills: [], byAgent: [] })
  const [agentFilter, setAgentFilter] = useState('all')
  const [localQuery, setLocalQuery] = useState('')
  const [localPage, setLocalPage] = useState(1)
  const [loadingLocal, setLoadingLocal] = useState(false)

  const [hubQuery, setHubQuery] = useState('')
  const [hubActiveQuery, setHubActiveQuery] = useState('')
  const [hubSource, setHubSource] = useState('')
  const [hubItems, setHubItems] = useState([])
  const [hubPage, setHubPage] = useState(1)
  const [hubTotal, setHubTotal] = useState(0)
  const [hubTotalPages, setHubTotalPages] = useState(1)
  const [searchingHub, setSearchingHub] = useState(false)
  const [busyKey, setBusyKey] = useState('')
  const [notice, setNotice] = useState('')

  const flash = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3000)
  }

  const refreshLocal = async () => {
    setLoadingLocal(true)
    try {
      const data = await actions.fetchLocalSkills()
      setLocalData(data || { aegisDir: '', skills: [], byAgent: [] })
    } catch (e) {
      flash(`扫描失败：${e?.message || e}`)
    } finally {
      setLoadingLocal(false)
    }
  }

  const runHubSearch = async (qOverride, targetPage = 1) => {
    const q = (qOverride !== undefined ? qOverride : hubActiveQuery).trim()
    if (qOverride !== undefined) {
      setHubQuery(q)
      setHubActiveQuery(q)
    }
    setSearchingHub(true)
    try {
      const res = await actions.searchSkillHub(q, targetPage, HUB_PAGE_SIZE)
      setHubItems(res?.items || [])
      setHubSource(res?.source || 'SkillHub')
      setHubPage(res?.page || targetPage)
      setHubTotal(res?.total ?? (res?.items?.length || 0))
      setHubTotalPages(res?.totalPages || 1)
    } catch (e) {
      flash(`技能市场搜索失败：${e?.message || e}`)
    } finally {
      setSearchingHub(false)
    }
  }

  useEffect(() => {
    refreshLocal()
    runHubSearch('', 1)
  }, [])

  useEffect(() => {
    setLocalPage(1)
  }, [agentFilter, localQuery])

  const aegisSlugs = new Set(
    (localData.skills || []).filter((s) => s.agent === 'aegis').map((s) => s.slug)
  )

  const filteredLocal = (localData.skills || []).filter((s) => {
    if (agentFilter !== 'all' && s.agent !== agentFilter) return false
    if (!localQuery.trim()) return true
    const q = localQuery.trim().toLowerCase()
    return `${s.name} ${s.slug} ${s.description} ${s.agentLabel}`.toLowerCase().includes(q)
  })

  const localTotalPages = Math.max(1, Math.ceil(filteredLocal.length / LOCAL_PAGE_SIZE))
  const safeLocalPage = Math.min(localPage, localTotalPages)
  const pagedLocal = filteredLocal.slice(
    (safeLocalPage - 1) * LOCAL_PAGE_SIZE,
    safeLocalPage * LOCAL_PAGE_SIZE
  )

  const handleImport = async (skill) => {
    setBusyKey(`imp:${skill.id}`)
    try {
      await actions.importLocalSkill(skill.dirPath, skill.slug)
      await refreshLocal()
      flash(`已导入到 A.E.G.I.S.：${skill.name}`)
    } catch (e) {
      flash(`导入失败：${e?.message || e}`)
    } finally {
      setBusyKey('')
    }
  }

  const handleUninstall = async (slug, name) => {
    setBusyKey(`del:${slug}`)
    try {
      await actions.uninstallLocalSkill(slug)
      await refreshLocal()
      flash(`已从 A.E.G.I.S. 卸载：${name || slug}`)
    } catch (e) {
      flash(`卸载失败：${e?.message || e}`)
    } finally {
      setBusyKey('')
    }
  }

  const handleInstallHub = async (item) => {
    setBusyKey(`hub:${item.slug}`)
    try {
      await actions.installSkillHub(item)
      await refreshLocal()
      flash(`已安装到本地：${item.name}`)
    } catch (e) {
      flash(`安装失败：${e?.message || e}`)
    } finally {
      setBusyKey('')
    }
  }

  return (
    <section className="skills-grid">
      <Panel
        title="本机已安装技能"
        icon="spark"
        chip={`${filteredLocal.length} / ${(localData.skills || []).length}`}
        action={
          <HudButton size="xs" icon="refresh" disabled={loadingLocal} onClick={refreshLocal}>
            {loadingLocal ? '扫描中…' : '刷新扫描'}
          </HudButton>
        }
      >
        <div className="col" style={{ gap: 8, height: '100%', minHeight: 0 }}>
          {notice && <div className="notice-bar" style={{ flex: 'none' }}>{notice}</div>}
          <div className="m9 ell" style={{ flex: 'none' }} title={localData.aegisDir}>
            A.E.G.I.S. 技能目录：{localData.aegisDir || '~/.aegis/pi-agent/skills'}
          </div>

          <div className="skill-filters" style={{ flex: 'none' }}>
            <button
              type="button"
              className={`tool-tgl${agentFilter === 'all' ? ' on' : ''}`}
              onClick={() => setAgentFilter('all')}
            >
              全部 ({(localData.skills || []).length})
            </button>
            {(localData.byAgent || [])
              .filter((g) => g.agent === 'aegis' || g.count > 0)
              .map((g) => (
                <button
                  key={g.agent}
                  type="button"
                  className={`tool-tgl${agentFilter === g.agent ? ' on' : ''}`}
                  title={g.dir}
                  onClick={() => setAgentFilter(g.agent)}
                >
                  {g.label} ({g.count})
                </button>
              ))}
          </div>

          <div className="skill-search-bar">
            <input
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="筛选本机技能名称或描述…"
            />
            {localQuery && (
              <HudButton size="xs" icon="close" onClick={() => setLocalQuery('')} aria-label="清空筛选" />
            )}
          </div>

          <div className="scroll-y col" style={{ gap: 6, flex: 1 }}>
            {!pagedLocal.length && (
              <div className="empty-sm">当前筛选下暂无本机技能，可从右侧技能市场一键安装。</div>
            )}
            {pagedLocal.map((sk) => (
              <div key={sk.id} className="skill-card">
                <div className="skill-card-hd">
                  <AppIcon name="spark" size={12} style={{ color: 'var(--signal)', flex: 'none' }} />
                  <EllipsisText text={sk.name} as="b" style={{ flex: 1 }} />
                  <span className="tag">{sk.agentLabel}</span>
                  {sk.agent === 'aegis' ? (
                    <HudButton
                      variant="danger"
                      size="xs"
                      icon="delete"
                      disabled={busyKey === `del:${sk.slug}`}
                      onClick={() => handleUninstall(sk.slug, sk.name)}
                    >
                      卸载
                    </HudButton>
                  ) : sk.installedInAegis ? (
                    <span className="tag" style={{ color: 'var(--signal)', borderColor: 'var(--signal-dim)' }}>已挂载</span>
                  ) : (
                    <HudButton
                      variant="primary"
                      size="xs"
                      icon="download"
                      disabled={busyKey === `imp:${sk.id}`}
                      onClick={() => handleImport(sk)}
                    >
                      导入 AEGIS
                    </HudButton>
                  )}
                </div>
                <EllipsisText text={sk.description} className="skill-desc" lines={2} />
                <EllipsisText text={sk.dirPath} className="m9" style={{ color: 'var(--muted)' }} />
              </div>
            ))}
          </div>

          {localTotalPages > 1 && (
            <div className="skill-pager">
              <HudButton size="xs" disabled={safeLocalPage <= 1} onClick={() => setLocalPage((p) => Math.max(1, p - 1))}>
                上一页
              </HudButton>
              <span className="m9 tab">
                第 {safeLocalPage} / {localTotalPages} 页 · 共 {filteredLocal.length} 项
              </span>
              <HudButton size="xs" disabled={safeLocalPage >= localTotalPages} onClick={() => setLocalPage((p) => Math.min(localTotalPages, p + 1))}>
                下一页
              </HudButton>
            </div>
          )}
        </div>
      </Panel>

      <Panel title="技能市场 (SkillHub)" icon="download" chip={hubSource || '在线搜索'}>
        <div className="col" style={{ gap: 8, height: '100%', minHeight: 0 }}>
          <form
            className="skill-search-bar"
            onSubmit={(e) => {
              e.preventDefault()
              runHubSearch(hubQuery, 1)
            }}
          >
            <input
              value={hubQuery}
              onChange={(e) => setHubQuery(e.target.value)}
              placeholder="搜索技能（如 playwright / pdf / report / git）…"
            />
            <HudButton type="submit" variant="primary" size="xs" icon="refresh" disabled={searchingHub}>
              {searchingHub ? '搜索中…' : '搜索'}
            </HudButton>
          </form>

          <div className="skill-filters" style={{ flex: 'none' }}>
            {QUICK_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`tool-tgl${hubActiveQuery === tag ? ' on' : ''}`}
                onClick={() => runHubSearch(tag, 1)}
              >
                #{tag}
              </button>
            ))}
          </div>

          <div className="scroll-y col" style={{ gap: 6, flex: 1 }}>
            {!hubItems.length && !searchingHub && (
              <div className="empty-sm">暂无搜索结果，请尝试其他关键词。</div>
            )}
            {hubItems.map((item) => {
              const installed = aegisSlugs.has(item.slug)
              return (
                <div key={`${item.source}:${item.slug}`} className="skill-card">
                  <div className="skill-card-hd">
                    <AppIcon name="spark" size={12} style={{ color: 'var(--signal)', flex: 'none' }} />
                    <EllipsisText text={item.name} as="b" style={{ flex: 1 }} />
                    <span className="tag">{item.source}</span>
                    {installed ? (
                      <span className="tag" style={{ color: 'var(--signal)', borderColor: 'var(--signal-dim)' }}>已安装</span>
                    ) : (
                      <HudButton
                        variant="primary"
                        size="xs"
                        icon="download"
                        disabled={busyKey === `hub:${item.slug}`}
                        onClick={() => handleInstallHub(item)}
                      >
                        {busyKey === `hub:${item.slug}` ? '安装中…' : '安装到本地'}
                      </HudButton>
                    )}
                  </div>
                  <EllipsisText text={item.description} className="skill-desc" lines={2} />
                  {item.installRef && (
                    <EllipsisText text={item.installRef} className="m9" style={{ color: 'var(--muted)' }} />
                  )}
                </div>
              )
            })}
          </div>

          <div className="skill-pager">
            <HudButton
              size="xs"
              disabled={searchingHub || hubPage <= 1}
              onClick={() => runHubSearch(undefined, Math.max(1, hubPage - 1))}
            >
              上一页
            </HudButton>
            <span className="m9 tab">
              第 {hubPage} / {hubTotalPages} 页 · 共 {hubTotal} 项
            </span>
            <HudButton
              size="xs"
              disabled={searchingHub || hubPage >= hubTotalPages}
              onClick={() => runHubSearch(undefined, Math.min(hubTotalPages, hubPage + 1))}
            >
              下一页
            </HudButton>
          </div>
        </div>
      </Panel>
    </section>
  )
}
