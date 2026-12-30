import React, { useEffect, useRef, useState } from 'react'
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
import {
  AgentsPage,
  OverviewPage,
  SchedulesPage,
  WorkbenchPage,
} from './components/HudPages'
import { SkillsPage } from './components/SkillsPage'
import { OnboardingModal } from './components/OnboardingModal'
import { SettingsDrawer } from './components/SettingsDrawer'
import { UpdateModal } from './components/UpdateModal'
import { AppIcon } from './components/ui/AppIcon'
import { HudButton } from './components/ui/HudButton'
import { formatRiskLabel, getProfileLabel } from './lib/formatters'
import { checkAppUpdate, getAppVersion, isTauriRuntime } from './lib/updater'
import { dismissAnnouncement, fetchActiveAnnouncement } from './lib/announcement'
import './style.css'

const NAV_ITEMS = [
  { id: 'overview', label: '总览', icon: 'overview' },
  { id: 'workbench', label: '工作台', icon: 'workbench' },
  { id: 'agents', label: '智能体', icon: 'agents' },
  { id: 'schedules', label: '定时', icon: 'schedule' },
  { id: 'skills', label: '技能', icon: 'spark' },
]

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const pad = (n) => String(n).padStart(2, '0')
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
  return {
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    date: `${days[now.getDay()]} ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
  }
}

function App() {
  const { state, activeProfile, activeSkin, actions } = useWorkbenchStore()
  const [ttsEnabled, setTtsEnabled] = useState(() => {
    try {
      return localStorage.getItem('aegis_tts_enabled') !== 'false'
    } catch {
      return true
    }
  })
  const [page, navigate] = useState('overview')
  const [settingsTab, setSettingsTab] = useState(null)
  const [draftCommand, setDraftCommand] = useState(null)
  const triggerSlashCommand = (prefix) => {
    navigate('overview')
    setDraftCommand({ text: prefix, seq: Date.now() })
  }
  const history = useRef([])
  const clock = useClock()
  const pendingCount = state.approvals.filter((a) => a.status === 'pending').length
  const livePendingApproval = state.approvals.find((a) => a.status === 'pending' && a.id !== 'ap-demo-1')
  const execMode = state.settings.executionMode || 'guarded'
  const isFullAuto = execMode === 'full_auto'
  const execBadge = isFullAuto ? '完全放开' : execMode === 'strict' ? '严格审批' : '守护模式'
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

  const toggleTts = () => {
    setTtsEnabled((prev) => {
      const next = !prev
      try {
        localStorage.setItem('aegis_tts_enabled', String(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  useEffect(() => {
    document.title = `${state.settings.brandName || 'KMOS'} — 全息 AI 桌面指挥舱`
  }, [state.settings.brandName])

  // Native desktop feel: suppress browser context menu except inside editable inputs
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

  return (
    <div className="hud-root micro-grid" id="desk">
      <div className="vignette" />

      <header className="topbar">
        <div className="brand">
          <b>{state.settings.brandName || 'KMOS'}</b>
        </div>

        <nav className="nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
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
            title={ttsEnabled ? '静音 AI 语音朗读' : '开启 AI 语音朗读'}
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
                ? `发现新版本 v${availableUpdate.version} · 设置与审批`
                : '设置与审批'
            }
            onClick={() => setSettingsTab(availableUpdate && pendingCount === 0 ? 'about' : 'api')}
          >
            <AppIcon name="settings" size={14} />
            {pendingCount > 0 ? (
              <b className="icon-btn-badge">{pendingCount}</b>
            ) : availableUpdate ? (
              <i className="icon-btn-update-dot" aria-label={`发现新版本 v${availableUpdate.version}`} />
            ) : null}
          </button>

          {document.fullscreenEnabled && (
            <button
              type="button"
              className="icon-btn"
              title="切换全屏"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              }
            >
              <AppIcon name="fullscreen" size={14} />
            </button>
          )}

          <div className="clk">
            <b className="tab">{clock.time}</b>
            <span className="sub">{clock.date}</span>
          </div>
        </div>
      </header>

      {announcement && (
        <div
          className={`announcement-bar tone-${announcement.tone || 'info'}`}
          role="status"
          aria-live="polite"
        >
          <span className="announcement-badge">{announcement.badge || '公告'}</span>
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
                {announcement.linkText || '查看详情'}
              </button>
            ) : (
              <a
                href={announcement.link}
                target="_blank"
                rel="noopener noreferrer"
                className="announcement-link"
              >
                {announcement.linkText || '查看详情'}
              </a>
            ))}
          {announcement.dismissible !== false && (
            <button
              type="button"
              className="announcement-close"
              onClick={handleDismissAnnouncement}
              aria-label="关闭公告"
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
          />
        )}
        {page === 'workbench' && (
          <WorkbenchPage state={state} actions={actions} onTriggerCommand={triggerSlashCommand} />
        )}
        {page === 'agents' && <AgentsPage state={state} actions={actions} />}
        {page === 'schedules' && <SchedulesPage state={state} actions={actions} />}
        {page === 'skills' && <SkillsPage state={state} actions={actions} />}
      </main>

      <footer className="hud-foot">
        <div>
          <span className="foot-item" title={state.offline ? '本地 Sidecar 节点未连接' : '本地 Pi 引擎节点运行正常'}>
            <i className={`foot-dot ${state.offline ? 'err' : 'ok'}`} />
            {state.offline ? '节点离线' : '节点在线'}
          </span>
          <span className="foot-item" title={netOnline ? '当前网络连接正常' : '当前处于离线网络环境'}>
            <i className={`foot-dot ${netOnline ? 'ok' : 'err'}`} />
            {netOnline ? '网络正常' : '网络断开'}
          </span>
          <button
            type="button"
            className="foot-item lnk"
            style={{ color: isFullAuto ? 'var(--warn)' : pendingCount > 0 ? 'var(--warn)' : execMode === 'strict' ? 'var(--text)' : 'var(--signal)' }}
            title="点击打开设置 → 审批与安全"
            onClick={() => setSettingsTab('approvals')}
          >
            <i className={`foot-dot ${isFullAuto || pendingCount > 0 ? 'warn' : 'ok'}`} />
            {execBadge}
            {pendingCount > 0 ? ` · ${pendingCount} 待审` : ''}
          </button>
          <button
            type="button"
            className="foot-item lnk"
            style={{ color: state.settings.hasDeepseekKey ? 'var(--second)' : 'var(--warn)' }}
            title="点击打开设置 → 模型配置"
            onClick={() => setSettingsTab('api')}
          >
            <i className={`foot-dot ${state.settings.hasDeepseekKey ? 'ok' : 'warn'}`} />
            {state.settings.hasDeepseekKey ? `模型 ${state.settings.deepseekModel || 'LLM'}` : '待配置密钥'}
          </button>
        </div>
        <div>
          <button
            type="button"
            className="foot-ctx"
            title="点击输入 /compact 压缩上下文，或输入 /new 开启新对话"
            onClick={() => triggerSlashCommand('/compact')}
          >
            <span>
              上下文 {fmtTokens(ctx.tokens)} / {fmtTokens(ctx.contextWindow)} ({ctxPct}%)
            </span>
            <span className="foot-ctx-bar" aria-hidden="true">
              <span className={`foot-ctx-fill${ctxTone ? ` ${ctxTone}` : ''}`} style={{ width: `${ctxPct}%` }} />
            </span>
          </button>
          <span className="foot-item">
            分身 {workingCount > 0 ? `${workingCount} 运行 / ` : ''}{totalAgents} 节点
          </span>
        </div>
      </footer>

      {settingsTab !== 'approvals' && livePendingApproval && (
        <aside className="floating-approval" role="alertdialog" aria-label="操作审批请求">
          <div className="fa-hd">
            <span className={`tag ${livePendingApproval.risk === 'HIGH' ? 'alert-t' : livePendingApproval.risk === 'MEDIUM' ? 'warn-t' : 'ok-t'}`}>
              {formatRiskLabel(livePendingApproval.risk)}
            </span>
            <span className="m9">{getProfileLabel(livePendingApproval.agent_id, state.profiles)}</span>
            <span className="m9" style={{ marginLeft: 'auto', color: 'var(--warn)' }}>等待审批</span>
          </div>
          <div className="fa-title">{livePendingApproval.title}</div>
          <div className="fa-sub ell" title={livePendingApproval.sub}>{livePendingApproval.sub}</div>
          <div className="fa-actions">
            <HudButton variant="primary" size="xs" icon="check" onClick={() => actions.decideApproval(livePendingApproval.id, true, false)}>
              批准
            </HudButton>
            <HudButton size="xs" onClick={() => actions.decideApproval(livePendingApproval.id, true, true)}>
              同类放行
            </HudButton>
            <HudButton variant="danger" size="xs" icon="close" onClick={() => actions.decideApproval(livePendingApproval.id, false, false)}>
              拒绝
            </HudButton>
          </div>
          <div className="fa-links">
            <button type="button" className="lnk" onClick={() => setSettingsTab('approvals')}>查看详情</button>
            <button
              type="button"
              className="lnk"
              style={{ color: 'var(--warn)' }}
              onClick={() => {
                actions.updateSettings({ executionMode: 'full_auto' })
                actions.decideApproval(livePendingApproval.id, true, false)
              }}
            >
              切换全自动并批准
            </button>
          </div>
        </aside>
      )}

      {state.ready && !state.offline && !state.settings.onboarded && (
        <OnboardingModal
          settings={state.settings}
          onComplete={(patch) => actions.updateSettings(patch)}
        />
      )}

      {updateModalOpen && availableUpdate && state.settings.onboarded && (
        <UpdateModal
          update={availableUpdate}
          currentVersion={appVersion}
          onDismiss={handleDismissUpdateModal}
          onOpenSettings={() => setSettingsTab('about')}
        />
      )}

      {settingsTab && (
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
      )}
    </div>
  )
}

createRoot(document.getElementById('root')).render(<App />)
