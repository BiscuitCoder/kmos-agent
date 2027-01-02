import React from 'react'
import { HudButton } from './ui/HudButton'
import { AppIcon } from './ui/AppIcon'
import { WEBSITE_URL } from '../lib/updater'
import { formatBytes } from '../lib/formatters'
import { useAppUpdateInstaller } from '../lib/hooks'
import { useI18n } from '../lib/i18n'

export function UpdateModal({ update, currentVersion, onDismiss, onOpenSettings }) {
  const { tr } = useI18n()
  const {
    installing,
    phase,
    progress,
    downloaded,
    total,
    readyToRestart,
    error,
    install: handleInstall,
    restart: handleRestart,
  } = useAppUpdateInstaller(update)

  if (!update) return null

  const showProgress = installing || readyToRestart
  const isIndeterminate = (phase === 'downloading' && total === 0) || phase === 'installing'
  const fillWidth =
    phase === 'ready' || phase === 'installing'
      ? '100%'
      : total > 0
        ? `${Math.max(2, progress)}%`
        : undefined
  const progressText =
    phase === 'ready'
      ? tr('下载与安装完成 (100%)', 'Downloaded & installed (100%)')
      : phase === 'installing'
        ? tr('下载完成，正在安装更新…', 'Download complete, installing update…')
        : total > 0
          ? `${tr('正在下载更新', 'Downloading update')} ${progress}% (${formatBytes(downloaded)} / ${formatBytes(total)})`
          : downloaded > 0
            ? `${tr('正在下载更新…', 'Downloading update…')} (${formatBytes(downloaded)})`
            : tr('正在下载更新…', 'Downloading update…')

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
            <h3 id="kmos-update-modal-title">{tr(`发现新版本 v${update.version}`, `New Version v${update.version}`)}</h3>
          </div>
          {!installing && (
            <button
              type="button"
              className="update-modal-close"
              onClick={onDismiss}
              aria-label={tr('稍后提醒', 'Remind me later')}
            >
              ×
            </button>
          )}
        </div>

        <div className="update-modal-meta">
          {tr('当前版本', 'Current')} <code>v{currentVersion || '0.1.0'}</code>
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

        {showProgress && (
          <div className="update-modal-progress">
            <div className="update-progress-track">
              <div
                className={`update-progress-fill${isIndeterminate ? ' indeterminate' : ''}${phase === 'ready' ? ' done' : ''}`}
                style={fillWidth ? { width: fillWidth } : undefined}
              />
            </div>
            <div className="m9" style={{ color: phase === 'ready' ? '#4ade80' : 'var(--muted)' }}>
              {progressText}
            </div>
          </div>
        )}

        {readyToRestart && (
          <div className="m10" style={{ color: '#4ade80' }}>
            {tr(
              `v${update.version} 已下载并安装完成，点击下方按钮重启即可生效。`,
              `v${update.version} downloaded and installed. Click below to restart and apply.`
            )}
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
              {tr('立即重启应用', 'Restart Now')}
            </HudButton>
          ) : (
            <HudButton
              variant="primary"
              size="sm"
              icon="save"
              disabled={installing}
              onClick={handleInstall}
            >
              {installing ? tr('正在下载并安装…', 'Downloading & installing…') : tr('立即下载更新', 'Download & Install Update')}
            </HudButton>
          )}

          {!installing && !readyToRestart && (
            <HudButton size="sm" onClick={onDismiss}>
              {tr('稍后提醒', 'Later')}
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
              {tr('查看更新日志', 'Changelog')}
            </button>
            <a
              href={WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="lnk m10"
            >
              <AppIcon name="info" size={11} /> {tr('官网下载', 'Website')}
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
