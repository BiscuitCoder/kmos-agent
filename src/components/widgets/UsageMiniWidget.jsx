import React from 'react'
import { Meter } from '../ui/Panel'
import { EllipsisText } from '../ui/HudTooltip'
import { getProfileLabel } from '../../lib/formatters'
import { useI18n } from '../../lib/i18n'

const VOICE_IDS = new Set(['voice-asr', 'voice-tts'])

export function UsageMiniWidget({ usage, hasKey, profiles = [] }) {
  const { locale, tr } = useI18n()
  const safeUsage = usage || { todayUsd: 0, totalUsd: 0, tokensIn: 0, tokensOut: 0, dailyBudgetUsd: 5, byAgent: [] }
  const rows = safeUsage.byAgent || []
  const budgetPct = Math.min(100, Math.round((safeUsage.todayUsd / Math.max(0.01, safeUsage.dailyBudgetUsd || 5)) * 100))

  const textStats = rows
    .filter((r) => !VOICE_IDS.has(r.agent_id))
    .reduce(
      (acc, r) => ({
        tokens: acc.tokens + Number(r.tokens_in || 0) + Number(r.tokens_out || 0),
        calls: acc.calls + Number(r.calls || 0),
        cost: acc.cost + Number(r.cost_usd || 0),
      }),
      { tokens: 0, calls: 0, cost: 0 }
    )

  const voiceStats = rows
    .filter((r) => VOICE_IDS.has(r.agent_id))
    .reduce(
      (acc, r) => ({
        tokens: acc.tokens + Number(r.tokens_in || 0) + Number(r.tokens_out || 0),
        calls: acc.calls + Number(r.calls || 0),
        cost: acc.cost + Number(r.cost_usd || 0),
      }),
      { tokens: 0, calls: 0, cost: 0 }
    )

  const topAgents = rows.slice(0, 4)

  return (
    <div className="col usage-mini" style={{ gap: 8, height: '100%', minHeight: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="usage-stat">
          <span className="lbl">{tr('今日费用', 'Today')}</span>
          <span className="n18 tab">${Number(safeUsage.todayUsd || 0).toFixed(4)}</span>
        </div>
        <div className="usage-stat">
          <span className="lbl">{tr('累计费用', 'Total')}</span>
          <span className="n18 tab">${Number(safeUsage.totalUsd || 0).toFixed(4)}</span>
        </div>
      </div>

      <div className="col" style={{ gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="lbl">{tr('日预算', 'Daily Budget')} ${Number(safeUsage.dailyBudgetUsd || 5).toFixed(2)}</span>
          <span className="m9 tab" style={{ color: budgetPct >= 80 ? 'var(--warn)' : 'var(--signal)' }}>{budgetPct}%</span>
        </div>
        <Meter percent={budgetPct} segments={20} warnAt={80} />
      </div>

      <div className="col" style={{ gap: 3 }}>
        <div className="usage-agent-row">
          <span className="m10" style={{ color: 'var(--text)', minWidth: 34 }}>{tr('文本', 'Text')}</span>
          <span className="m10 tab" style={{ flex: 1, color: 'var(--second)' }}>
            {textStats.tokens.toLocaleString()} {tr(`Token · ${textStats.calls} 次`, `tok · ${textStats.calls} calls`)}
          </span>
          <span className="m10 tab" style={{ color: 'var(--text)' }}>${textStats.cost.toFixed(4)}</span>
        </div>
        <div className="usage-agent-row">
          <span className="m10" style={{ color: 'var(--text)', minWidth: 34 }}>{tr('语音', 'Voice')}</span>
          <span className="m10 tab" style={{ flex: 1, color: 'var(--second)' }}>
            {voiceStats.tokens.toLocaleString()} {tr(`Token · ${voiceStats.calls} 次`, `tok · ${voiceStats.calls} calls`)}
          </span>
          <span className="m10 tab" style={{ color: 'var(--text)' }}>${voiceStats.cost.toFixed(4)}</span>
        </div>
      </div>

      <div className="scroll-y col" style={{ gap: 3, flex: 1 }}>
        {topAgents.map((row) => {
          const label = getProfileLabel(row.agent_id, profiles, locale)
          return (
            <div key={row.agent_id} className="usage-agent-row">
              <EllipsisText
                text={label}
                tooltip={tr(
                  `${label} · 输入 ${Number(row.tokens_in || 0).toLocaleString()} / 输出 ${Number(row.tokens_out || 0).toLocaleString()}`,
                  `${label} · In ${Number(row.tokens_in || 0).toLocaleString()} / Out ${Number(row.tokens_out || 0).toLocaleString()}`
                )}
                className="m9"
                style={{ color: 'var(--muted)', minWidth: 56 }}
              />
              <span className="m9" style={{ flex: 1, color: 'var(--muted)' }}>{tr(`${row.calls} 次`, `${row.calls} calls`)}</span>
              <span className="m9 tab" style={{ color: 'var(--muted)' }}>${Number(row.cost_usd || 0).toFixed(4)}</span>
            </div>
          )
        })}
        {!topAgents.length && (
          <div className="empty-sm">{hasKey ? tr('暂无调用记录', 'No usage yet') : tr('配置密钥后开始统计', 'Add API key to track usage')}</div>
        )}
      </div>
    </div>
  )
}
