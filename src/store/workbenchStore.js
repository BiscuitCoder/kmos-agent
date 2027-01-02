import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch, openEventStream } from '../lib/api'
import { DEFAULT_SLOTS } from '../lib/domain'
import { applySkin, getSkinById } from '../skins/registry'

const EMPTY_STATE = {
  ready: false,
  offline: false,
  settings: {
    brandName: 'KMOS',
    assistantName: 'KMOS',
    userTitle: 'Boss',
    language: 'system',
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
    voiceSpeed: 1.08,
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
  customAppDetails: {},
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
}

export function useWorkbenchStore() {
  const [state, setState] = useState(EMPTY_STATE)
  const lastSkinIdRef = useRef('')
  const skillsLoadedRef = useRef(false)
  const refreshTimerRef = useRef(null)

  const stateRef = useRef(state)
  stateRef.current = state

  const activeProfile =
    state.profiles.find((p) => p.id === state.settings.activeProfileId) ||
    state.profiles[0] || {
      id: 'command',
      name: '总控中心',
      icon: 'command',
      slots: [...DEFAULT_SLOTS],
    }

  const activeProfileRef = useRef(activeProfile)
  activeProfileRef.current = activeProfile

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
        if (payload?.scope === 'custom_apps' && payload?.appId && stateRef.current.customAppDetails?.[payload.appId]) {
          const targetId = payload.appId
          apiFetch(`/api/custom-apps/${encodeURIComponent(targetId)}`)
            .then((detail) => {
              if (!active || !detail?.id) return
              setState((prev) => ({
                ...prev,
                customAppDetails: { ...prev.customAppDetails, [detail.id]: detail },
              }))
            })
            .catch(() => {})
        }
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

  const actions = useMemo(
    () => ({
      refresh,
      async updateSettings(patch) {
        if (patch.activeSkin) applySkin(getSkinById(patch.activeSkin), true)
        const updated = await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) })
        setState((prev) => ({ ...prev, settings: updated }))
        if (patch.activeProfileId) await refresh(patch.activeProfileId)
        return updated
      },
      async switchProfile(profileId) {
        const cur = stateRef.current
        const target = cur.profiles.find((p) => p.id === profileId)
        if (target) {
          applySkin(getSkinById(target.skin || cur.settings.activeSkin || 'arc-cyan'), true)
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
        const pid = activeProfileRef.current.id
        if (patch.skin && id === pid) {
          applySkin(getSkinById(patch.skin), true)
        }
        await apiFetch(`/api/profiles/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
        await refresh(pid)
      },
      async deleteProfile(id) {
        await apiFetch(`/api/profiles/${id}`, { method: 'DELETE' })
        await refresh('command')
      },
      async addTodo(title, priority = 'normal', due = '') {
        const pid = activeProfileRef.current.id
        await apiFetch('/api/todos', {
          method: 'POST',
          body: JSON.stringify({ profile_id: pid, title, priority, due }),
        })
        await refresh(pid)
      },
      async toggleTodo(item) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/todos/${item.id}`, { method: 'PATCH', body: JSON.stringify({ done: !item.done }) })
        await refresh(pid)
      },
      async deleteTodo(id) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/todos/${id}`, { method: 'DELETE' })
        await refresh(pid)
      },
      async addNote(title, content = '', tags = []) {
        const pid = activeProfileRef.current.id
        await apiFetch('/api/notes', {
          method: 'POST',
          body: JSON.stringify({ profile_id: pid, title, content, tags }),
        })
        await refresh(pid)
      },
      async deleteNote(id) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/notes/${id}`, { method: 'DELETE' })
        await refresh(pid)
      },
      async addFinance(kind, amount, category = '日常', note = '') {
        const pid = activeProfileRef.current.id
        await apiFetch('/api/finance', {
          method: 'POST',
          body: JSON.stringify({ profile_id: pid, kind, amount: Number(amount), category, note }),
        })
        await refresh(pid)
      },
      async deleteFinance(id) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/finance/${id}`, { method: 'DELETE' })
        await refresh(pid)
      },
      async fetchCustomAppDetail(id) {
        const detail = await apiFetch(`/api/custom-apps/${encodeURIComponent(id)}`)
        setState((prev) => ({
          ...prev,
          customAppDetails: { ...prev.customAppDetails, [id]: detail },
        }))
        return detail
      },
      async createCustomApp(input) {
        const pid = activeProfileRef.current.id
        const app = await apiFetch('/api/custom-apps', {
          method: 'POST',
          body: JSON.stringify({ ...input, profile_id: pid }),
        })
        setState((prev) => ({
          ...prev,
          customAppDetails: { ...prev.customAppDetails, [app.id]: app },
        }))
        await refresh(pid)
        return app
      },
      async updateCustomApp(id, patch) {
        const pid = activeProfileRef.current.id
        const updated = await apiFetch(`/api/custom-apps/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
        if (updated?.id) {
          setState((prev) => ({
            ...prev,
            customAppDetails: { ...prev.customAppDetails, [id]: updated },
          }))
        }
        await refresh(pid)
        return updated
      },
      async deleteCustomApp(id) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/custom-apps/${id}`, { method: 'DELETE' })
        setState((prev) => {
          if (!prev.customAppDetails?.[id]) return prev
          const nextDetails = { ...prev.customAppDetails }
          delete nextDetails[id]
          return { ...prev, customAppDetails: nextDetails }
        })
        await refresh(pid)
      },
      async decideApproval(id, approved, always = false) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/approvals/${id}/decide`, { method: 'POST', body: JSON.stringify({ approved, always }) })
        await refresh(pid)
      },
      async addSchedule(input) {
        const pid = activeProfileRef.current.id
        await apiFetch('/api/schedules', {
          method: 'POST',
          body: JSON.stringify({ ...input, profile_id: pid }),
        })
        await refresh(pid)
      },
      async toggleSchedule(id, enabled) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/schedules/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) })
        await refresh(pid)
      },
      async deleteSchedule(id) {
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/schedules/${id}`, { method: 'DELETE' })
        await refresh(pid)
      },
      async sendChat(messages, profileId, images, files) {
        const pid = profileId || activeProfileRef.current.id
        const result = await apiFetch('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            messages,
            profileId: pid,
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
        const pid = profileId || activeProfileRef.current.id
        const result = await apiFetch('/api/chat/new', {
          method: 'POST',
          body: JSON.stringify({ profileId: pid }),
        })
        if (result?.context) {
          setState((prev) => ({ ...prev, context: result.context, chatHistory: [] }))
        } else {
          setState((prev) => ({ ...prev, chatHistory: [] }))
        }
        return result
      },
      async reloadChat(profileId) {
        const pid = profileId || activeProfileRef.current.id
        const result = await apiFetch('/api/chat/reload', {
          method: 'POST',
          body: JSON.stringify({ profileId: pid }),
        })
        if (result?.context) {
          setState((prev) => ({ ...prev, context: result.context }))
        }
        await refresh(pid)
        return result
      },
      async compactChat(profileId, instructions) {
        const pid = profileId || activeProfileRef.current.id
        const result = await apiFetch('/api/chat/compact', {
          method: 'POST',
          body: JSON.stringify({
            profileId: pid,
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
        const pid = activeProfileRef.current.id
        await apiFetch(`/api/artifacts/${id}`, { method: 'DELETE' })
        await refresh(pid)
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
    }),
    [refresh]
  )

  return { state, activeProfile, activeSkin: getSkinById(activeProfile?.skin || state.settings.activeSkin), actions }
}
