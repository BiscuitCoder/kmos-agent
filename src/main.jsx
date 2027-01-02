import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/chakra-petch/latin-500.css'
import '@fontsource/chakra-petch/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/saira-semi-condensed/latin-300.css'
import '@fontsource/saira-semi-condensed/latin-400.css'
import '@fontsource/saira-semi-condensed/latin-500.css'
import { useWorkbenchStore } from './store/workbenchStore'
import { ThemeMenu } from './components/ui/ThemeMenu'
import { ProfileMenu } from './components/ui/ProfileMenu'
import { OverviewPage } from './components/OverviewPage'
import { AppIcon } from './components/ui/AppIcon'
import { HudButton } from './components/ui/HudButton'
import { ToastViewport } from './components/ui/ToastViewport'
import { formatRiskLabel, getProfileLabel } from './lib/formatters'
import { getApprovalTypeLabel, getExecutionModeMeta } from './lib/domain'
import { isTauriRuntime } from './lib/api'
import { checkAppUpdate, getAppVersion } from './lib/updater'
import { dismissAnnouncement, fetchActiveAnnouncement } from './lib/announcement'
import { I18nProvider, useI18n } from './lib/i18n'
import './style.css'

const WorkbenchPage = lazy(() =>
  import('./components/WorkbenchPage').then((m) => ({ default: m.WorkbenchPage }))
)
const AgentsPage = lazy(() =>
  import('./components/AgentsPage').then((m) => ({ default: m.AgentsPage }))
)
const SchedulesPage = lazy(() =>
  import('./components/SchedulesPage').then((m) => ({ default: m.SchedulesPage }))
)
const SkillsPage = lazy(() =>
  import('./components/SkillsPage').then((m) => ({ default: m.SkillsPage }))
)
const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
)
const SettingsDrawer = lazy(() =>
  import('./components/SettingsDrawer').then((m) => ({ default: m.SettingsDrawer }))
)
const UpdateModal = lazy(() =>
  import('./components/UpdateModal').then((m) => ({ default: m.UpdateModal }))
)

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

function TopbarClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const pad = (n) => String(n).padStart(2, '0')
  return (
    <div className="clk">
      <b className="tab">{`${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`}</b>
      <span className="sub">{`${DAYS[now.getDay()]} ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`}</span>
    </div>
  )
}

function PageFallback() {
  const { tr } = useI18n()
  return <div className="lazy-fallback">{tr('加载中…', 'LOADING…')}</div>
}

