import React, { useState } from 'react'
import { applySkin, getAllSkins, getSkinDisplay } from '../skins/registry'
import { apiFetch } from '../lib/api'
import {
  buildModelOptions,
  detectProviderPreset,
  getLlmProviderPresets,
  isLocalProviderUrl,
} from '../lib/llmProviders'
import { HudSelect } from './ui/HudSelect'
import { HudButton } from './ui/HudButton'
import { toast } from '../lib/toast'
import { useI18n } from '../lib/i18n'

export function OnboardingModal({ settings, onComplete }) {
  const { language, locale, setLanguage, tr } = useI18n()
  const [step, setStep] = useState(1)
  const [assistantName, setAssistantName] = useState(settings.assistantName || 'KMOS')
  const [userTitle, setUserTitle] = useState(settings.userTitle || tr('指挥官', 'Commander'))
  const [activeSkin, setActiveSkin] = useState(settings.activeSkin || 'arc-cyan')
  const [deepseekBaseUrl, setDeepseekBaseUrl] = useState(settings.deepseekBaseUrl || 'https://api.deepseek.com')
  const [providerPreset, setProviderPreset] = useState(() =>
    detectProviderPreset(settings.deepseekBaseUrl || 'https://api.deepseek.com')
  )
  const [deepseekModel, setDeepseekModel] = useState(settings.deepseekModel || 'deepseek-chat')
  const [fetchedModels, setFetchedModels] = useState(() =>
    Array.isArray(settings.availableModels) ? settings.availableModels : []
  )
  const [manualModel, setManualModel] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [deepseekApiKey, setDeepseekApiKey] = useState('')
  const [minimaxApiKey, setMinimaxApiKey] = useState('')
  const [testing, setTesting] = useState(false)

  const skins = getAllSkins().map((s) => getSkinDisplay(s, locale))
  const providerPresets = getLlmProviderPresets(locale)
  const modelOptions = buildModelOptions(fetchedModels, deepseekModel, providerPreset, { locale })

  const pickSkin = (skin) => {
    setActiveSkin(skin.id)
    applySkin(skin, true)
  }

  const pickProvider = (val) => {
    setProviderPreset(val)
    if (val === 'custom') return
    const preset = providerPresets.find((p) => p.value === val)
    if (preset?.baseUrl) setDeepseekBaseUrl(preset.baseUrl)
    if (preset?.defaultModel) setDeepseekModel(preset.defaultModel)
    setFetchedModels([])
    setManualModel(false)
  }

  const fetchModels = async () => {
    setLoadingModels(true)
    try {
      const res = await apiFetch('/api/settings/models', {
        method: 'POST',
        body: JSON.stringify({
          apiKey: deepseekApiKey.trim() || undefined,
          baseUrl: deepseekBaseUrl.trim(),
          persist: false,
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

  const testConn = async () => {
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

  const finish = async () => {
    await onComplete({
      assistantName: assistantName.trim() || 'KMOS',
      brandName: assistantName.trim() || 'KMOS',
      userTitle: userTitle.trim() || tr('指挥官', 'Commander'),
      language,
      activeSkin,
      deepseekBaseUrl: deepseekBaseUrl.trim(),
      deepseekModel: deepseekModel.trim() || 'deepseek-chat',
      availableModels: fetchedModels,
      ...(deepseekApiKey.trim() ? { deepseekApiKey: deepseekApiKey.trim() } : {}),
      ...(minimaxApiKey.trim() ? { minimaxApiKey: minimaxApiKey.trim() } : {}),
      onboarded: true,
    })
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card wide">
        <div className="modal-hd">
          <div>
            <h3>{tr('KMOS 初始化配置', 'KMOS Setup Wizard')}</h3>
            <span className="m9">{tr(`步骤 ${step} / 2 · 基于 Pi SDK 多智能体内核`, `Step ${step} / 2 · Powered by Pi SDK`)}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="sub-tabs" role="radiogroup" aria-label={tr('界面语言', 'Interface Language')} style={{ display: 'inline-flex', width: 'auto' }}>
              {[
                ['system', tr('系统', 'Auto')],
                ['zh', '中'],
                ['en', 'EN'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={language === id}
                  className={`sub-tab${language === id ? ' on' : ''}`}
                  style={{ padding: '2px 7px', fontSize: 10 }}
                  onClick={() => setLanguage(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="lnk" onClick={finish}>
              {tr('稍后在设置中填写', 'Configure later')}
            </button>
          </div>
        </div>

        {step === 1 && (
          <div className="col" style={{ gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-row">
                <label>{tr('主控管家名称', 'Assistant Name')}</label>
                <input value={assistantName} onChange={(e) => setAssistantName(e.target.value)} placeholder="KMOS" />
              </div>
              <div className="form-row">
                <label>{tr('用户称呼', 'Your Title')}</label>
                <input value={userTitle} onChange={(e) => setUserTitle(e.target.value)} placeholder={tr('指挥官', 'Commander')} />
              </div>
            </div>
            <div className="form-row">
              <label>{tr('选择初始全息皮肤（可随时热切换）', 'Choose Initial Hologram Skin (hot-swappable anytime)')}</label>
              <div className="skin-grid">
                {skins.map((skin) => (
                  <button
                    key={skin.id}
                    type="button"
                    className={`skin-card${activeSkin === skin.id ? ' on' : ''}`}
                    onClick={() => pickSkin(skin)}
                  >
                    <span className="skin-swatch" style={{ background: skin.palette.signal }} />
                    <b>{skin.name}</b>
                    <span>{skin.tagline}</span>
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <HudButton variant="primary" size="md" onClick={() => setStep(2)}>
                {tr('下一步：配置 API 密钥 →', 'Next: API Keys →')}
              </HudButton>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="col" style={{ gap: 11 }}>
            <p className="m10" style={{ color: 'var(--second)', lineHeight: 1.55, margin: 0 }}>
              {tr(
                '本工作台全部对话与多智能体调度均通过 Pi SDK 驱动主流大语言模型（支持 DeepSeek、OpenAI、OpenRouter、Kimi、通义千问、硅基流动、Ollama 及任意 OpenAI 兼容接口）。填入 API Key 后可一键拉取可用模型列表。',
                'All chat and multi-agent orchestration run through the Pi SDK with major LLMs (DeepSeek, OpenAI, OpenRouter, Kimi, Qwen, SiliconFlow, Ollama, and any OpenAI-compatible API). Enter your API key to fetch available models.'
              )}
            </p>
            <div className="form-row">
              <label>{tr('模型服务商', 'Model Provider')}</label>
              <HudSelect value={providerPreset} onChange={pickProvider} options={providerPresets} />
            </div>
            <div className="form-row">
              <label>API Base URL</label>
              <input
                value={deepseekBaseUrl}
                onChange={(e) => {
                  setDeepseekBaseUrl(e.target.value)
                  setProviderPreset(detectProviderPreset(e.target.value))
                }}
              />
            </div>
            <div className="form-row">
              <label>
                {tr('大语言模型 API Key', 'LLM API Key')}
                {isLocalProviderUrl(deepseekBaseUrl) ? tr('（本地服务可选）', ' (optional for local)') : ''}
              </label>
              <input
                type="password"
                value={deepseekApiKey}
                onChange={(e) => setDeepseekApiKey(e.target.value)}
                placeholder={tr('sk-...（任意 OpenAI 兼容服务商密钥）', 'sk-... (any OpenAI-compatible API key)')}
              />
            </div>
            <div className="form-row">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label style={{ margin: 0 }}>
                  {tr('默认对话模型', 'Default Chat Model')}
                  {fetchedModels.length > 0 ? tr(`（已拉取 ${fetchedModels.length} 个）`, ` (${fetchedModels.length} loaded)`) : ''}
                </label>
                <button type="button" className="lnk" onClick={() => setManualModel((v) => !v)}>
                  {manualModel ? tr('列表选择', 'Select from list') : tr('手动输入', 'Enter manually')}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {manualModel ? (
                    <input
                      style={{ width: '100%' }}
                      value={deepseekModel}
                      onChange={(e) => setDeepseekModel(e.target.value)}
                      placeholder={tr('输入模型 ID', 'Enter model ID')}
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
                  disabled={loadingModels || (!deepseekApiKey.trim() && !isLocalProviderUrl(deepseekBaseUrl))}
                  onClick={fetchModels}
                  style={{ height: 32, flex: 'none' }}
                >
                  {loadingModels ? tr('拉取中…', 'Loading…') : tr('拉取模型', 'Fetch Models')}
                </HudButton>
              </div>
            </div>
            <div className="form-row">
              <label>{tr('MiniMax 语音 API Key（ASR 语音识别 / TTS 合成）', 'MiniMax Voice API Key (ASR / TTS)')}</label>
              <input
                type="password"
                value={minimaxApiKey}
                onChange={(e) => setMinimaxApiKey(e.target.value)}
                placeholder={tr('eyJ... 或 MiniMax API Key', 'eyJ... or MiniMax API Key')}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
              <HudButton onClick={() => setStep(1)}>{tr('← 上一步', '← Back')}</HudButton>
              <div style={{ display: 'flex', gap: 8 }}>
                <HudButton icon="refresh" disabled={testing || !deepseekApiKey.trim()} onClick={testConn}>
                  {testing ? tr('测试中…', 'Testing…') : tr('测试连接', 'Test Connection')}
                </HudButton>
                <HudButton variant="primary" size="md" icon="check" onClick={finish}>
                  {tr('保存并进入总控舱', 'Save & Launch Deck')}
                </HudButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
