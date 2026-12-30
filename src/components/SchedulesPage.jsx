import React, { useState } from 'react'
import { Panel } from './ui/Panel'
import { AppIcon } from './ui/AppIcon'
import { HudSelect } from './ui/HudSelect'
import { HudButton } from './ui/HudButton'
import { getProfileDisplayName, getProfileLabel } from '../lib/formatters'
import { useI18n } from '../lib/i18n'

export function SchedulesPage({ state, actions }) {
  const { locale, tr } = useI18n()
  const [name, setName] = useState('')
  const [cadence, setCadence] = useState(() => tr('每天 09:00', 'Daily 09:00'))
  const [agentId, setAgentId] = useState('command')
  const [prompt, setPrompt] = useState('')

  const profileOpts = state.profiles.map((p) => ({
    value: p.id,
    label: getProfileDisplayName(p, locale),
    icon: p.icon,
  }))

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    await actions.addSchedule({
      name: name.trim(),
      agent_id: agentId,
      cron: '0 9 * * *',
      cadence: cadence.trim() || tr('每天 09:00', 'Daily 09:00'),
      prompt: prompt.trim() || name.trim(),
      enabled: 1,
    })
    setName('')
    setPrompt('')
  }

  return (
    <section className="split-grid">
      <Panel title={tr('新增定时计划', 'New Schedule')} icon="add" chip={tr('定时', 'Cron')}>
        <form className="col" style={{ gap: 11 }} onSubmit={submit}>
          <div className="form-row">
            <label>{tr('任务名称', 'Task Name')}</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('如：每日晨间简报', 'e.g. Daily Morning Briefing')} />
          </div>
          <div className="form-row">
            <label>{tr('执行分身', 'Agent Profile')}</label>
            <HudSelect value={agentId} onChange={setAgentId} options={profileOpts} />
          </div>
          <div className="form-row">
            <label>{tr('执行频率', 'Cadence')}</label>
            <input value={cadence} onChange={(e) => setCadence(e.target.value)} placeholder={tr('每天 09:00 / 每周一', 'Daily 09:00 / Mondays')} />
          </div>
          <div className="form-row">
            <label>{tr('执行指令', 'Prompt')}</label>
            <textarea className="mini-area" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={tr('汇总今日未完成待办、昨日支出与提醒。', 'Summarize open todos, yesterday’s spend, and reminders.')} />
          </div>
          <HudButton type="submit" variant="primary" size="md" icon="add">{tr('添加到计划表', 'Add Schedule')}</HudButton>
        </form>
      </Panel>

      <Panel title={tr('已配置定时任务', 'Configured Schedules')} icon="schedule" chip={tr(`${state.schedules.length} 项`, `${state.schedules.length} items`)}>
        <div className="scroll-y col" style={{ gap: 8 }}>
          {state.schedules.map((s) => (
            <div key={s.id} className="sched-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AppIcon name={s.enabled ? 'play' : 'pause'} size={13} style={{ color: s.enabled ? 'var(--signal)' : 'var(--muted)' }} />
                <b style={{ font: '500 13px var(--saira)', color: 'var(--signal-hi)', flex: 1 }}>{s.name}</b>
                <span className="tag">{s.cadence}</span>
                <button type="button" className={`tgl ${s.enabled ? 'auto' : 'ask'}`} style={{ width: 64 }} onClick={() => actions.toggleSchedule(s.id, !s.enabled)}>
                  {s.enabled ? tr('已启用', 'Enabled') : tr('已暂停', 'Paused')}
                </button>
                <button type="button" className="icon-x" onClick={() => actions.deleteSchedule(s.id)} aria-label={tr('删除', 'Delete')}>
                  <AppIcon name="delete" size={13} />
                </button>
              </div>
              <div className="m10" style={{ color: 'var(--second)' }}>{s.prompt}</div>
              <div className="gap m9">
                <span>{tr('执行分身：', 'Agent: ')}{getProfileLabel(s.agent_id, state.profiles, locale)}</span>
                <span>{tr('状态：', 'Status: ')}{s.last_status}</span>
                <span>{tr('上次：', 'Last: ')}{s.last_run}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </section>
  )
}
