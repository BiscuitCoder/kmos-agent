// Pluggable Skin Pack Engine for KMOS
// Skins control: visual palette CSS vars, 3D centerpiece tuning, audio DSP preset, and emotional persona copy.
import { getCurrentLocale, pickLocale } from '../lib/i18n'

export const BUILTIN_SKINS = [
  {
    id: 'arc-cyan',
    name: '全息战甲 · 青',
    short: 'CYAN',
    tagline: '经典深空青光全息指挥舱',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#05080C',
      glass: '#0A1219',
      grid: '#0F1E28',
      line: '#1D3A48',
      signal: '#3FD8F0',
      'signal-hi': '#A8F2FF',
      'signal-dim': '#2A6F82',
      second: '#5FA8B8',
      text: '#CDEBF2',
      muted: '#6A8A95',
      warn: '#FFB547',
      alert: '#FF4D3D',
    },
    centerpiece: {
      intensity: 1.15,
      spinScale: 1.0,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.12,
      voicePitch: -2,
    },
    persona: {
      greeting: '欢迎回来，系统在线。',
      idleLabel: '按住空格对话',
    },
  },
  {
    id: 'deep-blue',
    name: '深海舰桥 · 蓝',
    short: 'BLUE',
    tagline: '深邃星舰控制台氛围',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#030B18',
      glass: '#06142A',
      grid: '#0B2140',
      line: '#163E70',
      signal: '#2E9BFF',
      'signal-hi': '#8CCBFF',
      'signal-dim': '#1D5A9E',
      second: '#4FC3F7',
      text: '#CFE4FA',
      muted: '#5F7FA3',
      warn: '#FFB547',
      alert: '#FF5A4F',
    },
    centerpiece: {
      intensity: 1.2,
      spinScale: 0.9,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.08,
      voicePitch: -3,
    },
    persona: {
      greeting: '舰桥主控就绪，请指示。',
      idleLabel: '按住空格通讯',
    },
  },
  {
    id: 'ember-ops',
    name: '余烬战术 · 橙',
    short: 'EMBER',
    tagline: '硬核战术琥珀终端',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#0A0E12',
      glass: '#10161C',
      grid: '#18212A',
      line: '#2A3540',
      signal: '#F0A060',
      'signal-hi': '#FFD2A8',
      'signal-dim': '#8A5A38',
      second: '#C89B76',
      text: '#EADBCB',
      muted: '#8C8073',
      warn: '#FFD166',
      alert: '#FF4D3D',
    },
    centerpiece: {
      intensity: 1.12,
      spinScale: 1.15,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.1,
      voicePitch: -2,
    },
    persona: {
      greeting: '战术中枢已上线，随时待命。',
      idleLabel: '按住空格指令',
    },
  },
  {
    id: 'ice-mono',
    name: '极简冰核 · 银',
    short: 'ICE',
    tagline: '克制优雅的极简桌面美学',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#07080A',
      glass: '#0E1013',
      grid: '#16191D',
      line: '#2A2E33',
      signal: '#D9E4EC',
      'signal-hi': '#FFFFFF',
      'signal-dim': '#6B7680',
      second: '#8F9AA3',
      text: '#E6EBEF',
      muted: '#7D858C',
      warn: '#FFB547',
      alert: '#FF3B30',
    },
    centerpiece: {
      intensity: 1.05,
      spinScale: 0.78,
    },
    audio: {
      resonance: false,
      voiceSpeed: 1.05,
      voicePitch: 0,
    },
    persona: {
      greeting: '工作台已静默就绪。',
      idleLabel: '按住空格唤醒',
    },
  },
  {
    id: 'matrix-emerald',
    name: '矩阵翡翠 · 绿',
    short: 'JADE',
    tagline: '高对比翡翠终端监测氛围',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#040C09',
      glass: '#081611',
      grid: '#0D241C',
      line: '#194535',
      signal: '#2EE59D',
      'signal-hi': '#9BF5CF',
      'signal-dim': '#1F825C',
      second: '#58B894',
      text: '#D0F0E3',
      muted: '#5D8A78',
      warn: '#FFB547',
      alert: '#FF5252',
    },
    centerpiece: {
      intensity: 1.16,
      spinScale: 1.02,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.1,
      voicePitch: -1,
    },
    persona: {
      greeting: '系统节点已连通，待命。',
      idleLabel: '按住空格对话',
    },
  },
  {
    id: 'neon-violet',
    name: '脉冲星云 · 紫',
    short: 'VIOLET',
    tagline: '深空星云霓虹紫光视效',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#080510',
      glass: '#110B20',
      grid: '#1B1233',
      line: '#33235C',
      signal: '#A78BFA',
      'signal-hi': '#D8CBFF',
      'signal-dim': '#6148A8',
      second: '#8E7AC9',
      text: '#E6DFFA',
      muted: '#786B99',
      warn: '#FFB547',
      alert: '#FF5577',
    },
    centerpiece: {
      intensity: 1.2,
      spinScale: 0.94,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.08,
      voicePitch: -1,
    },
    persona: {
      greeting: '星云链路已同步。',
      idleLabel: '按住空格通讯',
    },
  },
  {
    id: 'crimson-vanguard',
    name: '绯红先锋 · 红',
    short: 'RED',
    tagline: '高警觉度战术绯红界面',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#0D0507',
      glass: '#190A0E',
      grid: '#261016',
      line: '#4A1F2A',
      signal: '#FF5C77',
      'signal-hi': '#FFB0BE',
      'signal-dim': '#993346',
      second: '#D47B8A',
      text: '#F5DCE0',
      muted: '#996D75',
      warn: '#FFC857',
      alert: '#FF3B30',
    },
    centerpiece: {
      intensity: 1.18,
      spinScale: 1.1,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.12,
      voicePitch: -2,
    },
    persona: {
      greeting: '先锋单元已上线。',
      idleLabel: '按住空格指令',
    },
  },
  {
    id: 'solar-gold',
    name: '辉金指挥 · 金',
    short: 'GOLD',
    tagline: '典雅黑金精密仪表风格',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#0B0904',
      glass: '#151208',
      grid: '#211C0D',
      line: '#42371A',
      signal: '#F5C542',
      'signal-hi': '#FFE599',
      'signal-dim': '#967824',
      second: '#C9AE63',
      text: '#F2EAD5',
      muted: '#8F8466',
      warn: '#FF9F43',
      alert: '#FF5252',
    },
    centerpiece: {
      intensity: 1.15,
      spinScale: 0.96,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.08,
      voicePitch: -2,
    },
    persona: {
      greeting: '主控室就绪，请指示。',
      idleLabel: '按住空格对话',
    },
  },
  {
    id: 'sakura-rose',
    name: '樱落微光 · 粉',
    short: 'ROSE',
    tagline: '柔和轻盈的玫瑰粉光 HUD',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#0C060A',
      glass: '#170B13',
      grid: '#24121E',
      line: '#452238',
      signal: '#F472B6',
      'signal-hi': '#FBCFE8',
      'signal-dim': '#96426E',
      second: '#C97EA5',
      text: '#F5E1EC',
      muted: '#946E82',
      warn: '#FFB547',
      alert: '#FF4D6D',
    },
    centerpiece: {
      intensity: 1.14,
      spinScale: 0.92,
    },
    audio: {
      resonance: false,
      voiceSpeed: 1.06,
      voicePitch: 0,
    },
    persona: {
      greeting: '我在，随时为你协助。',
      idleLabel: '按住空格对话',
    },
  },
  {
    id: 'acid-lime',
    name: '霓虹酸橙 · 柠',
    short: 'LIME',
    tagline: '高能量赛博酸橙警示视效',
    author: 'KMOS Official',
    version: '1.0.0',
    palette: {
      void: '#070B04',
      glass: '#0E1608',
      grid: '#18240E',
      line: '#31471D',
      signal: '#A3E635',
      'signal-hi': '#D9F99D',
      'signal-dim': '#5E8A19',
      second: '#94BA57',
      text: '#E6F2D5',
      muted: '#778C5B',
      warn: '#FFB547',
      alert: '#FF5252',
    },
    centerpiece: {
      intensity: 1.16,
      spinScale: 1.08,
    },
    audio: {
      resonance: true,
      voiceSpeed: 1.12,
      voicePitch: -1,
    },
    persona: {
      greeting: '高速模式已激活。',
      idleLabel: '按住空格对话',
    },
  },
]

