import React from 'react'
import { AppIcon } from '../ui/AppIcon'
import { EllipsisText } from '../ui/HudTooltip'
import { formatBytes, getProfileLabel } from '../../lib/formatters'
import { toast } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

function formatShortTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (x) => String(x).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ArtifactsWidget({ artifacts = [], profiles = [], actions }) {
  const { locale, tr } = useI18n()

  const handleOpen = async (item, reveal) => {
    try {
      await actions.openArtifact(item.path, reveal)
    } catch (e) {
      toast.error(e?.message || tr('无法打开文件', 'Unable to open file'))
    }
  }

  const handleCopy = async (item) => {
    try {
      await navigator.clipboard.writeText(item.path)
      toast.success(tr('已复制路径', 'Path copied'))
    } catch {
      toast.error(tr('复制失败', 'Copy failed'))
    }
  }

  return (
    <div className="col" style={{ gap: 5, height: '100%', minHeight: 0 }}>
      <div className="scroll-y col" style={{ gap: 4, flex: 1 }}>
        {!artifacts.length && (
          <div className="empty-sm">{tr('让 AI 创建或导出文件后，产物会自动归档到这里', 'Files created or exported by AI will appear here automatically')}</div>
        )}
        {artifacts.slice(0, 20).map((item) => (
          <div key={item.id} className="artifact-row">
            <div className="artifact-main" onClick={() => handleOpen(item, false)}>
              <AppIcon name="file" size={12} style={{ color: 'var(--signal)', flex: 'none' }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <EllipsisText
                  text={item.name}
                  tooltip={`${item.name}\n${item.path}`}
                  always
                  style={{ display: 'block', fontSize: 11.5 }}
                />
                <div className="m9 ell" style={{ color: 'var(--muted)' }}>
                  {(item.kind || tr('文件', 'FILE')).toUpperCase()} · {formatBytes(item.size_bytes)} · {getProfileLabel(item.agent_id, profiles, locale)} · {formatShortTime(item.created_at)}
                </div>
              </div>
            </div>
            <div className="artifact-acts">
              <button type="button" className="icon-x" title={tr('在访达中显示', 'Reveal in folder')} onClick={() => handleOpen(item, true)} aria-label={tr('在访达中显示', 'Reveal in folder')}>
                <AppIcon name="folder" size={11} />
              </button>
              <button type="button" className="icon-x" title={tr('复制路径', 'Copy path')} onClick={() => handleCopy(item)} aria-label={tr('复制路径', 'Copy path')}>
                <AppIcon name="file" size={11} />
              </button>
              <button type="button" className="icon-x" title={tr('移除记录', 'Remove record')} onClick={() => actions.deleteArtifact(item.id)} aria-label={tr('移除记录', 'Remove record')}>
                <AppIcon name="delete" size={11} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
