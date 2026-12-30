import React, { useState } from 'react'
import { HudButton } from './ui/HudButton'
import { AppIcon } from './ui/AppIcon'
import { WEBSITE_URL, formatBytes, restartApp } from '../lib/updater'

export function UpdateModal({ update, currentVersion, onDismiss, onOpenSettings }) {
  const [installing, setInstalling] = useState(false)
  const [progress, setProgress] = useState(0)
  const [downloaded, setDownloaded] = useState(0)
  const [total, setTotal] = useState(0)
  const [readyToRestart, setReadyToRestart] = useState(false)
  const [error, setError] = useState('')

  if (!update) return null

  const handleInstall = async () => {
    setInstalling(true)
    setError('')
    setProgress(0)
    setDownloaded(0)
    setTotal(0)
    try {
      let bytesRead = 0
      let contentLength = 0
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          contentLength = event.data?.contentLength || 0
          setTotal(contentLength)
        } else if (event.event === 'Progress') {
          bytesRead += event.data?.chunkLength || 0
          setDownloaded(bytesRead)
          if (contentLength > 0) {
            setProgress(Math.min(100, Math.round((bytesRead / contentLength) * 100)))
          }
        } else if (event.event === 'Finished') {
          setProgress(100)
        }
      })
      setReadyToRestart(true)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '下载或安装更新失败，请前往官网下载最新安装包。',
      )
    } finally {
      setInstalling(false)
    }
  }

  const handleRestart = async () => {
    try {
      await restartApp()
    } catch (err) {
      setError(err instanceof Error ? err.message : '重启失败，请手动退出并重新打开应用。')
    }
  }

  return (
    <div
      className="update-modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!installing) onDismiss?.()
      }}
    >
      <div
        className="update-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kmos-update-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="update-modal-head">
          <div className="update-modal-title-row">
            <span className="tag alert-t">NEW UPDATE</span>
            <h3 id="kmos-update-modal-title">发现新版本 v{update.version}</h3>
          </div>
          {!installing && (
            <button
              type="button"
              className="update-modal-close"
              onClick={onDismiss}
              aria-label="稍后提醒"
            >
              ×
            </button>
          )}
        </div>

        <div className="update-modal-meta">
          当前版本 <code>v{currentVersion || '0.1.0'}</code>
          <span className="update-modal-arrow" aria-hidden="true">→</span>
          <strong className="update-modal-new-ver">v{update.version}</strong>
          {update.date && (
            <span className="m9" style={{ color: 'var(--muted)', marginLeft: 'auto' }}>
              {String(update.date).slice(0, 10)}
            </span>
          )}
        </div>

        {update.body && (
          <div className="update-modal-body">
            {update.body}
          </div>
        )}

        {installing && (
          <div className="update-modal-progress">
            <div className="update-progress-track">
              <div className="update-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="m9" style={{ color: 'var(--muted)' }}>
              正在下载更新 {progress}%
              {total > 0 ? `（${formatBytes(downloaded)} / ${formatBytes(total)}）` : ''}
            </div>
          </div>
        )}

        {readyToRestart && (
          <div className="m10" style={{ color: '#4ade80' }}>
            v{update.version} 已下载并安装完成，点击下方按钮重启即可生效。
          </div>
        )}

        {error && (
          <div className="m10" style={{ color: '#f87171', lineHeight: 1.5 }}>
            {error}
          </div>
        )}

        <div className="update-modal-actions">
          {readyToRestart ? (
            <HudButton variant="primary" size="sm" icon="refresh" onClick={handleRestart}>
              立即重启应用
            </HudButton>
          ) : (
            <HudButton
              variant="primary"
              size="sm"
              icon="save"
              disabled={installing}
              onClick={handleInstall}
            >
              {installing ? '正在下载并安装…' : '立即下载并重启更新'}
            </HudButton>
          )}

          {!installing && !readyToRestart && (
            <HudButton size="sm" onClick={onDismiss}>
              稍后提醒
            </HudButton>
          )}

          <div className="update-modal-links">
            <button
              type="button"
              className="lnk m10"
              onClick={() => {
                onDismiss?.()
                onOpenSettings?.()
              }}
            >
              查看更新日志
            </button>
            <a
              href={WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="lnk m10"
            >
              <AppIcon name="info" size={11} /> 官网下载
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