function AppShell({ state, activeProfile, activeSkin, actions }) {
  const { locale, tr } = useI18n()
  const navItems = [
    { id: 'overview', label: tr('总览', 'Overview'), icon: 'overview' },
    { id: 'workbench', label: tr('工作台', 'Workbench'), icon: 'workbench' },
    { id: 'agents', label: tr('智能体', 'Agents'), icon: 'agents' },
    { id: 'schedules', label: tr('定时', 'Schedules'), icon: 'schedule' },
    { id: 'skills', label: tr('技能', 'Skills'), icon: 'spark' },
  ]
  const [ttsEnabled, setTtsEnabled] = useState(() => {
    try {
      return localStorage.getItem('aegis_tts_enabled') !== 'false'
    } catch {
      return true
    }
  })
  const [page, navigate] = useState('overview')
  const [activeWorkbenchId, setActiveWorkbenchId] = useState('todo')
  const [settingsTab, setSettingsTab] = useState(null)
  const [draftCommand, setDraftCommand] = useState(null)
  const triggerSlashCommand = useCallback((prefix) => {
    navigate('overview')
    setDraftCommand({ text: prefix, seq: Date.now() })
  }, [])
  const openWorkbench = useCallback((workbenchId) => {
    if (workbenchId) setActiveWorkbenchId(workbenchId)
    navigate('workbench')
  }, [])
  const history = useRef([])
  const pendingCount = state.approvals.filter((a) => a.status === 'pending').length
  const livePendingApproval = state.approvals.find((a) => a.status === 'pending' && a.id !== 'ap-demo-1')
  const execMode = state.settings.executionMode || 'guarded'
  const isFullAuto = execMode === 'full_auto'
  const execBadge = getExecutionModeMeta(execMode, tr).label
  const [netOnline, setNetOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true))
  const [appVersion, setAppVersion] = useState('')
  const [availableUpdate, setAvailableUpdate] = useState(null)
  const [updateModalOpen, setUpdateModalOpen] = useState(false)
  const [announcement, setAnnouncement] = useState(null)

  useEffect(() => {
    let active = true
    getAppVersion().then((v) => {
      if (active) setAppVersion(v)
    })
    const timer = setTimeout(() => {
      if (isTauriRuntime()) {
        checkAppUpdate()
          .then((update) => {
            if (!active || !update) return
            setAvailableUpdate(update)
            let dismissed = ''
            try {
              dismissed = sessionStorage.getItem('kmos.dismissedUpdateVersion') || ''
            } catch {
              dismissed = ''
            }
            if (dismissed !== update.version) {
              setUpdateModalOpen(true)
            }
          })
          .catch(() => {
            // Silent check on startup should never interrupt offline users
          })
      }
      fetchActiveAnnouncement()
        .then((item) => {
          if (active && item) setAnnouncement(item)
        })
        .catch(() => {
          // ignore
        })
    }, 1500)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  const handleDismissUpdateModal = () => {
    if (availableUpdate?.version) {
      try {
        sessionStorage.setItem('kmos.dismissedUpdateVersion', availableUpdate.version)
      } catch {
        // ignore
      }
    }
    setUpdateModalOpen(false)
  }

  const handleDismissAnnouncement = () => {
    if (announcement?.id) {
      dismissAnnouncement(announcement.id)
    }
    setAnnouncement(null)
  }

  useEffect(() => {
    const onOnline = () => setNetOnline(true)
    const onOffline = () => setNetOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const ctx = state.context || { tokens: 0, contextWindow: 64000, percent: 0, messageCount: 0 }
  const ctxPct = Math.min(100, Math.max(0, Math.round(ctx.percent || 0)))
  const ctxTone = ctxPct >= 90 ? 'err' : ctxPct >= 70 ? 'warn' : ''
  const fmtTokens = (n) => {
    const num = Number(n) || 0
    if (num >= 1000) return `${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k`
    return String(num)
  }
  const workingCount = (state.agents || []).filter((a) => a.state === 'working').length
  const totalAgents = state.profiles.length || (state.agents || []).length || 4

  const toggleTts = useCallback(() => {
    setTtsEnabled((prev) => {
      const next = !prev
      try {
        localStorage.setItem('aegis_tts_enabled', String(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  useEffect(() => {
    document.title = `${state.settings.brandName || 'KMOS'} — ${tr('全息 AI 桌面指挥舱', 'Holographic AI Desktop Command Deck')}`
  }, [state.settings.brandName, tr])

  useEffect(() => {
    const onContextMenu = (e) => {
      const target = e.target
      if (target instanceof Element && target.closest('input, textarea, [contenteditable="true"]')) {
        return
      }
      e.preventDefault()
    }
    document.addEventListener('contextmenu', onContextMenu)
    return () => document.removeEventListener('contextmenu', onContextMenu)
  }, [])

  const openDefaultSettingsTab = () => {
    if (availableUpdate && pendingCount === 0) {
      setSettingsTab('about')
    } else if (!state.settings.hasDeepseekKey) {
      setSettingsTab('api')
    } else {
      setSettingsTab('general')
    }
  }

  return (
    <div className="hud-root micro-grid" id="desk">
      <div className="vignette" />

      <header className="topbar">
        <div className="brand">
          <b>{state.settings.brandName || 'KMOS'}</b>
        </div>

        <nav className="nav" aria-label={tr('主导航', 'Main navigation')}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              data-page={item.id}
              className={`nv${page === item.id ? ' on' : ''}`}
              aria-current={page === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
            >
              <AppIcon name={item.icon} size={13} />
              <span>{item.label}</span>
              <i />
            </button>
          ))}
        </nav>

        <div className="tb-r">
          <ProfileMenu
            profiles={state.profiles}
            activeProfile={activeProfile}
            onSelect={(id) => actions.switchProfile(id)}
          />

          <button
            type="button"
            className="icon-btn"
            title={ttsEnabled ? tr('静音 AI 语音朗读', 'Mute AI voice output') : tr('开启 AI 语音朗读', 'Enable AI voice output')}
            onClick={toggleTts}
          >
            <AppIcon name={ttsEnabled ? 'volumeOn' : 'volumeOff'} size={14} />
          </button>

          <ThemeMenu
            activeSkinId={state.settings.activeSkin}
            onSelect={(skinId) => actions.updateSettings({ activeSkin: skinId })}
          />

          <button
            type="button"
            className="icon-btn"
            title={
              availableUpdate
                ? tr(`发现新版本 v${availableUpdate.version} · 设置与审批`, `New version v${availableUpdate.version} · Settings & Approvals`)
                : tr('设置与审批', 'Settings & Approvals')
            }
            onClick={openDefaultSettingsTab}
          >
            <AppIcon name="settings" size={14} />
            {pendingCount > 0 ? (
              <b className="icon-btn-badge">{pendingCount}</b>
            ) : availableUpdate ? (
              <i className="icon-btn-update-dot" aria-label={tr(`发现新版本 v${availableUpdate.version}`, `New version v${availableUpdate.version}`)} />
            ) : null}
          </button>

          {document.fullscreenEnabled && (
            <button
              type="button"
              className="icon-btn"
              title={tr('切换全屏', 'Toggle fullscreen')}
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              }
            >
              <AppIcon name="fullscreen" size={14} />
            </button>
          )}

          <TopbarClock />
        </div>
      </header>

      {announcement && (
        <div
          className={`announcement-bar tone-${announcement.tone || 'info'}`}
          role="status"
          aria-live="polite"
        >
          <span className="announcement-badge">{announcement.badge || tr('公告', 'NOTICE')}</span>
          <span className="announcement-text ell" title={announcement.content}>
            {announcement.content}
          </span>
          {announcement.link &&
            (announcement.link === '#settings' ? (
              <button
                type="button"
                className="announcement-link"
                onClick={() => setSettingsTab('about')}
              >
                {announcement.linkText || tr('查看详情', 'Details')}
              </button>
            ) : (
              <a
                href={announcement.link}
                target="_blank"
                rel="noopener noreferrer"
                className="announcement-link"
              >
                {announcement.linkText || tr('查看详情', 'Details')}
              </a>
            ))}
          {announcement.dismissible !== false && (
            <button
              type="button"
              className="announcement-close"
              onClick={handleDismissAnnouncement}
              aria-label={tr('关闭公告', 'Dismiss announcement')}
            >
              ×
            </button>
          )}
        </div>
      )}

      <main className="hud-main">
        {page === 'overview' && (
          <OverviewPage
            state={state}
            activeProfile={activeProfile}
            activeSkin={activeSkin}
            actions={actions}
            history={history}
            navigate={navigate}
            ttsEnabled={ttsEnabled}
            onToggleTts={toggleTts}
            onOpenSettings={() => setSettingsTab('api')}
            draftCommand={draftCommand}
            onTriggerCommand={triggerSlashCommand}
            onOpenWorkbench={openWorkbench}
          />
        )}
        {page !== 'overview' && (
          <Suspense fallback={<PageFallback />}>
            {page === 'workbench' && (
              <WorkbenchPage
                state={state}
                actions={actions}
                navigate={navigate}
                onTriggerCommand={triggerSlashCommand}
                selectedWorkbenchId={activeWorkbenchId}
                onSelectWorkbench={setActiveWorkbenchId}
              />
            )}
            {page === 'agents' && <AgentsPage state={state} actions={actions} />}
            {page === 'schedules' && <SchedulesPage state={state} actions={actions} />}
            {page === 'skills' && <SkillsPage state={state} actions={actions} />}
          </Suspense>
        )}
      </main>

      <footer className="hud-foot">
        <div>
          <span className="foot-item" title={state.offline ? tr('本地 Sidecar 节点未连接', 'Local Sidecar node is offline') : tr('本地 Pi 引擎节点运行正常', 'Local Pi engine node is running')}>
            <i className={`foot-dot ${state.offline ? 'err' : 'ok'}`} />
            {state.offline ? tr('节点离线', 'Node Offline') : tr('节点在线', 'Node Online')}
          </span>
          <span className="foot-item" title={netOnline ? tr('当前网络连接正常', 'Network connection is active') : tr('当前处于离线网络环境', 'Currently offline')}>
            <i className={`foot-dot ${netOnline ? 'ok' : 'err'}`} />
            {netOnline ? tr('网络正常', 'Online') : tr('网络断开', 'Offline')}
          </span>
          <button
            type="button"
            className="foot-item lnk"
            style={{ color: isFullAuto ? 'var(--warn)' : pendingCount > 0 ? 'var(--warn)' : execMode === 'strict' ? 'var(--text)' : 'var(--signal)' }}
            title={tr('点击打开设置 → 审批与安全', 'Open Settings → Approvals & Safety')}
            onClick={() => setSettingsTab('approvals')}
          >
            <i className={`foot-dot ${isFullAuto || pendingCount > 0 ? 'warn' : 'ok'}`} />
            {execBadge}
            {pendingCount > 0 ? tr(` · ${pendingCount} 待审`, ` · ${pendingCount} Pending`) : ''}
          </button>
          <button
            type="button"
            className="foot-item lnk"
            style={{ color: state.settings.hasDeepseekKey ? 'var(--second)' : 'var(--warn)' }}
            title={tr('点击打开设置 → 模型配置', 'Open Settings → Models')}
            onClick={() => setSettingsTab('api')}
          >
            <i className={`foot-dot ${state.settings.hasDeepseekKey ? 'ok' : 'warn'}`} />
            {state.settings.hasDeepseekKey ? tr(`模型 ${state.settings.deepseekModel || 'LLM'}`, `Model ${state.settings.deepseekModel || 'LLM'}`) : tr('待配置密钥', 'API Key Needed')}
          </button>
        </div>
        <div>
          <button
            type="button"
            className="foot-ctx"
            title={tr('点击输入 /compact 压缩上下文，或输入 /new 开启新对话', 'Insert /compact to compress context, or use /new to start fresh')}
            onClick={() => triggerSlashCommand('/compact')}
          >
            <span>
              {tr('上下文', 'Context')} {fmtTokens(ctx.tokens)} / {fmtTokens(ctx.contextWindow)} ({ctxPct}%)
            </span>
            <span className="foot-ctx-bar" aria-hidden="true">
              <span className={`foot-ctx-fill${ctxTone ? ` ${ctxTone}` : ''}`} style={{ width: `${ctxPct}%` }} />
            </span>
          </button>
          <span className="foot-item">
            {tr(
              `分身 ${workingCount > 0 ? `${workingCount} 运行 / ` : ''}${totalAgents} 节点`,
              `Agents ${workingCount > 0 ? `${workingCount} active / ` : ''}${totalAgents}`
            )}
          </span>
        </div>
      </footer>

      {settingsTab !== 'approvals' && livePendingApproval && (
        <aside className="floating-approval" role="alertdialog" aria-label={tr('操作审批请求', 'Action approval request')}>
          <div className="fa-hd">
            <span className={`tag ${livePendingApproval.risk === 'HIGH' ? 'alert-t' : livePendingApproval.risk === 'MEDIUM' ? 'warn-t' : 'ok-t'}`}>
              {formatRiskLabel(livePendingApproval.risk, locale)}
            </span>
            <span className="tag">{getApprovalTypeLabel(livePendingApproval.type, tr)}</span>
            <span className="m9">{getProfileLabel(livePendingApproval.agent_id, state.profiles, locale)}</span>
            <span className="m9" style={{ marginLeft: 'auto', color: 'var(--warn)' }}>{tr('等待审批', 'Pending')}</span>
          </div>
          <div className="fa-title">{livePendingApproval.title}</div>
          <div className="fa-sub ell" title={livePendingApproval.sub}>{livePendingApproval.sub}</div>
          <div className="fa-actions">
            <HudButton variant="primary" size="xs" icon="check" onClick={() => actions.decideApproval(livePendingApproval.id, true, false)}>
              {tr('批准', 'Approve')}
            </HudButton>
            <HudButton size="xs" onClick={() => actions.decideApproval(livePendingApproval.id, true, true)}>
              {tr('同类放行', 'Always Allow')}
            </HudButton>
            <HudButton variant="danger" size="xs" icon="close" onClick={() => actions.decideApproval(livePendingApproval.id, false, false)}>
              {tr('拒绝', 'Deny')}
            </HudButton>
          </div>
          <div className="fa-links">
            <button type="button" className="lnk" onClick={() => setSettingsTab('approvals')}>{tr('查看详情', 'Details')}</button>
            <button
              type="button"
              className="lnk"
              style={{ color: 'var(--warn)' }}
              onClick={() => {
                actions.updateSettings({ executionMode: 'full_auto' })
                actions.decideApproval(livePendingApproval.id, true, false)
              }}
            >
              {tr('切换全自动并批准', 'Full Auto & Approve')}
            </button>
          </div>
        </aside>
      )}

      {(() => {
        const onboardingOpen = state.ready && !state.offline && !state.settings.onboarded
        return (
          <>
            {onboardingOpen && (
              <Suspense fallback={null}>
                <OnboardingModal
                  settings={state.settings}
                  onComplete={(patch) => actions.updateSettings(patch)}
                />
              </Suspense>
            )}

            {updateModalOpen && availableUpdate && !onboardingOpen && (
              <Suspense fallback={null}>
                <UpdateModal
                  update={availableUpdate}
                  currentVersion={appVersion}
                  onDismiss={handleDismissUpdateModal}
                  onOpenSettings={() => setSettingsTab('about')}
                />
              </Suspense>
            )}
          </>
        )
      })()}

      {settingsTab && (
        <Suspense fallback={null}>
          <SettingsDrawer
            settings={state.settings}
            approvals={state.approvals}
            profiles={state.profiles}
            initialTab={settingsTab}
            availableUpdate={availableUpdate}
            onUpdateFound={setAvailableUpdate}
            actions={actions}
            onClose={() => setSettingsTab(null)}
          />
        </Suspense>
      )}

      <ToastViewport />
    </div>
  )
}

function App() {
  const store = useWorkbenchStore()
  const persistLanguage = useCallback(
    (language) => store.actions.updateSettings({ language }),
    [store.actions]
  )
  return (
    <I18nProvider
      settingsLanguage={store.state.ready && !store.state.offline ? store.state.settings.language : undefined}
      onPersistLanguage={persistLanguage}
    >
      <AppShell {...store} />
    </I18nProvider>
  )
}

createRoot(document.getElementById('root')).render(<App />)
