import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch, fetchSystemTelemetry, openEventStream } from '../lib/api'
import { applySkin, getSkinById } from '../skins/registry'

const EMPTY_STATE = {
  ready: false,
  offline: false,
  settings: {
    brandName: 'A.E.G.I.S.',
    assistantName: 'AEGIS',
    userTitle: '指挥官',
    activeSkin: 'arc-cyan',
    activeProfileId: 'command',
    executionMode: 'guarded',
    deepseekBaseUrl: 'https://api.deepseek.com',
    deepseekModel: 'deepseek-chat',
    availableModels: [],
    visionBaseUrl: '',
    visionModel: '',
    hasDeepseekKey: false,
    hasVisionKey: false,
    hasMinimaxKey: false,
    voiceId: 'male-qn-jingying',
    dailyBudgetUsd: 5,
    onboarded: false,
    autoRules: [],
  },
  profiles: [],
  todos: [],
  notes: [],
  finance: [],
  customApps: [],
  allCustomApps: [],
  agents: [],
  approvals: [],
  schedules: [],
  usage: {
    todayUsd: 0,
    totalUsd: 0,
    tokensIn: 0,
    tokensOut: 0,
    dailyBudgetUsd: 5,
    byAgent: [],
    daily: [],
  },
  activity: [],
  artifacts: [],
  localSkills: [],
  handoffs: [],
  chatHistory: [],
  context: {
    profileId: 'command',
    tokens: 0,
    contextWindow: 64000,
    percent: 0,
    messageCount: 0,
    compactedCount: 0,
    modelId: '',
  },
  telemetry: {
    source: 'WEB SIM',
    cpuPercent: 20,
    memUsedGb: 7.2,
    memTotalGb: 16,
    diskUsedGb: 0,
    diskTotalGb: 0,
    diskFreeGb: 0,
    diskPercent: 0,
    loadAvg1m: 0,
    uptimeSecs: 0,
    cpuBrand: 'Host',
    cpuCount: 8,
  },
}

