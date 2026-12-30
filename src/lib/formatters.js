import { getCurrentLocale, pickLocale } from './i18n'

const DEFAULT_PROFILE_LABELS = {
  command: { zh: '总控核心', en: 'Command Core', seedNames: ['总控中心', '总控核心'] },
  work: { zh: '高效工作', en: 'Work Focus', seedNames: ['高效工作'] },
  life: { zh: '个人生活', en: 'Personal Life', seedNames: ['个人生活'] },
  finance: { zh: '财务管家', en: 'Finance', seedNames: ['财务管家'] },
  'voice-asr': { zh: '语音识别', en: 'Voice ASR', seedNames: ['语音识别'] },
  'voice-tts': { zh: '语音合成', en: 'Voice TTS', seedNames: ['语音合成'] },
}

const DEFAULT_PROFILE_DESCRIPTIONS_EN = {
  command: 'Multi-agent orchestration & global command',
  work: 'Projects, tasks, docs & deep focus',
  life: 'Daily habits, schedule & personal notes',
  finance: 'Income, expenses & budget tracking',
}

export function getProfileLabel(id, profiles = [], locale = getCurrentLocale()) {
  if (!id) return pickLocale('总控核心', 'Command Core', locale)
  const found = profiles.find((p) => p.id === id)
  const meta = DEFAULT_PROFILE_LABELS[id]
  if (found?.name) {
    if (locale === 'en' && meta && meta.seedNames.includes(found.name)) {
      return meta.en
    }
    return found.name
  }
  if (meta) return pickLocale(meta.zh, meta.en, locale)
  return id
}

export function getProfileDisplayName(profile, locale = getCurrentLocale()) {
  if (!profile) return pickLocale('总控核心', 'Command Core', locale)
  const meta = DEFAULT_PROFILE_LABELS[profile.id]
  if (locale === 'en' && meta && (!profile.name || meta.seedNames.includes(profile.name))) {
    return meta.en
  }
  return profile.name || (meta ? pickLocale(meta.zh, meta.en, locale) : profile.id)
}

export function getProfileDisplayDescription(profile, locale = getCurrentLocale()) {
  if (!profile) return ''
  if (locale === 'en' && DEFAULT_PROFILE_DESCRIPTIONS_EN[profile.id] && /[\u4e00-\u9fff]/.test(profile.description || '')) {
    return DEFAULT_PROFILE_DESCRIPTIONS_EN[profile.id]
  }
  return profile.description || ''
}

export function formatRiskLabel(risk, locale = getCurrentLocale()) {
  if (risk === 'HIGH') return pickLocale('高风险', 'High Risk', locale)
  if (risk === 'MEDIUM') return pickLocale('中风险', 'Medium Risk', locale)
  return pickLocale('低风险', 'Low Risk', locale)
}

export function formatPageLabel(page, locale = getCurrentLocale()) {
  const map = {
    overview: pickLocale('总览', 'Overview', locale),
    workbench: pickLocale('工作台', 'Workbench', locale),
    agents: pickLocale('智能体', 'Agents', locale),
    approvals: pickLocale('审批', 'Approvals', locale),
    schedules: pickLocale('定时', 'Schedules', locale),
    skills: pickLocale('技能', 'Skills', locale),
  }
  return map[page] || page
}

export function formatTelemetrySource(source, locale = getCurrentLocale()) {
  if (!source) return pickLocale('本机遥测', 'LOCAL HOST', locale)
  if (/WEB\s*SIM/i.test(source)) return pickLocale('模拟遥测', 'WEB SIM', locale)
  if (/TAURI|HOST|SYSINFO|RUST/i.test(source)) return pickLocale('本机遥测', 'LOCAL HOST', locale)
  if (/OFFLINE/i.test(source)) return pickLocale('离线', 'OFFLINE', locale)
  return source
}

export function formatBytes(bytes, decimals = 1) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n <= 0) return '0 B'
  if (n < 1024) return `${Math.round(n)} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(decimals)} KB`
  return `${(n / (1024 * 1024)).toFixed(decimals)} MB`
}
