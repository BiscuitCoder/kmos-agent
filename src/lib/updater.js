import pkg from '../../package.json'
import { isTauriRuntime } from './api'
import { formatBytes } from './formatters'
import { pickLocale } from './i18n'

export const WEBSITE_URL = 'https://kmos.kkobj.xyz'
export const GITHUB_URL = 'https://github.com/BiscuitCoder/kmos-agent'
export const RELEASES_URL = `${GITHUB_URL}/releases`

export { isTauriRuntime, formatBytes }

export async function getAppVersion() {
  if (isTauriRuntime()) {
    try {
      const { getVersion } = await import('@tauri-apps/api/app')
      const version = await getVersion()
      if (typeof version === 'string' && version.trim()) return version.trim()
    } catch {
      // Fallback outside Tauri runtime (browser dev preview)
    }
  }
  return pkg.version || '0.1.0'
}

export async function checkAppUpdate() {
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    return await check()
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    if (/network|dns|timeout|connect|reqwest|error sending request/i.test(raw)) {
      throw new Error(
        pickLocale(
          '无法连接到更新服务器，请检查网络连接后重试。',
          'Unable to reach the update server. Check your network connection and try again.'
        )
      )
    }
    throw new Error(
      raw
        ? pickLocale(`检查更新失败：${raw}`, `Update check failed: ${raw}`)
        : pickLocale('检查更新失败，请稍后重试。', 'Update check failed. Please try again later.')
    )
  }
}

export async function restartApp() {
  const { relaunch } = await import('@tauri-apps/plugin-process')
  await relaunch()
}