export function useWorkbenchStore() {
  const [state, setState] = useState(EMPTY_STATE)
  const lastSkinIdRef = useRef('')
  const skillsLoadedRef = useRef(false)
  const refreshTimerRef = useRef(null)

  const refresh = useCallback(async (profileIdOverride, options = {}) => {
    try {
      const pid = profileIdOverride ?? ''
      const query = pid ? `?profileId=${encodeURIComponent(pid)}` : ''
      const data = await apiFetch(`/api/bootstrap${query}`)
      setState((prev) => ({
        ...prev,
        ...data,
        ready: true,
        offline: false,
      }))
      const activeProf =
        (data.profiles || []).find((p) => p.id === (data.settings?.activeProfileId || 'command')) ||
        (data.profiles || [])[0]
      const skin = getSkinById(activeProf?.skin || data.settings?.activeSkin || 'arc-cyan')
      if (skin?.id && skin.id !== lastSkinIdRef.current) {
        lastSkinIdRef.current = skin.id
        applySkin(skin, false)
      }
      if (!skillsLoadedRef.current || options.includeSkills) {
        skillsLoadedRef.current = true
        apiFetch('/api/skills/local')
          .then((sk) => {
            if (sk?.skills) {
              setState((prev) => ({ ...prev, localSkills: sk.skills }))
            }
          })
          .catch(() => {})
      }
      return data
    } catch {
      setState((prev) => ({ ...prev, ready: true, offline: true }))
      return null
    }
  }, [])

  // Initial load + SSE live events
  useEffect(() => {
    let active = true
    let closeStream = null
    refresh()
    const scheduleRefresh = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null
        if (active) refresh()
      }, 120)
    }
    openEventStream((event, payload) => {
      if (!active) return
      if (event === 'connected') {
        refresh()
      } else if (event === 'data:updated') {
        scheduleRefresh()
      } else if (event === 'settings:updated') {
        setState((prev) => ({ ...prev, settings: { ...prev.settings, ...payload } }))
        if (payload?.activeSkin && payload.activeSkin !== lastSkinIdRef.current) {
          lastSkinIdRef.current = payload.activeSkin
          applySkin(getSkinById(payload.activeSkin), false)
        }
      } else if (event === 'agent:state') {
        setState((prev) => ({
          ...prev,
          agents: prev.agents.map((a) => (a.id === payload.id ? { ...a, ...payload } : a)),
        }))
      } else if (event === 'agent:handoff') {
        setState((prev) => ({
          ...prev,
          handoffs: [payload, ...prev.handoffs].slice(0, 20),
        }))
      } else if (event === 'approval:new') {
        setState((prev) => ({
          ...prev,
          approvals: [payload, ...prev.approvals.filter((a) => a.id !== payload.id)],
        }))
      } else if (event === 'approval:updated') {
        setState((prev) => ({
          ...prev,
          approvals: prev.approvals.map((a) => (a.id === payload.id ? payload : a)),
        }))
      } else if (event === 'activity:new') {
        setState((prev) => ({
          ...prev,
          activity: [payload, ...prev.activity].slice(0, 40),
        }))
      } else if (event === 'context:updated' && payload) {
        setState((prev) => {
          const activeId = prev.settings?.activeProfileId || 'command'
          if (payload.profileId && payload.profileId !== activeId) return prev
          return { ...prev, context: payload }
        })
      }
    }).then((closer) => {
      closeStream = closer
    })

    return () => {
      active = false
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }
      closeStream?.()
    }
  }, [refresh])

  // Offline recovery polling if sidecar starts after frontend (e.g., tauri dev race)
  useEffect(() => {
    if (!state.offline) return
    const id = setInterval(() => {
      refresh()
    }, 2000)
    return () => clearInterval(id)
  }, [state.offline, refresh])

  // Hardware telemetry polling (real Rust sysinfo in Tauri, graceful sim in browser)
  useEffect(() => {
    let cancelled = false
    const tick = async () => {
      const telemetry = await fetchSystemTelemetry()
      if (!cancelled) setState((prev) => ({ ...prev, telemetry }))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [])

  const activeProfile =
    state.profiles.find((p) => p.id === state.settings.activeProfileId) ||
    state.profiles[0] || {
      id: 'command',
      name: '总控中心',
      icon: 'command',
      slots: ['telemetry', 'usage', 'activity', 'schedule', 'artifacts', 'todo'],
    }

  const actions = {
    refresh,
    async updateSettings(patch) {
      if (patch.activeSkin) applySkin(getSkinById(patch.activeSkin), true)
      const updated = await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) })
      setState((prev) => ({ ...prev, settings: updated }))
      if (patch.activeProfileId) await refresh(patch.activeProfileId)
      return updated
    },
    async switchProfile(profileId) {
      const target = state.profiles.find((p) => p.id === profileId)
      if (target) {
        applySkin(getSkinById(target.skin || state.settings.activeSkin || 'arc-cyan'), true)
      }
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, activeProfileId: profileId },
      }))
      await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify({ activeProfileId: profileId }) })
      await refresh(profileId)
    },
    async createProfile(input) {
      const created = await apiFetch('/api/profiles', { method: 'POST', body: JSON.stringify(input) })
      await refresh(created.id)
      return created
    },
    async updateProfile(id, patch) {
      if (patch.skin && id === activeProfile.id) {
        applySkin(getSkinById(patch.skin), true)
      }
      await apiFetch(`/api/profiles/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      await refresh(activeProfile.id)
    },
    async deleteProfile(id) {
      await apiFetch(`/api/profiles/${id}`, { method: 'DELETE' })
      await refresh('command')
    },
    async addTodo(title, priority = 'normal', due = '') {
      await apiFetch('/api/todos', {
        method: 'POST',
        body: JSON.stringify({ profile_id: activeProfile.id, title, priority, due }),
      })
      await refresh(activeProfile.id)
    },
    async toggleTodo(item) {
      await apiFetch(`/api/todos/${item.id}`, { method: 'PATCH', body: JSON.stringify({ done: !item.done }) })
      await refresh(activeProfile.id)
    },
    async deleteTodo(id) {
      await apiFetch(`/api/todos/${id}`, { method: 'DELETE' })
      await refresh(activeProfile.id)
    },
    async addNote(title, content = '', tags = []) {
      await apiFetch('/api/notes', {
        method: 'POST',
        body: JSON.stringify({ profile_id: activeProfile.id, title, content, tags }),
      })
      await refresh(activeProfile.id)
    },
    async deleteNote(id) {
      await apiFetch(`/api/notes/${id}`, { method: 'DELETE' })
      await refresh(activeProfile.id)
    },
    async addFinance(kind, amount, category = '日常', note = '') {
      await apiFetch('/api/finance', {
        method: 'POST',
        body: JSON.stringify({ profile_id: activeProfile.id, kind, amount: Number(amount), category, note }),
      })
      await refresh(activeProfile.id)
    },
    async deleteFinance(id) {
      await apiFetch(`/api/finance/${id}`, { method: 'DELETE' })
      await refresh(activeProfile.id)
    },
    async createCustomApp(input) {
      const app = await apiFetch('/api/custom-apps', {
        method: 'POST',
        body: JSON.stringify({ ...input, profile_id: activeProfile.id }),
      })
      await refresh(activeProfile.id)
      return app
    },
    async updateCustomApp(id, patch) {
      await apiFetch(`/api/custom-apps/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      await refresh(activeProfile.id)
    },
    async deleteCustomApp(id) {
      await apiFetch(`/api/custom-apps/${id}`, { method: 'DELETE' })
      await refresh(activeProfile.id)
    },
    async decideApproval(id, approved, always = false) {
      await apiFetch(`/api/approvals/${id}/decide`, { method: 'POST', body: JSON.stringify({ approved, always }) })
      await refresh(activeProfile.id)
    },
    async addSchedule(input) {
      await apiFetch('/api/schedules', {
        method: 'POST',
        body: JSON.stringify({ ...input, profile_id: activeProfile.id }),
      })
      await refresh(activeProfile.id)
    },
    async toggleSchedule(id, enabled) {
      await apiFetch(`/api/schedules/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) })
      await refresh(activeProfile.id)
    },
    async deleteSchedule(id) {
      await apiFetch(`/api/schedules/${id}`, { method: 'DELETE' })
      await refresh(activeProfile.id)
    },
    async sendChat(messages, profileId, images, files) {
      const result = await apiFetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages,
          profileId: profileId || activeProfile.id,
          ...(images?.length ? { images } : {}),
          ...(files?.length ? { files } : {}),
        }),
      })
      if (result?.context) {
        setState((prev) => ({ ...prev, context: result.context }))
      }
      return result
    },
    async newChat(profileId) {
      const result = await apiFetch('/api/chat/new', {
        method: 'POST',
        body: JSON.stringify({ profileId: profileId || activeProfile.id }),
      })
      if (result?.context) {
        setState((prev) => ({ ...prev, context: result.context, chatHistory: [] }))
      } else {
        setState((prev) => ({ ...prev, chatHistory: [] }))
      }
      return result
    },
    async compactChat(profileId, instructions) {
      const result = await apiFetch('/api/chat/compact', {
        method: 'POST',
        body: JSON.stringify({
          profileId: profileId || activeProfile.id,
          ...(instructions ? { instructions } : {}),
        }),
      })
      if (result?.context) {
        setState((prev) => ({ ...prev, context: result.context }))
      }
      return result
    },
    async openArtifact(path, reveal = false) {
      return apiFetch('/api/artifacts/open', {
        method: 'POST',
        body: JSON.stringify({ path, reveal }),
      })
    },
    async deleteArtifact(id) {
      await apiFetch(`/api/artifacts/${id}`, { method: 'DELETE' })
      await refresh(activeProfile.id)
    },
    async fetchLocalSkills() {
      return apiFetch('/api/skills/local')
    },
    async importLocalSkill(sourceDir, slug) {
      return apiFetch('/api/skills/local/import', {
        method: 'POST',
        body: JSON.stringify({ sourceDir, slug }),
      })
    },
    async uninstallLocalSkill(slug) {
      return apiFetch(`/api/skills/local/${encodeURIComponent(slug)}`, { method: 'DELETE' })
    },
    async searchSkillHub(q, page = 1, pageSize = 6) {
      return apiFetch(`/api/skills/hub/search?q=${encodeURIComponent(q || '')}&page=${page}&pageSize=${pageSize}`)
    },
    async installSkillHub(item) {
      return apiFetch('/api/skills/hub/install', {
        method: 'POST',
        body: JSON.stringify(item),
      })
    },
  }

  return { state, activeProfile, activeSkin: getSkinById(activeProfile?.skin || state.settings.activeSkin), actions }
}
