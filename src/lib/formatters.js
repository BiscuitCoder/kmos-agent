const DEFAULT_PROFILE_NAMES = {
  command: '总控核心',
  work: '高效工作',
  life: '个人生活',
  finance: '财务管家',
  'voice-asr': '语音识别',
  'voice-tts': '语音合成',
}

export function getProfileLabel(id, profiles = []) {
  if (!id) return '总控核心'
  const found = profiles.find((p) => p.id === id)
  if (found?.name) return found.name
  return DEFAULT_PROFILE_NAMES[id] || id
}

export function formatRiskLabel(risk) {
  if (risk === 'HIGH') return '高风险'
  if (risk === 'MEDIUM') return '中风险'
  return '低风险'
}

export function formatPageLabel(page) {
  const map = {
    overview: '总览',
    workbench: '工作台',
    agents: '智能体',
    approvals: '审批',
    schedules: '定时',
    skills: '技能',
  }
  return map[page] || page
}

export function formatTelemetrySource(source) {
  if (!source) return '本机遥测'
  if (/WEB\s*SIM/i.test(source)) return '模拟遥测'
  if (/TAURI|HOST|SYSINFO|RUST/i.test(source)) return '本机遥测'
  return source
}
