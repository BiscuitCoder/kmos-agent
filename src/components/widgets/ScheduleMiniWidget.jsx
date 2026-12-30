import React from 'react'
import { AppIcon } from '../ui/AppIcon'
import { EllipsisText } from '../ui/HudTooltip'
import { useI18n } from '../../lib/i18n'

export function ScheduleMiniWidget({ schedules, onGoSchedules }) {
  const { tr } = useI18n()
  return (
    <div className="col" style={{ gap: 5, height: '100%' }}>
      <div className="scroll-y col" style={{ gap: 3, flex: 1 }}>
        {schedules.slice(0, 6).map((s) => (
          <div key={s.id} className="widget-row" style={{ cursor: 'pointer' }} onClick={onGoSchedules}>
            <AppIcon
              name={s.enabled ? 'play' : 'pause'}
              size={12}
              style={{ color: s.enabled ? 'var(--signal)' : 'var(--muted)', flex: 'none' }}
            />
            <EllipsisText
              text={s.name}
              tooltip={s.prompt ? `${s.name}\n${s.prompt}` : s.name}
              className="wr-txt"
            />
            <span className="m9 tab">{s.cadence}</span>
          </div>
        ))}
      </div>
      <button type="button" className="lnk" style={{ alignSelf: 'flex-end' }} onClick={onGoSchedules}>
        {tr('管理计划 →', 'Manage →')}
      </button>
    </div>
  )
}
