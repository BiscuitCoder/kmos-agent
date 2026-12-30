import { getCurrentLocale, pickLocale } from './i18n'

export const LLM_PROVIDER_PRESETS = [
  {
    value: 'deepseek',
    label: 'DeepSeek（默认推荐）',
    baseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
    fallbackModels: ['deepseek-chat', 'deepseek-reasoner'],
    icon: 'spark',
  },
  {
    value: 'openai',
    label: 'OpenAI（GPT / o 系列）',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    fallbackModels: ['gpt-4o-mini', 'gpt-4o', 'o3-mini'],
    icon: 'spark',
  },
  {
    value: 'openrouter',
    label: 'OpenRouter（多模型聚合）',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'deepseek/deepseek-chat',
    fallbackModels: ['deepseek/deepseek-chat', 'openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet'],
    icon: 'branch',
  },
  {
    value: 'moonshot',
    label: 'Moonshot / Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    fallbackModels: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
    icon: 'spark',
  },
  {
    value: 'qwen',
    label: '通义千问（DashScope 兼容）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    fallbackModels: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
    icon: 'spark',
  },
  {
    value: 'siliconflow',
    label: '硅基流动（SiliconFlow）',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    fallbackModels: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-R1', 'Qwen/Qwen2.5-72B-Instruct'],
    icon: 'branch',
  },
  {
    value: 'ollama',
    label: '本地 Ollama（OpenAI 兼容）',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    fallbackModels: ['qwen2.5:7b', 'deepseek-r1:8b', 'llama3.1:8b'],
    icon: 'cpu',
  },
  {
    value: 'custom',
    label: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    defaultModel: '',
    fallbackModels: [],
    icon: 'settings',
  },
]

const PROVIDER_LABEL_EN = {
  deepseek: 'DeepSeek (Recommended)',
  openai: 'OpenAI (GPT / o-series)',
  openrouter: 'OpenRouter (Multi-model)',
  moonshot: 'Moonshot / Kimi',
  qwen: 'Qwen (DashScope Compatible)',
  siliconflow: 'SiliconFlow',
  ollama: 'Local Ollama (OpenAI Compatible)',
  custom: 'Custom OpenAI-Compatible API',
}

export function getLlmProviderPresets(locale = getCurrentLocale()) {
  return LLM_PROVIDER_PRESETS.map((preset) => ({
    ...preset,
    label: locale === 'en' ? PROVIDER_LABEL_EN[preset.value] || preset.label : preset.label,
  }))
}

function normalizeUrl(url) {
  return String(url || '')
    .trim()
    .replace(/\/+$/, '')
    .toLowerCase()
}

export function detectProviderPreset(baseUrl) {
  const norm = normalizeUrl(baseUrl)
  if (!norm) return 'custom'
  if (norm === 'https://api.deepseek.com' || norm === 'https://api.deepseek.com/v1') {
    return 'deepseek'
  }
  const hit = LLM_PROVIDER_PRESETS.find((p) => p.baseUrl && normalizeUrl(p.baseUrl) === norm)
  return hit ? hit.value : 'custom'
}

export function isLocalProviderUrl(baseUrl) {
  try {
    const parsed = new URL(String(baseUrl || '').trim())
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1'
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(String(baseUrl || '').trim())
  }
}

function formatContextSuffix(contextWindow) {
  const n = Number(contextWindow)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1)}M`
  if (n >= 1000) return `${Math.round(n / 1000)}K`
  return `${n}`
}

function formatModelLabel(model, locale = getCurrentLocale()) {
  const tags = []
  const ctx = formatContextSuffix(model.contextWindow)
  if (ctx) tags.push(ctx)
  if (model.reasoning) tags.push(pickLocale('推理', 'Reasoning', locale))
  return tags.length ? `${model.id} · ${tags.join(' · ')}` : model.id
}

export function buildModelOptions(
  fetchedModels = [],
  currentModel = '',
  presetId = 'deepseek',
  { includeInheritDefault = false, defaultModelName = '', locale = getCurrentLocale() } = {}
) {
  const seen = new Set()
  const options = []

  if (includeInheritDefault) {
    options.push({
      value: '',
      label: pickLocale(
        `跟随全局默认（${defaultModelName || 'deepseek-chat'}）`,
        `Follow Global Default (${defaultModelName || 'deepseek-chat'})`,
        locale
      ),
      icon: 'spark',
    })
  }

  const pushModel = (item) => {
    if (!item) return
    const id = typeof item === 'string' ? item.trim() : String(item.id || '').trim()
    if (!id || seen.has(id)) return
    seen.add(id)
    const obj = typeof item === 'string' ? { id } : item
    options.push({
      value: id,
      label: formatModelLabel(obj, locale),
      icon: obj.reasoning ? 'branch' : 'spark',
    })
  }

  if (Array.isArray(fetchedModels) && fetchedModels.length > 0) {
    fetchedModels.forEach(pushModel)
  } else {
    const preset = LLM_PROVIDER_PRESETS.find((p) => p.value === presetId)
    if (preset?.fallbackModels?.length) {
      preset.fallbackModels.forEach(pushModel)
    }
  }

  if (currentModel && currentModel.trim() && !seen.has(currentModel.trim())) {
    pushModel({ id: currentModel.trim() })
  }

  return options
}
