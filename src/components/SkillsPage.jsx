import React, { useEffect, useState } from 'react'
import { Panel } from './ui/Panel'
import { AppIcon } from './ui/AppIcon'
import { HudButton } from './ui/HudButton'
import { EllipsisText } from './ui/HudTooltip'
import { toast } from '../lib/toast'
import { useI18n } from '../lib/i18n'

const QUICK_TAGS = ['playwright', 'pdf', 'react', 'git', 'review', 'report']
const LOCAL_PAGE_SIZE = 8
const HUB_PAGE_SIZE = 6

export function SkillsPage({ actions }) {
  const { tr } = useI18n()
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

  const refreshLocal = async () => {
    setLoadingLocal(true)
    try {
      const data = await actions.fetchLocalSkills()
      setLocalData(data || { aegisDir: '', skills: [], byAgent: [] })
    } catch (e) {
      toast.error(tr(`扫描失败：${e?.message || e}`, `Scan failed: ${e?.message || e}`))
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
      toast.error(tr(`技能市场搜索失败：${e?.message || e}`, `SkillHub search failed: ${e?.message || e}`))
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
      toast.success(tr(`已导入到 KMOS：${skill.name}`, `Imported to KMOS: ${skill.name}`))
    } catch (e) {
      toast.error(tr(`导入失败：${e?.message || e}`, `Import failed: ${e?.message || e}`))
    } finally {
      setBusyKey('')
    }
  }

  const handleUninstall = async (slug, name) => {
    setBusyKey(`del:${slug}`)
    try {
      await actions.uninstallLocalSkill(slug)
      await refreshLocal()
      toast.success(tr(`已从 KMOS 卸载：${name || slug}`, `Removed from KMOS: ${name || slug}`))
    } catch (e) {
      toast.error(tr(`卸载失败：${e?.message || e}`, `Uninstall failed: ${e?.message || e}`))
    } finally {
      setBusyKey('')
    }
  }

  const handleInstallHub = async (item) => {
    setBusyKey(`hub:${item.slug}`)
    try {
      await actions.installSkillHub(item)
      await refreshLocal()
      toast.success(tr(`已安装到本地：${item.name}`, `Installed locally: ${item.name}`))
    } catch (e) {
      toast.error(tr(`安装失败：${e?.message || e}`, `Install failed: ${e?.message || e}`))
    } finally {
      setBusyKey('')
    }
  }

  return (
    <section className="skills-grid">
      <Panel
        title={tr('本机已安装技能', 'Local Installed Skills')}
        icon="spark"
        chip={`${filteredLocal.length} / ${(localData.skills || []).length}`}
        action={
          <HudButton size="xs" icon="refresh" disabled={loadingLocal} onClick={refreshLocal}>
            {loadingLocal ? tr('扫描中…', 'Scanning…') : tr('刷新扫描', 'Rescan')}
          </HudButton>
        }
      >
        <div className="col" style={{ gap: 8, height: '100%', minHeight: 0 }}>
          <div className="m9 ell" style={{ flex: 'none' }} title={localData.aegisDir}>
            {tr('KMOS 技能目录：', 'KMOS Skills Dir: ')}{localData.aegisDir || '~/.aegis/pi-agent/skills'}
          </div>

          <div className="skill-filters" style={{ flex: 'none' }}>
            <button
              type="button"
              className={`tool-tgl${agentFilter === 'all' ? ' on' : ''}`}
              onClick={() => setAgentFilter('all')}
            >
              {tr('全部', 'All')} ({(localData.skills || []).length})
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
              placeholder={tr('筛选本机技能名称或描述…', 'Filter local skills by name or description…')}
            />
            {localQuery && (
              <HudButton size="xs" icon="close" onClick={() => setLocalQuery('')} aria-label={tr('清空筛选', 'Clear filter')} />
            )}
          </div>

          <div className="scroll-y col" style={{ gap: 6, flex: 1 }}>
            {!pagedLocal.length && (
              <div className="empty-sm">{tr('当前筛选下暂无本机技能，可从右侧技能市场一键安装。', 'No local skills match this filter. Install one from SkillHub on the right.')}</div>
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
                      {tr('卸载', 'Remove')}
                    </HudButton>
                  ) : sk.installedInAegis ? (
                    <span className="tag" style={{ color: 'var(--signal)', borderColor: 'var(--signal-dim)' }}>{tr('已挂载', 'Mounted')}</span>
                  ) : (
                    <HudButton
                      variant="primary"
                      size="xs"
                      icon="download"
                      disabled={busyKey === `imp:${sk.id}`}
                      onClick={() => handleImport(sk)}
                    >
                      {tr('导入 KMOS', 'Import')}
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
                {tr('上一页', 'Prev')}
              </HudButton>
              <span className="m9 tab">
                {tr(`第 ${safeLocalPage} / ${localTotalPages} 页 · 共 ${filteredLocal.length} 项`, `Page ${safeLocalPage} / ${localTotalPages} · ${filteredLocal.length} items`)}
              </span>
              <HudButton size="xs" disabled={safeLocalPage >= localTotalPages} onClick={() => setLocalPage((p) => Math.min(localTotalPages, p + 1))}>
                {tr('下一页', 'Next')}
              </HudButton>
            </div>
          )}
        </div>
      </Panel>

      <Panel title={tr('技能市场 (SkillHub)', 'SkillHub Marketplace')} icon="download" chip={hubSource || tr('在线搜索', 'Online Search')}>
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
              placeholder={tr('搜索技能（如 playwright / pdf / report / git）…', 'Search skills (e.g. playwright / pdf / report / git)…')}
            />
            <HudButton type="submit" variant="primary" size="xs" icon="refresh" disabled={searchingHub}>
              {searchingHub ? tr('搜索中…', 'Searching…') : tr('搜索', 'Search')}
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
              <div className="empty-sm">{tr('暂无搜索结果，请尝试其他关键词。', 'No results found. Try another keyword.')}</div>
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
                      <span className="tag" style={{ color: 'var(--signal)', borderColor: 'var(--signal-dim)' }}>{tr('已安装', 'Installed')}</span>
                    ) : (
                      <HudButton
                        variant="primary"
                        size="xs"
                        icon="download"
                        disabled={busyKey === `hub:${item.slug}`}
                        onClick={() => handleInstallHub(item)}
                      >
                        {busyKey === `hub:${item.slug}` ? tr('安装中…', 'Installing…') : tr('安装到本地', 'Install')}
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
              {tr('上一页', 'Prev')}
            </HudButton>
            <span className="m9 tab">
              {tr(`第 ${hubPage} / ${hubTotalPages} 页 · 共 ${hubTotal} 项`, `Page ${hubPage} / ${hubTotalPages} · ${hubTotal} items`)}
            </span>
            <HudButton
              size="xs"
              disabled={searchingHub || hubPage >= hubTotalPages}
              onClick={() => runHubSearch(undefined, Math.min(hubTotalPages, hubPage + 1))}
            >
              {tr('下一页', 'Next')}
            </HudButton>
          </div>
        </div>
      </Panel>
    </section>
  )
}
