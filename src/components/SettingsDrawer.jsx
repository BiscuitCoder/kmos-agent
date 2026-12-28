import React, { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import {
  LLM_PROVIDER_PRESETS,
  buildModelOptions,
  detectProviderPreset,
  isLocalProviderUrl,
} from '../lib/llmProviders'
import { AppIcon } from './ui/AppIcon'
import { HudSelect } from './ui/HudSelect'
import { HudButton } from './ui/HudButton'
import { formatRiskLabel, getProfileLabel } from '../lib/formatters'

const VOICE_OPTIONS = [
  { value: 'male-qn-jingying', label: '沉稳管家（精英男声）', icon: 'volumeOn' },
  { value: 'male-qn-badao', label: '低沉战术（磁性男声）', icon: 'volumeOn' },
  { value: 'female-shaonv', label: '清澈助理（自然女声）', icon: 'volumeOn' },
  { value: 'female-yujie', label: '干练总监（成熟女声）', icon: 'volumeOn' },
]

const VISION_PROVIDER_PRESETS = [
  { value: 'inherit', label: '复用主模型（默认）', baseUrl: '', model: '', icon: 'spark' },
  { value: 'openai', label: 'OpenAI · gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', icon: 'image' },
  { value: 'dashscope', label: '阿里云百炼 · qwen-vl-max', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max', icon: 'image' },
  { value: 'zhipu', label: '智谱 · glm-4v-flash', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-flash', icon: 'image' },
  { value: 'siliconflow', label: '硅基流动 · Qwen2.5-VL-72B', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-VL-72B-Instruct', icon: 'image' },
  { value: 'openrouter', label: 'OpenRouter · gemini-2.5-flash', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash', icon: 'image' },
  { value: 'custom', label: '自定义视觉接口', baseUrl: '', model: '', icon: 'settings' },
]

function detectVisionPreset(baseUrl, model) {
  if (!model && !baseUrl) return 'inherit'
  const found = VISION_PROVIDER_PRESETS.find((p) => p.baseUrl && baseUrl && baseUrl.startsWith(p.baseUrl))
  return found ? found.value : 'custom'
}

export function SettingsDrawer({ settings, approvals = [], profiles = [], initialTab = 'api', actions, onClose }) {
  const [tab, setTab] = useState(initialTab || 'api')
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
  const [assistantName, setAssistantName] = useState(settings.assistantName || 'AEGIS')
  const [userTitle, setUserTitle] = useState(settings.userTitle || '指挥官')
  const [dailyBudgetUsd, setDailyBudgetUsd] = useState(settings.dailyBudgetUsd || 5)

  const pendingApprovals = approvals.filter((a) => a.status === 'pending')
  const [selectedApprovalId, setSelectedApprovalId] = useState(pendingApprovals[0]?.id || approvals[0]?.id)
  const currentApproval = approvals.find((a) => a.id === selectedApprovalId) || pendingApprovals[0] || approvals[0]

  const [notice, setNotice] = useState('')
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)

  const flash = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3200)
  }

  const modelOptions = buildModelOptions(fetchedModels, deepseekModel, providerPreset)

  const pickProvider = (val) => {
    setProviderPreset(val)
    if (val === 'custom') return
    const preset = LLM_PROVIDER_PRESETS.find((p) => p.value === val)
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
    const preset = VISION_PROVIDER_PRESETS.find((p) => p.value === val)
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
      flash(res.message || `已获取 ${list.length} 个可用模型`)
    } catch (e) {
      flash(e.message || '获取模型列表失败')
    } finally {
      setLoadingModels(false)
    }
  }

  const saveConfig = async (e) => {
    e?.preventDefault()
    setSaving(true)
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
        dailyBudgetUsd: Number(dailyBudgetUsd) || 5,
        ...(deepseekApiKey.trim() ? { deepseekApiKey: deepseekApiKey.trim() } : {}),
        ...(visionApiKey.trim() ? { visionApiKey: visionApiKey.trim() } : {}),
        ...(minimaxApiKey.trim() ? { minimaxApiKey: minimaxApiKey.trim() } : {}),
      })
      setDeepseekApiKey('')
      setVisionApiKey('')
      setMinimaxApiKey('')
      flash('配置已保存并实时生效')
    } catch (err) {
      flash(`保存失败：${err?.message || '请检查后端服务是否在线'}`)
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
      flash(res.message || '连接成功')
    } catch (e) {
      flash(e.message || '连接失败')
    } finally {
      setTesting(false)
    }
  }

  const toggleRule = async (idx) => {
    const next = (settings.autoRules || []).map((r, i) =>
      i === idx ? { ...r, mode: r.mode === 'auto' ? 'ask' : 'auto' } : r
    )
    await actions.updateSettings({ autoRules: next })
  }

  const execMode = settings.executionMode || 'guarded'
  const isStrict = execMode === 'strict'
  const isFullAuto = execMode === 'full_auto'

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hd">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AppIcon name="settings" size={15} style={{ color: 'var(--signal)' }} />
            <h3>指挥舱设置</h3>
          </div>
          <button type="button" className="icon-x" onClick={onClose} aria-label="关闭">
            <AppIcon name="close" size={16} />
          </button>
        </div>

        <div className="drawer-tabs">
          {[
            ['api', '模型配置', 'key'],
            ['approvals', '审批与安全', 'approval'],
            ['about', '关于与许可', 'info'],
          ].map(([id, label, icon]) => (
            <button key={id} type="button" className={`dtab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>
              <AppIcon name={icon} size={12} />
              <span>{label}</span>
              {id === 'approvals' && pendingApprovals.length > 0 && (
                <b className="nv-n" style={{ position: 'static', marginLeft: 3 }}>{pendingApprovals.length}</b>
              )}
            </button>
          ))}
        </div>

        {notice && <div className="notice-bar" style={{ flex: 'none' }}>{notice}</div>}

        <div className="scroll-y col" style={{ gap: 11, flex: 1, paddingRight: 2 }}>
          {tab === 'api' && (
            <form className="col" style={{ gap: 12, flex: 1 }} onSubmit={saveConfig}>
              <div className="sub-tabs" role="tablist" aria-label="模型类型切换">
                {[
                  ['text', '文本模型'],
                  ['voice', '语音模型'],
                  ['vision', '视觉模型'],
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
                <div className="col" style={{ gap: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="form-row">
                      <label>主控名称</label>
                      <input value={assistantName} onChange={(e) => setAssistantName(e.target.value)} />
                    </div>
                    <div className="form-row">
                      <label>用户称呼</label>
                      <input value={userTitle} onChange={(e) => setUserTitle(e.target.value)} />
                    </div>
                  </div>
                  <div className="form-row">
                    <label>模型供应商</label>
                    <HudSelect value={providerPreset} onChange={pickProvider} options={LLM_PROVIDER_PRESETS} />
                  </div>
                  <div className="form-row">
                    <label>
                      模型 API Key（{settings.hasDeepseekKey ? '已配置' : isLocalProviderUrl(deepseekBaseUrl) ? '本地免 Key 可选' : '未配置 · 必填'}）
                    </label>
                    <input
                      type="password"
                      value={deepseekApiKey}
                      onChange={(e) => setDeepseekApiKey(e.target.value)}
                      placeholder="sk-...（留空保持当前值）"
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
                        默认模型{fetchedModels.length > 0 ? `（已拉取 ${fetchedModels.length} 个）` : ''}
                      </label>
                      <button type="button" className="lnk" onClick={() => setManualModel((v) => !v)}>
                        {manualModel ? '切换下拉选择' : '手动输入 ID'}
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {manualModel ? (
                          <input
                            style={{ width: '100%' }}
                            value={deepseekModel}
                            onChange={(e) => setDeepseekModel(e.target.value)}
                            placeholder="输入模型 ID，如 gpt-4o / deepseek-chat"
                          />
                        ) : (
                          <HudSelect
                            searchable
                            value={deepseekModel}
                            onChange={setDeepseekModel}
                            options={modelOptions}
                            placeholder="请拉取或选择模型"
                          />
                        )}
                      </div>
                      <HudButton
                        icon="refresh"
                        disabled={loadingModels || (!settings.hasDeepseekKey && !deepseekApiKey.trim() && !isLocalProviderUrl(deepseekBaseUrl))}
                        onClick={handleFetchModels}
                        style={{ height: 32, flex: 'none' }}
                      >
                        {loadingModels ? '拉取中…' : '拉取模型'}
                      </HudButton>
                    </div>
                  </div>
                  <div className="form-row">
                    <label>每日预算预警上限（USD）</label>
                    <input type="number" step="0.5" value={dailyBudgetUsd} onChange={(e) => setDailyBudgetUsd(e.target.value)} />
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <HudButton icon="refresh" disabled={testing} onClick={handleTest}>
                      {testing ? '测试中…' : '测试连通性'}
                    </HudButton>
                    <HudButton type="submit" variant="primary" size="md" icon="save" disabled={saving} style={{ flex: 1 }}>
                      {saving ? '保存中…' : '保存配置'}
                    </HudButton>
                  </div>
                </div>
              )}

              {modelTab === 'voice' && (
                <div className="col" style={{ gap: 11 }}>
                  <div className="form-row">
                    <label>MiniMax 语音 API Key（{settings.hasMinimaxKey ? '已配置' : '未配置'}）</label>
                    <input
                      type="password"
                      value={minimaxApiKey}
                      onChange={(e) => setMinimaxApiKey(e.target.value)}
                      placeholder="用于语音识别（ASR）与合成（TTS）"
                    />
                  </div>
                  <div className="form-row">
                    <label>默认语音音色</label>
                    <HudSelect value={voiceId} onChange={setVoiceId} options={VOICE_OPTIONS} />
                  </div>
                  <div className="m10" style={{ color: 'var(--muted)', lineHeight: 1.55 }}>
                    语音识别与合成用量会自动计入首页「Token 用量」面板的「语音」统计项。
                  </div>
                  <HudButton type="submit" variant="primary" size="md" icon="save" disabled={saving}>
                    {saving ? '保存中…' : '保存语音配置'}
                  </HudButton>
                </div>
              )}

              {modelTab === 'vision' && (
                <div className="col" style={{ gap: 11 }}>
                  <div className="form-row">
                    <label>视觉模型预设</label>
                    <HudSelect value={visionPreset} onChange={pickVisionPreset} options={VISION_PROVIDER_PRESETS} />
                  </div>
                  {visionPreset !== 'inherit' && (
                    <>
                      <div className="form-row">
                        <label>视觉模型 ID</label>
                        <input
                          value={visionModel}
                          onChange={(e) => setVisionModel(e.target.value)}
                          placeholder="如 gpt-4o-mini / qwen-vl-max / glm-4v-flash"
                        />
                      </div>
                      <div className="form-row">
                        <label>视觉接口 Base URL（留空复用主模型接口）</label>
                        <input
                          value={visionBaseUrl}
                          onChange={(e) => setVisionBaseUrl(e.target.value)}
                          placeholder="如 https://api.openai.com/v1"
                        />
                      </div>
                      <div className="form-row">
                        <label>视觉 API Key（{settings.hasVisionKey ? '已配置' : '留空复用主模型密钥'}）</label>
                        <input
                          type="password"
                          value={visionApiKey}
                          onChange={(e) => setVisionApiKey(e.target.value)}
                          placeholder="sk-...（留空保持当前值）"
                        />
                      </div>
                    </>
                  )}
                  <div className="m10" style={{ color: 'var(--muted)', lineHeight: 1.55 }}>
                    在首页输入框支持点击上传、拖拽或 `Cmd+V` 粘贴截图识图；选择「复用主模型」时将使用当前文本模型处理图片。
                  </div>
                  <HudButton type="submit" variant="primary" size="md" icon="save" disabled={saving}>
                    {saving ? '保存中…' : '保存视觉配置'}
                  </HudButton>
                </div>
              )}
            </form>
          )}

          {tab === 'approvals' && (
            <div className="col" style={{ gap: 12 }}>
              <div className="col" style={{ gap: 6 }}>
                <span className="lbl">执行权限模式</span>
                <div className="col" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className={`exec-mode-btn${isStrict ? ' on' : ''}`}
                    onClick={() => actions.updateSettings({ executionMode: 'strict' })}
                  >
                    <AppIcon name="approval" size={14} />
                    <div>
                      <b>严格审批</b>
                      <span>包括只读、写入与命令在内的全部操作均需确认</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className={`exec-mode-btn${execMode === 'guarded' ? ' on' : ''}`}
                    onClick={() => actions.updateSettings({ executionMode: 'guarded' })}
                  >
                    <AppIcon name="spark" size={14} />
                    <div>
                      <b>自动审批</b>
                      <span>安全项自动放行，敏感操作按下方规则确认</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className={`exec-mode-btn danger${isFullAuto ? ' on' : ''}`}
                    onClick={() => actions.updateSettings({ executionMode: 'full_auto' })}
                  >
                    <AppIcon name="unlock" size={14} />
                    <div>
                      <b>完全放开</b>
                      <span>跳过所有审批弹窗，直接自动执行已授权工具</span>
                    </div>
                  </button>
                </div>
              </div>

              <div className="col" style={{ gap: 4, opacity: execMode === 'guarded' ? 1 : 0.52 }}>
                <span className="lbl">细粒度自动放行规则</span>
                <div className="col" style={{ gap: 2 }}>
                  {(settings.autoRules || []).map((r, i) => (
                    <div key={i} className="ap-rule-row">
                      <span className="ell" style={{ fontSize: 11.5, color: 'var(--text)' }}>{r.rule}</span>
                      <button type="button" className={`tgl ${r.mode}`} onClick={() => toggleRule(i)}>
                        {r.mode === 'auto' ? '自动放行' : '需我审批'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="col" style={{ gap: 6 }}>
                <span className="lbl">审批队列（{pendingApprovals.length} 待处理 / 共 {approvals.length} 条）</span>
                {!approvals.length ? (
                  <div className="empty-sm">暂无审批记录</div>
                ) : (
                  <div className="col" style={{ gap: 5 }}>
                    {approvals.slice(0, 12).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className={`ap-item${currentApproval?.id === a.id ? ' sel' : ''}`}
                        onClick={() => setSelectedApprovalId(a.id)}
                      >
                        <div className="ap-item-top">
                          <span className={`tag ${a.risk === 'HIGH' ? 'alert-t' : a.risk === 'MEDIUM' ? 'warn-t' : 'ok-t'}`}>
                            {formatRiskLabel(a.risk)}
                          </span>
                          <span className="m9" style={{ color: 'var(--second)' }}>{getProfileLabel(a.agent_id, profiles)}</span>
                          <span
                            className={`st ${a.status === 'pending' ? 'needs' : a.status === 'approved' ? 'working' : 'stuck'}`}
                            style={{ marginLeft: 'auto' }}
                          >
                            {a.status === 'pending' ? '待授权' : a.status === 'approved' ? '已批准' : '已拒绝'}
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
                <div className="col" style={{ gap: 8, paddingTop: 8, borderTop: '1px solid var(--grid)' }}>
                  <b style={{ font: '500 12.5px var(--saira)', color: 'var(--signal-hi)' }}>{currentApproval.title}</b>
                  <p style={{ margin: 0, fontSize: 11, color: 'var(--second)', lineHeight: 1.5 }}>{currentApproval.why}</p>
                  <pre className="code" style={{ maxHeight: 150, overflow: 'auto', fontSize: 10.5 }}>
                    {JSON.stringify(currentApproval.body, null, 2)}
                  </pre>
                  {currentApproval.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <HudButton variant="primary" size="sm" icon="check" onClick={() => actions.decideApproval(currentApproval.id, true, false)}>
                        批准执行
                      </HudButton>
                      <HudButton size="sm" onClick={() => actions.decideApproval(currentApproval.id, true, true)}>
                        批准并自动放行
                      </HudButton>
                      <HudButton variant="danger" size="sm" icon="close" onClick={() => actions.decideApproval(currentApproval.id, false, false)}>
                        拒绝
                      </HudButton>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'about' && (
            <div className="col" style={{ gap: 10, fontSize: 12, lineHeight: 1.7, color: 'var(--second)' }}>
              <p style={{ margin: 0 }}><b style={{ color: 'var(--signal-hi)' }}>A.E.G.I.S. 全息 AI 桌面指挥舱 v0.2.0</b></p>
              <p style={{ margin: 0 }}>基于 <b>Tauri 2 + React 19 + Three.js + Bun + Pi SDK</b> 构建的轻量化、低能耗桌面工作台。</p>
              <p style={{ margin: 0 }}><b>开源致谢（MIT License）：</b></p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li><code>@earendil-works/pi-coding-agent</code> — 极简可扩展智能体内核</li>
                <li><code>@remixicon/react</code> / <code>Hono</code> / <code>Tauri</code> / <code>Three.js</code></li>
                <li>全部第三方开源组件 MIT 许可声明均随安装包完整保留。</li>
              </ul>
              <HudButton icon="refresh" onClick={() => actions.updateSettings({ onboarded: false })}>
                重新打开初始化向导
              </HudButton>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
