import React, { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import {
  buildModelOptions,
  detectProviderPreset,
  getLlmProviderPresets,
  isLocalProviderUrl,
} from '../lib/llmProviders'
import { applySkin, getAllSkins, getSkinDisplay } from '../skins/registry'
import { AppIcon } from './ui/AppIcon'
import { HudSelect } from './ui/HudSelect'
import { HudButton } from './ui/HudButton'
import { formatBytes, formatRiskLabel, getProfileLabel } from '../lib/formatters'
import {
  getApprovalTypeLabel,
  getAutoRuleMeta,
  getExecutionModes,
  resolveAutoRuleType,
} from '../lib/domain'
import { useAppUpdateInstaller } from '../lib/hooks'
import { toast } from '../lib/toast'
import {
  WEBSITE_URL,
  RELEASES_URL,
  getAppVersion,
  checkAppUpdate,
} from '../lib/updater'
import { CHANGELOG, getChangelogLabel } from '../lib/changelog'
import { fetchAnnouncementHistory } from '../lib/announcement'
import { useI18n } from '../lib/i18n'

const VOICE_OPTIONS = [
  { value: 'male-qn-jingying', zh: '沉稳管家（精英男声）', en: 'Composed Butler (Elite Male)', icon: 'volumeOn' },
  { value: 'male-qn-badao', zh: '低沉战术（磁性男声）', en: 'Deep Tactical (Baritone Male)', icon: 'volumeOn' },
  { value: 'male-qn-qingse', zh: '清朗青年（自然男声）', en: 'Crisp Youth (Natural Male)', icon: 'volumeOn' },
  { value: 'male-qn-daxuesheng', zh: '阳光搭档（活力男声）', en: 'Upbeat Partner (Energetic Male)', icon: 'volumeOn' },
  { value: 'audiobook_male_1', zh: '深邃旁白（故事男声 1）', en: 'Deep Narrator (Audiobook Male 1)', icon: 'volumeOn' },
  { value: 'audiobook_male_2', zh: '温润书声（故事男声 2）', en: 'Warm Narrator (Audiobook Male 2)', icon: 'volumeOn' },
  { value: 'presenter_male', zh: '新闻主播（专业男声）', en: 'Anchor (Professional Male)', icon: 'volumeOn' },
  { value: 'female-shaonv', zh: '清澈助理（自然女声）', en: 'Clear Assistant (Natural Female)', icon: 'volumeOn' },
  { value: 'female-yujie', zh: '干练总监（成熟女声）', en: 'Crisp Director (Mature Female)', icon: 'volumeOn' },
  { value: 'female-chengshu', zh: '知性顾问（温柔女声）', en: 'Poised Advisor (Warm Female)', icon: 'volumeOn' },
  { value: 'female-tianmei', zh: '灵动秘书（甜美女声）', en: 'Bright Secretary (Sweet Female)', icon: 'volumeOn' },
  { value: 'audiobook_female_1', zh: '治愈讲述（故事女声）', en: 'Calm Narrator (Audiobook Female)', icon: 'volumeOn' },
  { value: 'presenter_female', zh: '播报主播（专业女声）', en: 'Anchor (Professional Female)', icon: 'volumeOn' },
  { value: 'English_Graceful_Lady', zh: 'Graceful Lady（优雅英文女声）', en: 'Graceful Lady (English Female)', icon: 'volumeOn' },
  { value: 'English_CaptivatingStoryteller', zh: 'Storyteller（叙事英文男声）', en: 'Captivating Storyteller (English Male)', icon: 'volumeOn' },
]

const VISION_PROVIDER_PRESETS = [
  { value: 'inherit', zh: '复用主模型（默认）', en: 'Reuse Primary Model (Default)', baseUrl: '', model: '', icon: 'spark' },
  { value: 'openai', zh: 'OpenAI · gpt-4o-mini', en: 'OpenAI · gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', icon: 'image' },
  { value: 'dashscope', zh: '阿里云百炼 · qwen-vl-max', en: 'DashScope · qwen-vl-max', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max', icon: 'image' },
  { value: 'zhipu', zh: '智谱 · glm-4v-flash', en: 'Zhipu · glm-4v-flash', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-flash', icon: 'image' },
  { value: 'siliconflow', zh: '硅基流动 · Qwen2.5-VL-72B', en: 'SiliconFlow · Qwen2.5-VL-72B', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-VL-72B-Instruct', icon: 'image' },
  { value: 'openrouter', zh: 'OpenRouter · gemini-2.5-flash', en: 'OpenRouter · gemini-2.5-flash', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash', icon: 'image' },
  { value: 'custom', zh: '自定义视觉接口', en: 'Custom Vision API', baseUrl: '', model: '', icon: 'settings' },
]

function detectVisionPreset(baseUrl, model) {
  if (!model && !baseUrl) return 'inherit'
  const found = VISION_PROVIDER_PRESETS.find((p) => p.baseUrl && baseUrl && baseUrl.startsWith(p.baseUrl))
  return found ? found.value : 'custom'
}

export function SettingsDrawer({
  settings,
  approvals = [],
  profiles = [],
  initialTab = 'general',
  availableUpdate: initialUpdate = null,
  onUpdateFound,
  actions,
  onClose,
}) {
  const { language, locale, systemLocale, setLanguage, tr } = useI18n()
  const [tab, setTab] = useState(initialTab || 'general')
  const [modelTab, setModelTab] = useState('text')
  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab])

  const [deepseekApiKey, setDeepseekApiKey] = useState('')
  const [deepseekBaseUrl, setDeepseekBaseUrl] = useState(settings.deepseekBaseUrl || 'https://api.deepseek.com')
  const [deepseekModel, setDeepseekModel] = useState(settings.deepseekModel || 'deepseek-chat')
  const [providerPreset, setProviderPreset] = useState(() =>
    detectProviderPreset(settings.deepseekBaseUrl || 'https://api.deepseek.com')
  )
  const [fetchedModels, setFetchedModels] = useState(() =>
    Array.isArray(settings.availableModels) ? settings.availableModels : []
  )
  const [manualModel, setManualModel] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)

  const [visionModel, setVisionModel] = useState(settings.visionModel || '')
  const [visionBaseUrl, setVisionBaseUrl] = useState(settings.visionBaseUrl || '')
  const [visionPreset, setVisionPreset] = useState(() =>
    detectVisionPreset(settings.visionBaseUrl || '', settings.visionModel || '')
  )
  const [visionApiKey, setVisionApiKey] = useState('')

  const [minimaxApiKey, setMinimaxApiKey] = useState('')
  const [voiceId, setVoiceId] = useState(settings.voiceId || 'male-qn-jingying')
  const [voiceSpeed, setVoiceSpeed] = useState(() => {
    const n = Number(settings.voiceSpeed)
    return Number.isFinite(n) ? Math.min(2, Math.max(0.5, n)) : 1.08
  })
  const [assistantName, setAssistantName] = useState(settings.assistantName || 'KMOS')
  const [userTitle, setUserTitle] = useState(settings.userTitle || 'Boss')
  const [dailyBudgetUsd, setDailyBudgetUsd] = useState(settings.dailyBudgetUsd || 5)

  useEffect(() => {
    const n = Number(settings.voiceSpeed)
    if (Number.isFinite(n)) setVoiceSpeed(Math.min(2, Math.max(0.5, n)))
  }, [settings.voiceSpeed])

  const pendingApprovals = approvals.filter((a) => a.status === 'pending')
  const [selectedApprovalId, setSelectedApprovalId] = useState(pendingApprovals[0]?.id || approvals[0]?.id)
  const currentApproval = approvals.find((a) => a.id === selectedApprovalId) || pendingApprovals[0] || approvals[0]

  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)

  const [appVersion, setAppVersion] = useState('')
  const [updateChecking, setUpdateChecking] = useState(false)
  const [availableUpdate, setAvailableUpdate] = useState(initialUpdate || null)
  const [updateMessage, setUpdateMessage] = useState(
    initialUpdate ? tr(`发现新版本 v${initialUpdate.version}`, `New version v${initialUpdate.version} available`) : '',
  )
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyItems, setHistoryItems] = useState(null)

  const {
    installing: updateInstalling,
    phase: updatePhase,
    progress: updateProgress,
    downloaded: updateDownloaded,
    total: updateTotal,
    readyToRestart: updateReadyToRestart,
    error: updateError,
    setError: setUpdateError,
    reset: resetUpdateInstaller,
    install: handleInstallUpdate,
    restart: handleRestartNow,
  } = useAppUpdateInstaller(availableUpdate, {
    onInstalled: (u) => {
      setUpdateMessage(
        tr(
          `v${u.version} 已下载并安装完成，请重启应用生效`,
          `v${u.version} downloaded and installed. Restart to apply.`
        )
      )
    },
  })

  const executionModes = getExecutionModes(tr)
  const providerPresets = getLlmProviderPresets(locale)
  const voiceOptions = VOICE_OPTIONS.map((v) => ({
    value: v.value,
    label: tr(v.zh, v.en),
    icon: v.icon,
  }))
  const visionPresets = VISION_PROVIDER_PRESETS.map((v) => ({
    ...v,
    label: tr(v.zh, v.en),
  }))
  const skins = getAllSkins().map((s) => getSkinDisplay(s, locale))

  const detectedSystemLabel = systemLocale === 'zh' ? '简体中文' : 'English'
  const languageOptions = [
    {
      value: 'system',
      label: tr(
        `跟随系统（当前：${detectedSystemLabel}）`,
        `Follow System (${detectedSystemLabel})`
      ),
      icon: 'settings',
    },
    { value: 'zh', label: '简体中文 (Chinese)', icon: 'spark' },
    { value: 'en', label: 'English', icon: 'spark' },
  ]

  useEffect(() => {
    if (initialUpdate) {
      setAvailableUpdate(initialUpdate)
      setUpdateMessage((prev) => prev || tr(`发现新版本 v${initialUpdate.version}`, `New version v${initialUpdate.version} available`))
    }
  }, [initialUpdate, tr])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const handleToggleHistory = async () => {
    const next = !historyOpen
    setHistoryOpen(next)
    if (next && historyItems === null && !historyLoading) {
      setHistoryLoading(true)
      try {
        const items = await fetchAnnouncementHistory()
        setHistoryItems(items)
      } finally {
        setHistoryLoading(false)
      }
    }
  }

  useEffect(() => {
    let active = true
    getAppVersion().then((v) => {
      if (active) setAppVersion(v)
    })
    return () => {
      active = false
    }
  }, [])

  const handleCheckUpdate = async () => {
    setUpdateChecking(true)
    resetUpdateInstaller()
    setUpdateMessage('')
    setAvailableUpdate(null)
    try {
      const update = await checkAppUpdate()
      if (update) {
        setAvailableUpdate(update)
        onUpdateFound?.(update)
        const msg = tr(`发现新版本 v${update.version}`, `New version v${update.version} available`)
        setUpdateMessage(msg)
        toast.info(msg)
      } else {
        onUpdateFound?.(null)
        const msg = tr('当前已是最新版本', 'You are up to date')
        setUpdateMessage(msg)
        toast.success(msg)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setUpdateError(msg)
      toast.error(msg)
    } finally {
      setUpdateChecking(false)
    }
  }

  const modelOptions = buildModelOptions(fetchedModels, deepseekModel, providerPreset, { locale })

  const pickProvider = (val) => {
    setProviderPreset(val)
    if (val === 'custom') return
    const preset = providerPresets.find((p) => p.value === val)
    if (preset?.baseUrl) setDeepseekBaseUrl(preset.baseUrl)
    if (preset?.defaultModel) setDeepseekModel(preset.defaultModel)
    setFetchedModels([])
    setManualModel(false)
  }

  const pickVisionPreset = (val) => {
    setVisionPreset(val)
    if (val === 'inherit') {
      setVisionBaseUrl('')
      setVisionModel('')
      return
    }
    if (val === 'custom') return
    const preset = visionPresets.find((p) => p.value === val)
    if (preset) {
      setVisionBaseUrl(preset.baseUrl)
      setVisionModel(preset.model)
    }
  }

  const handleFetchModels = async () => {
    setLoadingModels(true)
    try {
      const res = await apiFetch('/api/settings/models', {
        method: 'POST',
        body: JSON.stringify({
          apiKey: deepseekApiKey.trim() || undefined,
          baseUrl: deepseekBaseUrl.trim(),
        }),
      })
      const list = Array.isArray(res.models) ? res.models : []
      setFetchedModels(list)
      setManualModel(false)
      if (list.length > 0 && !list.some((m) => m.id === deepseekModel)) {
        setDeepseekModel(list[0].id)
      }
      toast.success(res.message || tr(`已获取 ${list.length} 个可用模型`, `Fetched ${list.length} available models`))
    } catch (e) {
      toast.error(e.message || tr('获取模型列表失败', 'Failed to fetch model list'))
    } finally {
      setLoadingModels(false)
    }
  }

  const saveConfig = async (e) => {
    e?.preventDefault()
    setSaving(true)
    const identityChanged =
      assistantName.trim() !== String(settings.assistantName || '').trim() ||
      userTitle.trim() !== String(settings.userTitle || '').trim()
    try {
      await actions.updateSettings({
        assistantName,
        brandName: assistantName,
        userTitle,
        deepseekBaseUrl: deepseekBaseUrl.trim(),
        deepseekModel: deepseekModel.trim() || 'deepseek-chat',
        availableModels: fetchedModels,
        visionModel: visionModel.trim(),
        visionBaseUrl: visionBaseUrl.trim(),
        voiceId,
        voiceSpeed: Math.min(2, Math.max(0.5, Number(voiceSpeed) || 1.08)),
        dailyBudgetUsd: Number(dailyBudgetUsd) || 5,
        ...(deepseekApiKey.trim() ? { deepseekApiKey: deepseekApiKey.trim() } : {}),
        ...(visionApiKey.trim() ? { visionApiKey: visionApiKey.trim() } : {}),
        ...(minimaxApiKey.trim() ? { minimaxApiKey: minimaxApiKey.trim() } : {}),
      })
      setDeepseekApiKey('')
      setVisionApiKey('')
      setMinimaxApiKey('')
      if (identityChanged) {
        toast.success(
          tr(
            '配置已保存；若当前对话仍沿用旧称呼，输入 /reload 重载或 /new 开启新对话即可生效',
            'Saved. If the active chat still uses the old name/title, run /reload or /new.'
          )
        )
      } else {
        toast.success(tr('配置已保存并实时生效', 'Settings saved and applied'))
      }
    } catch (err) {
      toast.error(
        tr(
          `保存失败：${err?.message || '请检查后端服务是否在线'}`,
          `Save failed: ${err?.message || 'Check if the sidecar service is online'}`
        )
      )
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    try {
      const res = await apiFetch('/api/settings/test-connection', {
        method: 'POST',
        body: JSON.stringify({ deepseekApiKey, deepseekBaseUrl, deepseekModel }),
      })
      toast.success(res.message || tr('连接成功', 'Connection succeeded'))
    } catch (e) {
      toast.error(e.message || tr('连接失败', 'Connection failed'))
    } finally {
      setTesting(false)
    }
  }

  const toggleRule = async (idx) => {
    const next = (settings.autoRules || []).map((r, i) => {
      if (i !== idx) return r
      const type = resolveAutoRuleType(r)
      return {
        ...r,
        type,
        rule: r.rule || type,
        mode: r.mode === 'auto' ? 'ask' : 'auto',
      }
    })
    await actions.updateSettings({ autoRules: next })
  }

  const execMode = settings.executionMode || 'guarded'

  const handleSelectLanguage = (next) => {
    setLanguage(next)
    const msg =
      next === 'zh'
        ? '界面语言已切换为简体中文'
        : next === 'en'
          ? 'Interface language switched to English'
          : systemLocale === 'zh'
            ? '已跟随系统语言（简体中文）'
            : 'Following system language (English)'
    toast.success(msg)
  }

  const menuItems = [
    { id: 'general', label: tr('通用设置', 'General'), icon: 'settings' },
    { id: 'api', label: tr('模型与语音', 'Models & Voice'), icon: 'key' },
    { id: 'approvals', label: tr('审批与安全', 'Approvals & Safety'), icon: 'approval', badge: pendingApprovals.length },
    { id: 'about', label: tr('关于与更新', 'About & Updates'), icon: 'info', dot: Boolean(availableUpdate) },
  ]

  return (
    <div className="settings-modal-backdrop" onClick={onClose}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label={tr('系统设置', 'System Settings')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-inner">
          <div className="settings-modal-hd">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <AppIcon name="settings" size={16} style={{ color: 'var(--signal)' }} />
            <h3>{tr('系统设置', 'System Settings')}</h3>
          </div>
          <button type="button" className="icon-x" onClick={onClose} aria-label={tr('关闭', 'Close')}>
            <AppIcon name="close" size={16} />
          </button>
        </div>

        <div className="settings-modal-layout">
          <aside className="settings-sidebar">
            <nav className="settings-nav" aria-label={tr('设置菜单', 'Settings menu')}>
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`settings-nav-item${tab === item.id ? ' on' : ''}`}
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <AppIcon name={item.icon} size={14} style={{ flex: 'none' }} />
                  <span className="settings-nav-label">{item.label}</span>
                  {item.badge > 0 && (
                    <b className="nv-n" style={{ position: 'static', flex: 'none' }}>{item.badge}</b>
                  )}
                  {!item.badge && item.dot && (
                    <i className="dtab-dot" aria-label={tr('发现新版本', 'Update available')} />
                  )}
                </button>
              ))}
            </nav>

            <div className="settings-sidebar-foot">
              <span>{settings.brandName || 'KMOS'} · v{appVersion || '0.1.0'}</span>
              <span>{tr('系统语言：', 'OS Locale: ')}{detectedSystemLabel}</span>
            </div>
          </aside>

          <div className="settings-content">
            <div className="settings-stack">
              {tab === 'general' && (
                <>
                  <div className="settings-section">
                    <div className="settings-section-hd">
                      <span className="settings-section-title">{tr('语言与区域', 'Language & Region')}</span>
                    </div>
                    <div className="form-row" style={{ maxWidth: 340 }}>
                      <label>{tr('界面显示语言', 'Interface Language')}</label>
                      <HudSelect
                        value={language}
                        onChange={handleSelectLanguage}
                        options={languageOptions}
                        ariaLabel={tr('选择界面语言', 'Select interface language')}
                      />
                    </div>
                    <div className="m10" style={{ color: 'var(--muted)', lineHeight: 1.55 }}>
                      {language === 'system'
                        ? tr(
                            `默认跟随操作系统语言，当前自动识别为：${detectedSystemLabel}。`,
                            `Defaults to your operating system language. Currently detected: ${detectedSystemLabel}.`
                          )
                        : tr(
                            `已手动锁定为 ${language === 'zh' ? '简体中文' : 'English'}（系统语言为 ${detectedSystemLabel}）。`,
                            `Manually set to ${language === 'zh' ? '简体中文' : 'English'} (OS locale: ${detectedSystemLabel}).`
                          )}
                    </div>
                  </div>

                  <div className="settings-section">
                    <div className="settings-section-hd">
                      <span className="settings-section-title">{tr('全息皮肤主题', 'Hologram Skins')}</span>
                    </div>
                    <div className="settings-skin-grid">
                      {skins.map((skin) => (
                        <button
                          key={skin.id}
                          type="button"
                          className={`skin-card${settings.activeSkin === skin.id ? ' on' : ''}`}
                          onClick={() => {
                            applySkin(skin, true)
                            actions.updateSettings({ activeSkin: skin.id })
                          }}
                        >
                          <span className="skin-swatch" style={{ background: skin.palette.signal }} />
                          <b>{skin.name}</b>
                          <span>{skin.tagline}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-section" style={{ paddingTop: 12, borderTop: '1px solid var(--grid)' }}>
                    <div className="settings-section-hd">
                      <span className="settings-section-title">{tr('初始化向导', 'Setup Wizard')}</span>
                    </div>
                    <div className="m10" style={{ color: 'var(--muted)', lineHeight: 1.55 }}>
                      {tr(
                        '需要重新设置主控名称、皮肤或模型 API 密钥时，可随时重启首次引导向导。',
                        'Reopen the initial setup wizard anytime to reconfigure assistant name, skin, or model API keys.'
                      )}
                    </div>
                    <div>
                      <HudButton icon="refresh" onClick={() => actions.updateSettings({ onboarded: false })}>
                        {tr('重新打开初始化向导', 'Reopen Setup Wizard')}
                      </HudButton>
                    </div>
                  </div>
                </>
              )}

              {tab === 'api' && (
                <form className="settings-stack" onSubmit={saveConfig}>
                  <div className="sub-tabs" role="tablist" aria-label={tr('模型类型切换', 'Model category')} style={{ maxWidth: 360 }}>
                    {[
                      ['text', tr('文本模型', 'Text')],
                      ['voice', tr('语音模型', 'Voice')],
                      ['vision', tr('视觉模型', 'Vision')],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={modelTab === id}
                        className={`sub-tab${modelTab === id ? ' on' : ''}`}
                        onClick={() => setModelTab(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {modelTab === 'text' && (
                    <div className="settings-stack" style={{ gap: 12 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div className="form-row">
                          <label>{tr('主控名称', 'Assistant Name')}</label>
                          <input value={assistantName} onChange={(e) => setAssistantName(e.target.value)} />
                        </div>
                        <div className="form-row">
                          <label>{tr('用户称呼', 'Your Title')}</label>
                          <input value={userTitle} onChange={(e) => setUserTitle(e.target.value)} />
                        </div>
                      </div>
                      <div className="form-row">
                        <label>{tr('模型供应商', 'Model Provider')}</label>
                        <HudSelect value={providerPreset} onChange={pickProvider} options={providerPresets} />
                      </div>
                      <div className="form-row">
                        <label>
                          {tr('模型 API Key', 'Model API Key')}（{settings.hasDeepseekKey
                            ? tr('已配置', 'Configured')
                            : isLocalProviderUrl(deepseekBaseUrl)
                              ? tr('本地免 Key 可选', 'Optional for local')
                              : tr('未配置 · 必填', 'Not set · Required')}）
                        </label>
                        <input
                          type="password"
                          value={deepseekApiKey}
                          onChange={(e) => setDeepseekApiKey(e.target.value)}
                          placeholder={tr('sk-...（留空保持当前值）', 'sk-... (leave blank to keep current)')}
                        />
                      </div>
                      <div className="form-row">
                        <label>API Base URL</label>
                        <input
                          value={deepseekBaseUrl}
                          onChange={(e) => {
                            const next = e.target.value
                            setDeepseekBaseUrl(next)
                            setProviderPreset(detectProviderPreset(next))
                          }}
                          placeholder="https://api.openai.com/v1"
                        />
                      </div>
                      <div className="form-row">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <label>
                            {tr('默认模型', 'Default Model')}
                            {fetchedModels.length > 0 ? tr(`（已拉取 ${fetchedModels.length} 个）`, ` (${fetchedModels.length} loaded)`) : ''}
                          </label>
                          <button type="button" className="lnk" onClick={() => setManualModel((v) => !v)}>
                            {manualModel ? tr('切换下拉选择', 'Select from list') : tr('手动输入 ID', 'Enter ID manually')}
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            {manualModel ? (
                              <input
                                style={{ width: '100%' }}
                                value={deepseekModel}
                                onChange={(e) => setDeepseekModel(e.target.value)}
                                placeholder={tr('输入模型 ID，如 gpt-4o / deepseek-chat', 'Model ID, e.g. gpt-4o / deepseek-chat')}
                              />
                            ) : (
                              <HudSelect
                                searchable
                                value={deepseekModel}
                                onChange={setDeepseekModel}
                                options={modelOptions}
                                placeholder={tr('请拉取或选择模型', 'Fetch or select a model')}
                              />
                            )}
                          </div>
                          <HudButton
                            icon="refresh"
                            disabled={loadingModels || (!settings.hasDeepseekKey && !deepseekApiKey.trim() && !isLocalProviderUrl(deepseekBaseUrl))}
                            onClick={handleFetchModels}
                            style={{ height: 32, flex: 'none' }}
                          >
                            {loadingModels ? tr('拉取中…', 'Loading…') : tr('拉取模型', 'Fetch Models')}
                          </HudButton>
                        </div>
                      </div>
                      <div className="form-row" style={{ maxWidth: 240 }}>
                        <label>{tr('每日预算预警上限（USD）', 'Daily Budget Alert Limit (USD)')}</label>
                        <input type="number" step="0.5" value={dailyBudgetUsd} onChange={(e) => setDailyBudgetUsd(e.target.value)} />
                      </div>
                      <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
                        <HudButton icon="refresh" disabled={testing} onClick={handleTest}>
                          {testing ? tr('测试中…', 'Testing…') : tr('测试连通性', 'Test Connection')}
                        </HudButton>
                        <HudButton type="submit" variant="primary" size="md" icon="save" disabled={saving}>
                          {saving ? tr('保存中…', 'Saving…') : tr('保存配置', 'Save Settings')}
                        </HudButton>
                      </div>
                    </div>
                  )}

                  {modelTab === 'voice' && (
                    <div className="settings-stack" style={{ gap: 12, maxWidth: 480 }}>
                      <div className="form-row">
                        <label>{tr('MiniMax 语音 API Key', 'MiniMax Voice API Key')}（{settings.hasMinimaxKey ? tr('已配置', 'Configured') : tr('未配置', 'Not set')}）</label>
                        <input
                          type="password"
                          value={minimaxApiKey}
                          onChange={(e) => setMinimaxApiKey(e.target.value)}
                          placeholder={tr('用于语音识别（ASR）与合成（TTS）', 'Used for speech recognition (ASR) and synthesis (TTS)')}
                        />
                      </div>
                      <div className="form-row">
                        <label>{tr('默认语音音色', 'Default Voice')}</label>
                        <HudSelect value={voiceId} onChange={setVoiceId} options={voiceOptions} />
                      </div>
                      <div className="form-row">
                        <label>{tr('默认语音语速', 'Default Voice Speed')}</label>
                        <div className="voice-speed-row">
                          <input
                            type="range"
                            min={0.5}
                            max={2.0}
                            step={0.05}
                            value={voiceSpeed}
                            onChange={(e) => setVoiceSpeed(Number(e.target.value))}
                            aria-label={tr('默认语音语速', 'Default Voice Speed')}
                          />
                          <span className="voice-speed-val">{Number(voiceSpeed).toFixed(2)}x</span>
                        </div>
                        <div className="voice-speed-presets">
                          {[0.85, 1.0, 1.15, 1.35].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              className={`tool-tgl${Math.abs(voiceSpeed - preset) < 0.01 ? ' on' : ''}`}
                              onClick={() => setVoiceSpeed(preset)}
                            >
                              {preset}x
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="m10" style={{ color: 'var(--muted)', lineHeight: 1.55 }}>
                        {tr(
                          '语音识别与合成用量会自动计入首页「Token 用量」面板的「语音」统计项。',
                          'ASR and TTS usage is tracked automatically under Voice in the Token Usage widget.'
                        )}
                      </div>
                      <div>
                        <HudButton type="submit" variant="primary" size="md" icon="save" disabled={saving}>
                          {saving ? tr('保存中…', 'Saving…') : tr('保存语音配置', 'Save Voice Settings')}
                        </HudButton>
                      </div>
                    </div>
                  )}

                  {modelTab === 'vision' && (
                    <div className="settings-stack" style={{ gap: 12, maxWidth: 480 }}>
                      <div className="form-row">
                        <label>{tr('视觉模型预设', 'Vision Model Preset')}</label>
                        <HudSelect value={visionPreset} onChange={pickVisionPreset} options={visionPresets} />
                      </div>
                      {visionPreset !== 'inherit' && (
                        <>
                          <div className="form-row">
                            <label>{tr('视觉模型 ID', 'Vision Model ID')}</label>
                            <input
                              value={visionModel}
                              onChange={(e) => setVisionModel(e.target.value)}
                              placeholder={tr('如 gpt-4o-mini / qwen-vl-max / glm-4v-flash', 'e.g. gpt-4o-mini / qwen-vl-max / glm-4v-flash')}
                            />
                          </div>
                          <div className="form-row">
                            <label>{tr('视觉接口 Base URL（留空复用主模型接口）', 'Vision Base URL (blank reuses primary)')}</label>
                            <input
                              value={visionBaseUrl}
                              onChange={(e) => setVisionBaseUrl(e.target.value)}
                              placeholder="https://api.openai.com/v1"
                            />
                          </div>
                          <div className="form-row">
                            <label>{tr('视觉 API Key', 'Vision API Key')}（{settings.hasVisionKey ? tr('已配置', 'Configured') : tr('留空复用主模型密钥', 'blank reuses primary key')}）</label>
                            <input
                              type="password"
                              value={visionApiKey}
                              onChange={(e) => setVisionApiKey(e.target.value)}
                              placeholder={tr('sk-...（留空保持当前值）', 'sk-... (leave blank to keep current)')}
                            />
                          </div>
                        </>
                      )}
                      <div className="m10" style={{ color: 'var(--muted)', lineHeight: 1.55 }}>
                        {tr(
                          '在首页输入框支持点击上传、拖拽或 `Cmd+V` 粘贴截图识图；选择「复用主模型」时将使用当前文本模型处理图片。',
                          'Upload, drag-and-drop, or paste screenshots with Cmd+V in the Overview input. Choose Reuse Primary Model to handle images with your current text model.'
                        )}
                      </div>
                      <div>
                        <HudButton type="submit" variant="primary" size="md" icon="save" disabled={saving}>
                          {saving ? tr('保存中…', 'Saving…') : tr('保存视觉配置', 'Save Vision Settings')}
                        </HudButton>
                      </div>
                    </div>
                  )}
                </form>
              )}

              {tab === 'approvals' && (
                <>
                  <div className="settings-section">
                    <div className="settings-section-hd">
                      <span className="settings-section-title">{tr('执行权限模式', 'Execution Permission Mode')}</span>
                    </div>
                    <div className="exec-mode-bar">
                      {executionModes.map((mode) => (
                        <button
                          key={mode.value}
                          type="button"
                          className={`exec-mode-btn${mode.danger ? ' danger' : ''}${execMode === mode.value ? ' on' : ''}`}
                          onClick={() => actions.updateSettings({ executionMode: mode.value })}
                        >
                          <AppIcon name={mode.icon} size={15} style={{ flex: 'none' }} />
                          <div>
                            <b>{mode.drawerLabel}</b>
                            <span>{mode.desc}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-section" style={{ opacity: execMode === 'guarded' ? 1 : 0.52 }}>
                    <div className="settings-section-hd">
                      <span className="settings-section-title">{tr('细粒度自动放行规则', 'Auto-Approval Rules')}</span>
                      <span className="m9" style={{ color: 'var(--muted)' }}>
                        {execMode === 'guarded'
                          ? tr('按工具类型匹配', 'Matched by rule type')
                          : tr('仅在「自动审批」模式下生效', 'Active in Guarded Auto mode only')}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {(settings.autoRules || []).map((r, i) => {
                        const meta = getAutoRuleMeta(r, tr)
                        return (
                          <div key={meta.type || i} className="ap-rule-row">
                            <span className="ap-rule-label">
                              <AppIcon name={meta.icon} size={13} style={{ color: 'var(--signal-dim)', flex: 'none' }} />
                              <span className="ell">{meta.label}</span>
                            </span>
                            <button type="button" className={`tgl ${r.mode}`} onClick={() => toggleRule(i)}>
                              {r.mode === 'auto' ? tr('自动放行', 'Auto') : tr('需我审批', 'Ask')}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="settings-section">
                    <div className="settings-section-hd">
                      <span className="settings-section-title">
                        {tr(
                          `审批队列（${pendingApprovals.length} 待处理 / 共 ${approvals.length} 条）`,
                          `Approval Queue (${pendingApprovals.length} pending / ${approvals.length} total)`
                        )}
                      </span>
                    </div>
                    {!approvals.length ? (
                      <div className="empty-sm">{tr('暂无审批记录', 'No approval records')}</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {approvals.slice(0, 12).map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            className={`ap-item${currentApproval?.id === a.id ? ' sel' : ''}`}
                            onClick={() => setSelectedApprovalId(a.id)}
                          >
                            <div className="ap-item-top">
                              <span className={`tag ${a.risk === 'HIGH' ? 'alert-t' : a.risk === 'MEDIUM' ? 'warn-t' : 'ok-t'}`}>
                                {formatRiskLabel(a.risk, locale)}
                              </span>
                              <span className="tag">{getApprovalTypeLabel(a.type, tr)}</span>
                              <span className="m9" style={{ color: 'var(--second)' }}>{getProfileLabel(a.agent_id, profiles, locale)}</span>
                              <span
                                className={`st ${a.status === 'pending' ? 'needs' : a.status === 'approved' ? 'working' : 'stuck'}`}
                                style={{ marginLeft: 'auto' }}
                              >
                                {a.status === 'pending' ? tr('待授权', 'Pending') : a.status === 'approved' ? tr('已批准', 'Approved') : tr('已拒绝', 'Denied')}
                              </span>
                            </div>
                            <div className="ap-item-title ell">{a.title}</div>
                            <div className="ap-item-sub ell">{a.sub}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {currentApproval && (
                    <div className="ap-detail-card">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className={`tag ${currentApproval.risk === 'HIGH' ? 'alert-t' : currentApproval.risk === 'MEDIUM' ? 'warn-t' : 'ok-t'}`}>
                          {formatRiskLabel(currentApproval.risk, locale)}
                        </span>
                        <span className="tag">{getApprovalTypeLabel(currentApproval.type, tr)}</span>
                        <b style={{ font: '500 13px var(--saira)', color: 'var(--signal-hi)' }}>{currentApproval.title}</b>
                      </div>
                      <p style={{ margin: 0, fontSize: 11.5, color: 'var(--second)', lineHeight: 1.5 }}>{currentApproval.why}</p>
                      <pre className="code" style={{ maxHeight: 170, overflow: 'auto', fontSize: 10.5 }}>
                        {JSON.stringify(currentApproval.body, null, 2)}
                      </pre>
                      {currentApproval.status === 'pending' && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <HudButton variant="primary" size="sm" icon="check" onClick={() => actions.decideApproval(currentApproval.id, true, false)}>
                            {tr('批准执行', 'Approve')}
                          </HudButton>
                          <HudButton size="sm" onClick={() => actions.decideApproval(currentApproval.id, true, true)}>
                            {tr('批准并自动放行', 'Approve & Always Allow')}
                          </HudButton>
                          <HudButton variant="danger" size="sm" icon="close" onClick={() => actions.decideApproval(currentApproval.id, false, false)}>
                            {tr('拒绝', 'Deny')}
                          </HudButton>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {tab === 'about' && (
                <>
                  <div
                    className="settings-section"
                    style={{
                      padding: '14px 16px',
                      border: availableUpdate ? '1px solid var(--alert)' : '1px solid var(--grid)',
                      borderRadius: 6,
                      background: availableUpdate
                        ? 'color-mix(in srgb, var(--alert) 10%, rgba(10, 20, 32, 0.7))'
                        : 'rgba(10, 20, 32, 0.55)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <b style={{ color: 'var(--signal-hi)', fontSize: 14 }}>{tr('KMOS 全息 AI 桌面指挥舱', 'KMOS Holographic AI Desktop Deck')}</b>
                        <div className="m10" style={{ color: 'var(--muted)' }}>
                          {tr('当前版本', 'Version')} v{appVersion || '0.1.0'} · {tr('官网', 'Website')}{' '}
                          <a href={WEBSITE_URL} target="_blank" rel="noopener noreferrer" className="lnk">
                            kmos.kkobj.xyz
                          </a>
                        </div>
                      </div>
                      <HudButton
                        icon="refresh"
                        size="sm"
                        disabled={updateChecking || updateInstalling}
                        onClick={handleCheckUpdate}
                      >
                        {updateChecking ? tr('检查中…', 'Checking…') : tr('检查更新', 'Check Updates')}
                      </HudButton>
                    </div>

                    {updateMessage && (
                      <div className="m10" style={{ color: availableUpdate ? 'var(--signal-hi)' : '#4ade80' }}>
                        {updateMessage}
                      </div>
                    )}

                    {updateError && (
                      <div className="m10" style={{ color: '#f87171', lineHeight: 1.5 }}>
                        {updateError}
                      </div>
                    )}

                    {availableUpdate && (
                      <div className="settings-section" style={{ gap: 6, paddingTop: 4 }}>
                        {!updateReadyToRestart && availableUpdate.body && (
                          <div className="m10" style={{ color: 'var(--text)', whiteSpace: 'pre-wrap' }}>
                            {availableUpdate.body}
                          </div>
                        )}
                        {(updateInstalling || updateReadyToRestart) && (
                          <div className="settings-section" style={{ gap: 4 }}>
                            <div className="update-progress-track">
                              <div
                                className={`update-progress-fill${(updatePhase === 'downloading' && updateTotal === 0) || updatePhase === 'installing' ? ' indeterminate' : ''}${updatePhase === 'ready' ? ' done' : ''}`}
                                style={{
                                  width:
                                    updatePhase === 'ready' || updatePhase === 'installing'
                                      ? '100%'
                                      : updateTotal > 0
                                        ? `${Math.max(2, updateProgress)}%`
                                        : undefined,
                                }}
                              />
                            </div>
                            <div className="m9" style={{ color: updatePhase === 'ready' ? '#4ade80' : 'var(--muted)' }}>
                              {updatePhase === 'ready'
                                ? tr('下载与安装完成 (100%)', 'Downloaded & installed (100%)')
                                : updatePhase === 'installing'
                                  ? tr('下载完成，正在安装更新…', 'Download complete, installing update…')
                                  : updateTotal > 0
                                    ? `${tr('正在下载更新', 'Downloading update')} ${updateProgress}% (${formatBytes(updateDownloaded)} / ${formatBytes(updateTotal)})`
                                    : updateDownloaded > 0
                                      ? `${tr('正在下载更新…', 'Downloading update…')} (${formatBytes(updateDownloaded)})`
                                      : tr('正在下载更新…', 'Downloading update…')}
                            </div>
                          </div>
                        )}
                        {!updateReadyToRestart && (
                          <div>
                            <HudButton
                              variant="primary"
                              size="sm"
                              icon="save"
                              disabled={updateInstalling}
                              onClick={handleInstallUpdate}
                            >
                              {updateInstalling
                                ? tr('下载安装中…', 'Downloading & Installing…')
                                : tr('立即下载更新', 'Download & Install Update')}
                            </HudButton>
                          </div>
                        )}
                      </div>
                    )}

                    {updateReadyToRestart && (
                      <div>
                        <HudButton variant="primary" size="sm" icon="refresh" onClick={handleRestartNow}>
                          {tr('立即重启应用', 'Restart Now')}
                        </HudButton>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', paddingTop: 2 }}>
                      <a href={WEBSITE_URL} target="_blank" rel="noopener noreferrer" className="lnk m10">
                        {tr('访问官网', 'Website')}
                      </a>
                      <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer" className="lnk m10">
                        GitHub Releases
                      </a>
                    </div>
                  </div>

                  <div className="settings-section">
                    <div className="settings-section-hd">
                      <span className="settings-section-title">{tr('远程公告', 'Announcements')}</span>
                      <button type="button" className="lnk m10" onClick={handleToggleHistory}>
                        {historyOpen ? tr('收起历史公告', 'Hide History') : tr('查看历史公告', 'View History')}
                      </button>
                    </div>
                    {historyOpen && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {historyLoading ? (
                          <div className="empty-sm">{tr('正在加载公告…', 'Loading announcements…')}</div>
                        ) : !historyItems || historyItems.length === 0 ? (
                          <div className="empty-sm">{tr('暂无历史公告', 'No announcements yet')}</div>
                        ) : (
                          historyItems.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                padding: '8px 11px',
                                border: '1px solid var(--grid)',
                                borderRadius: 6,
                                background: 'rgba(10, 20, 32, 0.35)',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                                <span style={{ color: 'var(--signal-hi)', fontWeight: 500, fontSize: 11.5 }}>
                                  {item.badge ? `[${item.badge}] ` : ''}
                                  {item.title || item.id}
                                </span>
                                {item.date && <span className="m9" style={{ color: 'var(--muted)' }}>{item.date}</span>}
                              </div>
                              <div className="m10" style={{ color: 'var(--second)', lineHeight: 1.5 }}>{item.content}</div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {CHANGELOG.length > 0 && (
                    <div className="settings-section">
                      <span className="settings-section-title">{tr('版本更新日志', 'Changelog')}</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {CHANGELOG.map((entry, idx) => (
                          <div
                            key={entry.version}
                            style={{
                              padding: '10px 12px',
                              border: '1px solid var(--grid)',
                              borderRadius: 6,
                              background: 'rgba(10, 20, 32, 0.35)',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <span style={{ color: 'var(--signal-hi)', fontWeight: 600 }}>
                                v{entry.version}
                                {idx === 0 && (
                                  <span className="tag ok-t" style={{ marginLeft: 6 }}>{tr('最新', 'Latest')}</span>
                                )}
                              </span>
                              <span className="m9" style={{ color: 'var(--muted)' }}>{entry.date}</span>
                            </div>
                            <div className="m10" style={{ color: 'var(--text)', marginBottom: 4 }}>{entry.summary}</div>
                            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: 'var(--second)' }}>
                              {entry.items.map((item, i) => (
                                <li key={i} style={{ marginBottom: 2 }}>
                                  <b style={{ color: 'var(--signal-hi)', marginRight: 4 }}>
                                    [{getChangelogLabel(item.type, locale)}]
                                  </b>
                                  {item.text}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="settings-section" style={{ fontSize: 12, lineHeight: 1.65, color: 'var(--second)' }}>
                    <p style={{ margin: 0 }}>
                      {tr(
                        '基于 Tauri 2 + React 19 + Three.js + Bun + Pi SDK 构建的轻量化、低能耗桌面工作台。',
                        'A lightweight, low-power desktop workbench built with Tauri 2, React 19, Three.js, Bun, and the Pi SDK.'
                      )}
                    </p>
                    <p style={{ margin: 0 }}><b>{tr('开源致谢（MIT License）：', 'Open Source Credits (MIT License):')}</b></p>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      <li><code>@earendil-works/pi-coding-agent</code> — {tr('极简可扩展智能体内核', 'Minimal extensible agent core')}</li>
                      <li><code>@remixicon/react</code> / <code>Hono</code> / <code>Tauri</code> / <code>Three.js</code></li>
                      <li>{tr('全部第三方开源组件 MIT 许可声明均随安装包完整保留。', 'All third-party MIT license notices are bundled with the installer.')}</li>
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  )
}
