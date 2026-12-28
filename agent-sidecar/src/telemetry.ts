import { statfsSync } from 'node:fs'
import { cpus, freemem, loadavg, totalmem, uptime } from 'node:os'

interface CpuSnapshot {
  idle: number
  total: number
}

let prevSnapshot: CpuSnapshot | null = null
let cachedMemUsedBytes = 0
let lastMemCheck = 0
let cachedDiskStats = { diskUsed: 0, diskTotal: 0 }
let lastDiskCheck = 0

function getRootDiskStats(): { diskUsed: number; diskTotal: number } {
  const now = Date.now()
  if (now - lastDiskCheck < 10000 && cachedDiskStats.diskTotal > 0) {
    return cachedDiskStats
  }
  lastDiskCheck = now
  try {
    const stat = statfsSync('/')
    const bsize = Number(stat.bsize || 0)
    const blocks = Number(stat.blocks || 0)
    const bavail = Number(stat.bavail ?? stat.bfree ?? 0)
    const diskTotal = Math.max(0, bsize * blocks)
    const diskAvail = Math.max(0, bsize * bavail)
    const diskUsed = Math.max(0, diskTotal - diskAvail)
    if (diskTotal > 0) {
      cachedDiskStats = { diskUsed, diskTotal }
    }
  } catch {
    // ignore statfs failure
  }
  return cachedDiskStats
}

function readCpuSnapshot(): CpuSnapshot {
  let idle = 0
  let total = 0
  for (const cpu of cpus()) {
    const t = cpu.times
    idle += t.idle
    total += t.user + t.nice + t.sys + t.idle + t.irq
  }
  return { idle, total }
}

// Seed initial baseline so the very first call computes a quick real delta
prevSnapshot = readCpuSnapshot()

function getRealMemoryUsedBytes(total: number): number {
  const now = Date.now()
  if (now - lastMemCheck < 1500 && cachedMemUsedBytes > 0) {
    return cachedMemUsedBytes
  }
  lastMemCheck = now

  // On macOS, os.freemem() excludes purgeable/inactive cache, making usage look artificially high.
  // Parse vm_stat (Active + Wired + Compressed) to match Activity Monitor closely.
  if (process.platform === 'darwin') {
    try {
      const res = Bun.spawnSync(['vm_stat'])
      const out = new TextDecoder().decode(res.stdout)
      const pageSizeMatch = out.match(/page size of (\d+) bytes/)
      const pageSize = pageSizeMatch ? Number(pageSizeMatch[1]) : 16384
      const grab = (label: string) => {
        const m = out.match(new RegExp(`${label}:\\s+(\\d+)\\.`))
        return m ? Number(m[1]) : 0
      }
      const active = grab('Pages active')
      const wired = grab('Pages wired down')
      const compressed = grab('Pages occupied by compressor')
      const used = (active + wired + compressed) * pageSize
      if (used > 0 && used <= total) {
        cachedMemUsedBytes = used
        return used
      }
    } catch {
      // fall through to os.totalmem() - os.freemem()
    }
  }

  cachedMemUsedBytes = Math.max(0, total - freemem())
  return cachedMemUsedBytes
}

export function getHostTelemetry() {
  const cur = readCpuSnapshot()
  const prev = prevSnapshot || cur
  const deltaIdle = cur.idle - prev.idle
  const deltaTotal = cur.total - prev.total
  prevSnapshot = cur

  const cpuUsage = deltaTotal > 0 ? Math.max(0, Math.min(100, ((deltaTotal - deltaIdle) / deltaTotal) * 100)) : 0
  const cpuList = cpus()
  const memoryTotal = totalmem()
  const memoryUsed = getRealMemoryUsedBytes(memoryTotal)
  const { diskUsed, diskTotal } = getRootDiskStats()
  const loadAvg1m = Number((loadavg()[0] || 0).toFixed(2))
  const uptimeSecs = Math.max(0, Math.floor(uptime()))

  return {
    source: 'LOCAL HOST',
    cpu_usage: Number(cpuUsage.toFixed(1)),
    memory_used: memoryUsed,
    memory_total: memoryTotal,
    disk_used: diskUsed,
    disk_total: diskTotal,
    load_avg_1m: loadAvg1m,
    uptime_secs: uptimeSecs,
    cpu_brand: cpuList[0]?.model?.trim() || 'Host CPU',
    cpu_count: cpuList.length || 1,
  }
}
