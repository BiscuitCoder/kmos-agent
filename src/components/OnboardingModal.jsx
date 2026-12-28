import React, { useState } from 'react'
import { applySkin, getAllSkins } from '../skins/registry'
import { apiFetch } from '../lib/api'
import {
  LLM_PROVIDER_PRESETS,
  buildModelOptions,
  detectProviderPreset,
  isLocalProviderUrl,
} from '../lib/llmProviders'
import { HudSelect } from './ui/HudSelect'
import { HudButton } from './ui/HudButton'
import { AppIcon } from './ui/AppIcon'

export function OnboardingModal({ settings, onComplete }) {
  const [step, setStep] = useState(1)
  const [assistantName, setAssistantName] = useState(settings.assistantName || 'AEGIS')
  const [userTitle, setUserTitle] = useState(settings.userTitle || '指挥官')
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
  const [testMsg, setTestMsg] = useState('')

  const skins = getAllSkins()
  const modelOptions = buildModelOptions(fetchedModels, deepseekModel, providerPreset)

  const pickSkin = (skin) => {
    setActiveSkin(skin.id)
    applySkin(skin, true)
  }

  const pickProvider = (val) => {
    setProviderPreset(val)
    if (val === 'custom') return
    const preset = LLM_PROVIDER_PRESETS.find((p) => p.value === val)
    if (preset?.baseUrl) setDeepseekBaseUrl(preset.baseUrl)
    if (preset?.defaultModel) setDeepseekModel(preset.defaultModel)
    setFetchedModels([])
    setManualModel(false)
  }

  const fetchModels = async () => {
    setLoadingModels(true)
    setTestMsg('')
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
      setTestMsg(res.message || `已获取 ${list.length} 个可用模型`)
    } catch (e) {
      setTestMsg(e.message || '获取模型列表失败')
    } finally {
      setLoadingModels(false)
    }
  }

  const testConn = async () => {
    setTesting(true)
    setTestMsg('')
    try {
      const res = await apiFetch('/api/settings/test-connection', {
        method: 'POST',
        body: JSON.stringify({ deepseekApiKey, deepseekBaseUrl, deepseekModel }),
      })
      setTestMsg(res.message || '连接成功')
    } catch (e) {
      setTestMsg(e.message || '连接失败')
    } finally {
      setTesting(false)
    }
  }

  const finish = async () => {
    await onComplete({
      assistantName: assistantName.trim() || 'AEGIS',
      brandName: assistantName.trim() || 'A.E.G.I.S.',
      userTitle: userTitle.trim() || '指挥官',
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
            <h3>A.E.G.I.S. 初始化配置</h3>
            <span className="m9">步骤 {step} / 2 · 基于 Pi SDK 多智能体内核</span>
          </div>
          <button type="button" className="lnk" onClick={finish}>
            稍后在设置中填写
          </button>
        </div>

        {step === 1 && (
          <div className="col" style={{ gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-row">
                <label>主控管家名称</label>
                <input value={assistantName} onChange={(e) => setAssistantName(e.target.value)} placeholder="AEGIS" />
              </div>
              <div className="form-row">
                <label>用户称呼</label>
                <input value={userTitle} onChange={(e) => setUserTitle(e.target.value)} placeholder="指挥官" />
              </div>
            </div>
            <div className="form-row">
              <label>选择初始全息皮肤（可随时热切换）</label>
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
                下一步：配置 API 密钥 →
              </HudButton>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="col" style={{ gap: 11 }}>
            <p className="m10" style={{ color: 'var(--second)', lineHeight: 1.55, margin: 0 }}>
              本工作台全部对话与多智能体调度均通过 <b>Pi SDK</b> 驱动主流大语言模型（支持 DeepSeek、OpenAI、OpenRouter、Kimi、通义千问、硅基流动、Ollama 及任意 OpenAI 兼容接口）。填入 API Key 后可一键拉取可用模型列表。
            </p>
            <div className="form-row">
              <label>模型服务商</label>
              <HudSelect value={providerPreset} onChange={pickProvider} options={LLM_PROVIDER_PRESETS} />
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
              <label>大语言模型 API Key{isLocalProviderUrl(deepseekBaseUrl) ? '（本地服务可选）' : ''}</label>
              <input
                type="password"
                value={deepseekApiKey}
                onChange={(e) => setDeepseekApiKey(e.target.value)}
                placeholder="sk-...（任意 OpenAI 兼容服务商密钥）"
              />
            </div>
            <div className="form-row">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label style={{ margin: 0 }}>默认对话模型{fetchedModels.length > 0 ? `（已拉取 ${fetchedModels.length} 个）` : ''}</label>
                <button type="button" className="lnk" onClick={() => setManualModel((v) => !v)}>
                  {manualModel ? '列表选择' : '手动输入'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {manualModel ? (
                    <input
                      style={{ width: '100%' }}
                      value={deepseekModel}
                      onChange={(e) => setDeepseekModel(e.target.value)}
                      placeholder="输入模型 ID"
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
                  disabled={loadingModels || (!deepseekApiKey.trim() && !isLocalProviderUrl(deepseekBaseUrl))}
                  onClick={fetchModels}
                  style={{ height: 32, flex: 'none' }}
                >
                  {loadingModels ? '拉取中…' : '拉取模型'}
                </HudButton>
              </div>
            </div>
            <div className="form-row">
              <label>MiniMax 语音 API Key（ASR 语音识别 / TTS 合成）</label>
              <input
                type="password"
                value={minimaxApiKey}
                onChange={(e) => setMinimaxApiKey(e.target.value)}
                placeholder="eyJ... 或 MiniMax API Key"
              />
            </div>

            {testMsg && (
              <div className="notice-bar">
                <AppIcon name="info" size={12} style={{ marginRight: 6 }} />
                {testMsg}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
              <HudButton onClick={() => setStep(1)}>← 上一步</HudButton>
              <div style={{ display: 'flex', gap: 8 }}>
                <HudButton icon="refresh" disabled={testing || !deepseekApiKey.trim()} onClick={testConn}>
                  {testing ? '测试中…' : '测试连接'}
                </HudButton>
                <HudButton variant="primary" size="md" icon="check" onClick={finish}>
                  保存并进入总控舱
                </HudButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