const CUSTOM_SKINS_KEY = 'aegis_custom_skins_v1'

export function loadCustomSkins() {
  try {
    const raw = localStorage.getItem(CUSTOM_SKINS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveCustomSkins(skins) {
  localStorage.setItem(CUSTOM_SKINS_KEY, JSON.stringify(skins))
}

export function getAllSkins() {
  return [...BUILTIN_SKINS, ...loadCustomSkins()]
}

export function getSkinById(id) {
  return getAllSkins().find((s) => s.id === id) || BUILTIN_SKINS[0]
}

const SKIN_I18N_EN = {
  'arc-cyan': {
    name: 'Arc Armor · Cyan',
    tagline: 'Classic deep-space cyan holographic deck',
    greeting: 'Welcome back. Systems online.',
    idleLabel: 'Hold Space to talk',
  },
  'deep-blue': {
    name: 'Starship Bridge · Blue',
    tagline: 'Deep orbital command console atmosphere',
    greeting: 'Bridge control ready. Awaiting orders.',
    idleLabel: 'Hold Space to hail',
  },
  'ember-ops': {
    name: 'Ember Tactical · Orange',
    tagline: 'Tactical amber operations terminal',
    greeting: 'Tactical core online and standing by.',
    idleLabel: 'Hold Space for command',
  },
  'ice-mono': {
    name: 'Minimal Ice · Silver',
    tagline: 'Restrained monochrome desktop aesthetic',
    greeting: 'Workbench silently standing by.',
    idleLabel: 'Hold Space to wake',
  },
  'matrix-emerald': {
    name: 'Matrix Jade · Green',
    tagline: 'High-contrast emerald telemetry monitor',
    greeting: 'System nodes linked. Standing by.',
    idleLabel: 'Hold Space to talk',
  },
  'neon-violet': {
    name: 'Pulse Nebula · Violet',
    tagline: 'Deep-space nebula neon violet visuals',
    greeting: 'Nebula link synchronized.',
    idleLabel: 'Hold Space to hail',
  },
  'crimson-vanguard': {
    name: 'Crimson Vanguard · Red',
    tagline: 'High-alert tactical crimson interface',
    greeting: 'Vanguard unit online.',
    idleLabel: 'Hold Space for command',
  },
  'solar-gold': {
    name: 'Solar Gold · Gold',
    tagline: 'Refined obsidian-and-gold instrument style',
    greeting: 'Command room ready. Awaiting orders.',
    idleLabel: 'Hold Space to talk',
  },
  'sakura-rose': {
    name: 'Sakura Glow · Rose',
    tagline: 'Soft, lightweight rose-tinted HUD',
    greeting: 'I am here whenever you need me.',
    idleLabel: 'Hold Space to talk',
  },
  'acid-lime': {
    name: 'Neon Lime · Lime',
    tagline: 'High-energy cyber lime accent visuals',
    greeting: 'High-speed mode activated.',
    idleLabel: 'Hold Space to talk',
  },
}

export function getSkinDisplay(skin, locale = getCurrentLocale()) {
  if (!skin) return skin
  if (locale !== 'en') return skin
  const en = SKIN_I18N_EN[skin.id]
  if (!en) return skin
  return {
    ...skin,
    name: en.name,
    tagline: en.tagline,
    persona: {
      ...skin.persona,
      greeting: en.greeting,
      idleLabel: en.idleLabel,
    },
  }
}

export function importSkinJson(rawJson) {
  const obj = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson
  if (!obj || typeof obj !== 'object' || !obj.id || !obj.name || !obj.palette) {
    throw new Error(
      pickLocale(
        '皮肤包格式无效：需要包含 id、name 与 palette 字段',
        'Invalid skin pack format: requires id, name, and palette fields'
      )
    )
  }
  const skin = {
    id: String(obj.id).toLowerCase().replace(/[^a-z0-9-_]/g, ''),
    name: String(obj.name).slice(0, 24),
    short: String(obj.short || obj.name).slice(0, 6).toUpperCase(),
    tagline: String(obj.tagline || pickLocale('自定义导入皮肤', 'Imported custom skin')),
    author: String(obj.author || 'Custom'),
    version: String(obj.version || '1.0.0'),
    palette: { ...BUILTIN_SKINS[0].palette, ...obj.palette },
    centerpiece: { ...BUILTIN_SKINS[0].centerpiece, ...(obj.centerpiece || {}) },
    audio: { ...BUILTIN_SKINS[0].audio, ...(obj.audio || {}) },
    persona: { ...BUILTIN_SKINS[0].persona, ...(obj.persona || {}) },
  }
  const custom = loadCustomSkins().filter((s) => s.id !== skin.id)
  saveCustomSkins([...custom, skin])
  return skin
}

export function exportSkinJson(skinId) {
  const skin = getSkinById(skinId)
  return JSON.stringify(skin, null, 2)
}

export function applySkin(skin, withWipe = true) {
  if (!skin?.palette) return
  const root = document.documentElement
  Object.entries(skin.palette).forEach(([k, v]) => {
    root.style.setProperty(`--${k}`, v)
  })
  if (withWipe) {
    const targets = ['#desk', '#mob']
    targets.forEach((sel) => {
      const host = document.querySelector(sel)
      if (!host) return
      const w = document.createElement('div')
      w.className = 'wipe'
      w.style.setProperty('--h', sel === '#desk' ? '900px' : '2200px')
      host.appendChild(w)
      setTimeout(() => w.remove(), 950)
    })
  }
}
