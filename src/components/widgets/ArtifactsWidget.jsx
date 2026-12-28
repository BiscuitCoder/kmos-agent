import React, { useState } from 'react'
import { AppIcon } from '../ui/AppIcon'
import { EllipsisText } from '../ui/HudTooltip'
import { getProfileLabel } from '../../lib/formatters'

function formatBytes(bytes) {
  const n = Number(bytes || 0)
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function formatShortTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (x) => String(x).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ArtifactsWidget({ artifacts = [], profiles = [], actions }) {
  const [notice, setNotice] = useState('')

  const flash = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 2000)
  }

  const handleOpen = async (item, reveal) => {
    try {
      await actions.openArtifact(item.path, reveal)
    } catch (e) {
      flash(e?.message || '无法打开文件')
    }
  }

  const handleCopy = async (item) => {
    try {
      await navigator.clipboard.writeText(item.path)
      flash('已复制路径')
    } catch {
      flash('复制失败')
    }
  }

  return (
    <div className="col" style={{ gap: 5, height: '100%', minHeight: 0 }}>
      {notice && <div className="m9" style={{ color: 'var(--signal)' }}>{notice}</div>}
      <div className="scroll-y col" style={{ gap: 4, flex: 1 }}>
        {!artifacts.length && (
          <div className="empty-sm">让 AI 创建或导出文件后，产物会自动归档到这里</div>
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
                  style={{ display: 'block', fontSize: 11.5, color: 'var(--text)' }}
                />
                <div className="m9 ell" style={{ color: 'var(--muted)' }}>
                  {(item.kind || '文件').toUpperCase()} · {formatBytes(item.size_bytes)} · {getProfileLabel(item.agent_id, profiles)} · {formatShortTime(item.created_at)}
                </div>
              </div>
            </div>
            <div className="artifact-acts">
              <button type="button" className="icon-x" title="在访达中显示" onClick={() => handleOpen(item, true)} aria-label="在访达中显示">
                <AppIcon name="folder" size={11} />
              </button>
              <button type="button" className="icon-x" title="复制路径" onClick={() => handleCopy(item)} aria-label="复制路径">
                <AppIcon name="file" size={11} />
              </button>
              <button type="button" className="icon-x" title="移除记录" onClick={() => actions.deleteArtifact(item.id)} aria-label="移除记录">
                <AppIcon name="delete" size={11} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
