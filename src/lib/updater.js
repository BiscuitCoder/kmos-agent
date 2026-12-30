import { getVersion } from '@tauri-apps/api/app'
import { relaunch } from '@tauri-apps/plugin-process'
import { check } from '@tauri-apps/plugin-updater'
import pkg from '../../package.json'

export const WEBSITE_URL = 'https://kmos.kkobj.xyz'
export const GITHUB_URL = 'https://github.com/BiscuitCoder/kmos-agent'
export const RELEASES_URL = `${GITHUB_URL}/releases`

export function isTauriRuntime() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__)
  )
}

export async function getAppVersion() {
  try {
    const version = await getVersion()
    if (typeof version === 'string' && version.trim()) return version.trim()
  } catch {
    // Fallback outside Tauri runtime (browser dev preview)
  }
  return pkg.version || '0.1.0'
}

export async function checkAppUpdate() {
  try {
    return await check()
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    if (/network|dns|timeout|connect|reqwest|error sending request/i.test(raw)) {
      throw new Error('无法连接到更新服务器，请检查网络连接后重试。')
    }
    throw new Error(raw ? `检查更新失败：${raw}` : '检查更新失败，请稍后重试。')
  }
}

export async function restartApp() {
  await relaunch()
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
