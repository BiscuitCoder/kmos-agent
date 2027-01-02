import { useCallback, useState } from 'react'
import { restartApp } from './updater'
import { pickLocale } from './i18n'

export function useAppUpdateInstaller(update, { onInstalled } = {}) {
  const [installing, setInstalling] = useState(false)
  const [phase, setPhase] = useState('idle') // 'idle' | 'downloading' | 'installing' | 'ready'
  const [progress, setProgress] = useState(0)
  const [downloaded, setDownloaded] = useState(0)
  const [total, setTotal] = useState(0)
  const [readyToRestart, setReadyToRestart] = useState(false)
  const [error, setError] = useState('')

  const reset = useCallback(() => {
    setInstalling(false)
    setPhase('idle')
    setProgress(0)
    setDownloaded(0)
    setTotal(0)
    setReadyToRestart(false)
    setError('')
  }, [])

  const install = useCallback(async () => {
    if (!update) return
    setInstalling(true)
    setPhase('downloading')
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
          setPhase('downloading')
          setTotal(contentLength)
        } else if (event.event === 'Progress') {
          bytesRead += event.data?.chunkLength || 0
          setDownloaded(bytesRead)
          if (contentLength > 0) {
            setProgress(Math.min(100, Math.round((bytesRead / contentLength) * 100)))
          }
        } else if (event.event === 'Finished') {
          setProgress(100)
          setPhase('installing')
        }
      })
      setProgress(100)
      setPhase('ready')
      setReadyToRestart(true)
      onInstalled?.(update)
    } catch (err) {
      setPhase('idle')
      setError(
        err instanceof Error
          ? err.message
          : pickLocale(
              '下载或安装更新失败，请前往官网或 GitHub Releases 手动更新。',
              'Failed to download or install update. Please update manually from the website or GitHub Releases.'
            )
      )
    } finally {
      setInstalling(false)
    }
  }, [update, onInstalled])

  const restart = useCallback(async () => {
    try {
      await restartApp()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pickLocale(
              '重启失败，请手动退出并重新打开应用。',
              'Failed to restart. Please quit and reopen the app.'
            )
      )
    }
  }, [])

  return {
    installing,
    phase,
    progress,
    downloaded,
    total,
    readyToRestart,
    error,
    setError,
    reset,
    install,
    restart,
  }
}
